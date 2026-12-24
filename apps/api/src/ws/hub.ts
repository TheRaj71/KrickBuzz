import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { wsClientChatSchema, type BallDTO, type WsServerMessage } from '@krikbuzz/shared';
import { env } from '../env.js';
import { verifyAuthToken, type AuthTokenPayload } from '../auth/jwt.js';
import { ChatSubmissionError, submitChatMessage } from '../chat/service.js';
import { redis, redisSub } from '../redis/client.js';
import {
  getCachedBallsSince,
  getMatchViewerCount,
  matchEventsChannel,
  setInstanceViewers,
} from '../redis/cache.js';
import { getBallsSince, getMatchById, getRecentBallsForInnings } from '../db/queries.js';
import { buildScorecard } from '../cricket/engine.js';
import {
  liveViewersGauge,
  wsConnectionsActive,
  wsConnectionsTotal,
  wsMessagesSentTotal,
} from '../metrics/prometheus.js';

const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MiB slow-consumer guard
const MAX_REPLAY_BUFFER = 500;
const HEARTBEAT_MS = 30_000;
const VIEWER_BROADCAST_DEBOUNCE_MS = 100;

interface ManagedClient {
  socket: WebSocket;
  matchId: string;
  phase: 'replaying' | 'live';
  lastSentCycle: number;
  lastSentSeq: number;
  buffer: WsServerMessage[];
  isAlive: boolean;
  counted: boolean;
  token: string | null;
  user: AuthTokenPayload | null;
  tokenInvalid: boolean;
}

/**
 * Pure replay-merge helper exported for unit testing gap-free deduplication & ordering.
 */
export function mergeReplayAndBuffer(
  initialSince: number,
  missedBalls: BallDTO[],
  bufferedEvents: WsServerMessage[],
): { toSend: WsServerMessage[]; finalLastSeq: number } {
  let lastSentSeq = initialSince;
  const toSend: WsServerMessage[] = [];

  const sortedMissed = [...missedBalls].sort((a, b) => a.seq - b.seq);
  for (const ball of sortedMissed) {
    if (ball.seq > lastSentSeq) {
      lastSentSeq = ball.seq;
      toSend.push({
        type: 'ball',
        matchId: ball.matchId,
        seq: ball.seq,
        cycle: ball.cycle,
        ball,
        // Minimal scorecard placeholder if replayed standalone; caller overrides with real snapshot
        scorecard: undefined as never,
      });
    }
  }

  for (const evt of bufferedEvents) {
    if (evt.type === 'ball') {
      if (evt.seq > lastSentSeq) {
        lastSentSeq = evt.seq;
        toSend.push(evt);
      }
    } else if (evt.type === 'match_reset') {
      lastSentSeq = 0;
      toSend.push(evt);
    } else {
      toSend.push(evt);
    }
  }

  return { toSend, finalLastSeq: lastSentSeq };
}

export class MatchWsHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Set<ManagedClient>>();
  private readonly presenceInFlight = new Map<string, Promise<void>>();
  private readonly presenceDirty = new Set<string>();
  private readonly viewerBroadcastTimers = new Map<string, NodeJS.Timeout>();
  private readonly lastBroadcastViewerCount = new Map<string, number>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private presenceTimer: NodeJS.Timeout | null = null;
  private initialized = false;

  constructor() {
    // Uncapped connections, no perMessageDeflate zlib overhead per socket
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
      maxPayload: 64 * 1024,
    });
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (!env.SINGLE_INSTANCE_ECO) {
      redisSub.on('pmessage', (_pattern: string, _channel: string, rawMessage: string) => {
        try {
          const msg = JSON.parse(rawMessage) as WsServerMessage;
          if (msg.type === 'viewer_count') {
            this.syncViewerGauge(msg.matchId, msg.viewerCount);
          }
          if ('matchId' in msg && typeof msg.matchId === 'string') {
            this.fanOutLocal(msg.matchId, msg, rawMessage);
          }
        } catch (err) {
          console.error('[ws-hub] failed to parse pubsub message:', err);
        }
      });

      await redisSub.psubscribe('match:*:events');

      this.presenceTimer = setInterval(() => {
        void this.refreshPresenceLoop();
      }, 10_000);
    }

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.socket.terminate();
            this.removeClient(client);
            continue;
          }
          client.isAlive = false;
          if (client.socket.readyState === WebSocket.OPEN) {
            client.socket.ping();
          }
        }
      }
    }, HEARTBEAT_MS);
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    for (const timer of this.viewerBroadcastTimers.values()) {
      clearTimeout(timer);
    }
    this.viewerBroadcastTimers.clear();

    const matchIds = Array.from(this.rooms.keys());
    for (const clients of this.rooms.values()) {
      for (const client of clients) {
        client.counted = false;
        client.socket.close(1001, 'Server shutting down');
      }
    }
    this.rooms.clear();

    for (const matchId of matchIds) {
      wsConnectionsActive.set({ match_id: matchId }, 0);
      liveViewersGauge.set({ match_id: matchId }, 0);
      this.lastBroadcastViewerCount.delete(matchId);
      await this.enqueuePresenceSync(matchId).catch(() => {});
    }
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
  }

  getLocalViewerCount(matchId: string): number {
    const room = this.rooms.get(matchId);
    if (!room) return 0;
    let count = 0;
    for (const client of room) {
      if (client.counted) count += 1;
    }
    return count;
  }

  private syncViewerGauge(matchId: string, viewerCount: number): void {
    const normalized = Math.max(0, Math.floor(viewerCount));
    liveViewersGauge.set({ match_id: matchId }, normalized);
    if (normalized === 0) {
      this.lastBroadcastViewerCount.delete(matchId);
    } else {
      this.lastBroadcastViewerCount.set(matchId, normalized);
    }
  }

  private enqueuePresenceSync(matchId: string): Promise<void> {
    this.presenceDirty.add(matchId);
    const existing = this.presenceInFlight.get(matchId);
    if (existing) return existing;

    const task = (async () => {
      try {
        while (this.presenceDirty.delete(matchId)) {
          const count = this.getLocalViewerCount(matchId);
          await setInstanceViewers(env.INSTANCE_ID, matchId, count).catch(() => {});
        }
      } finally {
        this.presenceInFlight.delete(matchId);
        if (this.presenceDirty.has(matchId)) {
          void this.enqueuePresenceSync(matchId);
        }
      }
    })();

    this.presenceInFlight.set(matchId, task);
    return task;
  }

  private scheduleViewerCountBroadcast(matchId: string): void {
    const existing = this.viewerBroadcastTimers.get(matchId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.viewerBroadcastTimers.delete(matchId);
      void this.broadcastViewerCount(matchId);
    }, VIEWER_BROADCAST_DEBOUNCE_MS);
    this.viewerBroadcastTimers.set(matchId, timer);
  }

  private async broadcastViewerCount(matchId: string): Promise<void> {
    try {
      await this.enqueuePresenceSync(matchId);
      const localCount = this.getLocalViewerCount(matchId);
      const viewerCount = await getMatchViewerCount(matchId, localCount);
      await this.publish(matchId, {
        type: 'viewer_count',
        matchId,
        viewerCount,
      });
    } catch (err) {
      console.error(`[ws-hub] failed to broadcast viewer_count for match=${matchId}:`, err);
    }
  }

  private async refreshPresenceLoop(): Promise<void> {
    const matchIds = new Set<string>([
      ...this.rooms.keys(),
      ...this.lastBroadcastViewerCount.keys(),
    ]);
    for (const matchId of matchIds) {
      try {
        const localCount = this.getLocalViewerCount(matchId);
        if (localCount > 0) {
          await this.enqueuePresenceSync(matchId);
        }
        const clusterCount = await getMatchViewerCount(matchId, localCount);
        const prev = this.lastBroadcastViewerCount.get(matchId);
        this.syncViewerGauge(matchId, clusterCount);
        if (prev !== undefined && prev !== clusterCount) {
          await this.publish(matchId, {
            type: 'viewer_count',
            matchId,
            viewerCount: clusterCount,
          });
        }
      } catch {
        // Best-effort periodic presence refresh
      }
    }
  }

  /**
   * Fans out immediately in-memory when SINGLE_INSTANCE_ECO=true (zero Redis cost on Render free tier),
   * or publishes through Redis Pub/Sub across ALL instances in multi-instance mode (G1).
   */
  async publish(matchId: string, event: WsServerMessage): Promise<void> {
    if (event.type === 'viewer_count') {
      this.syncViewerGauge(event.matchId, event.viewerCount);
    }
    if (env.SINGLE_INSTANCE_ECO) {
      this.fanOutLocal(matchId, event);
      return;
    }
    await redis.publish(matchEventsChannel(matchId), JSON.stringify(event));
  }

  private sendDirect(client: ManagedClient, event: WsServerMessage): void {
    if (client.socket.readyState !== WebSocket.OPEN) return;
    client.socket.send(JSON.stringify(event));
    wsMessagesSentTotal.inc({ type: event.type, match_id: client.matchId });
  }

  private sendError(client: ManagedClient, code: string, message: string): void {
    this.sendDirect(client, { type: 'error', code, message });
  }

  private fanOutLocal(matchId: string, event: WsServerMessage, preSerialized?: string): void {
    const clients = this.rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    // Serialize ONCE per room instead of JSON.stringify per connected client
    const serialized = preSerialized ?? JSON.stringify(event);

    for (const client of clients) {
      if (client.socket.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        continue;
      }

      if (client.phase === 'replaying') {
        if (client.buffer.length >= MAX_REPLAY_BUFFER) {
          client.socket.close(1013, 'Replay buffer overflow; reconnect with latest seq');
          this.removeClient(client);
        } else {
          client.buffer.push(event);
        }
        continue;
      }

      if (client.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
        client.socket.terminate();
        this.removeClient(client);
        continue;
      }

      if (event.type === 'ball') {
        if (event.cycle === client.lastSentCycle && event.seq <= client.lastSentSeq) continue;
        client.lastSentCycle = event.cycle;
        client.lastSentSeq = event.seq;
      } else if (event.type === 'match_reset') {
        client.lastSentCycle = event.cycle;
        client.lastSentSeq = 0;
      }

      client.socket.send(serialized);
      wsMessagesSentTotal.inc({ type: event.type, match_id: matchId });
    }
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const host = req.headers.host ?? 'localhost';
    const url = new URL(req.url ?? '/', `http://${host}`);

    if (url.pathname !== '/ws') {
      wsConnectionsTotal.inc({ match_id: 'unknown', outcome: 'bad_path' });
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get('matchId')?.trim() ?? '';
    const sinceParam = url.searchParams.get('since');
    const parsedSince = sinceParam !== null ? Number.parseInt(sinceParam, 10) : 0;
    const since = Number.isFinite(parsedSince) && parsedSince > 0 ? parsedSince : 0;

    if (!matchId) {
      wsConnectionsTotal.inc({ match_id: 'unknown', outcome: 'missing_match_id' });
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    let token: string | null = url.searchParams.get('token')?.trim() || null;
    if (!token && req.headers.authorization) {
      const [scheme, bearer] = req.headers.authorization.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && bearer?.trim()) {
        token = bearer.trim();
      }
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      void this.onConnection(ws, matchId, since, token);
    });
  }

  private addClient(client: ManagedClient): void {
    let room = this.rooms.get(client.matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(client.matchId, room);
    }
    room.add(client);
  }

  private removeClient(client: ManagedClient): void {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    if (!room.delete(client)) return;
    if (room.size === 0) {
      this.rooms.delete(client.matchId);
    }
    if (!client.counted) return;
    client.counted = false;

    const remaining = this.getLocalViewerCount(client.matchId);
    wsConnectionsActive.set({ match_id: client.matchId }, remaining);
    void this.enqueuePresenceSync(client.matchId);
    this.scheduleViewerCountBroadcast(client.matchId);
  }

  private async onClientMessage(client: ManagedClient, raw: RawData): Promise<void> {
    let parsedJson: unknown;
    try {
      const text =
        typeof raw === 'string'
          ? raw
          : Buffer.isBuffer(raw)
            ? raw.toString('utf8')
            : Array.isArray(raw)
              ? Buffer.concat(raw).toString('utf8')
              : Buffer.from(raw).toString('utf8');
      parsedJson = JSON.parse(text);
    } catch {
      this.sendError(client, 'INVALID_MESSAGE', 'Malformed JSON message');
      return;
    }

    const parsed = wsClientChatSchema.safeParse(parsedJson);
    if (!parsed.success) {
      this.sendError(client, 'INVALID_MESSAGE', 'Invalid WebSocket message payload');
      return;
    }

    if (!client.counted || client.phase !== 'live') {
      this.sendError(client, 'NOT_READY', 'Stream is syncing, please retry.');
      return;
    }

    let user: AuthTokenPayload | null = null;
    const msgToken = parsed.data.token?.trim();
    if (msgToken) {
      user = await verifyAuthToken(msgToken);
      if (!user) {
        this.sendError(client, 'INVALID_TOKEN', 'Invalid or expired token');
        return;
      }
    } else if (client.user) {
      user = client.user;
    } else if (client.tokenInvalid) {
      this.sendError(client, 'INVALID_TOKEN', 'Invalid or expired token');
      return;
    } else {
      this.sendError(client, 'AUTH_REQUIRED', 'Authentication required');
      return;
    }

    try {
      await submitChatMessage(client.matchId, user, parsed.data.text);
    } catch (err) {
      if (err instanceof ChatSubmissionError) {
        this.sendError(client, err.code, err.message);
        return;
      }
      console.error('[ws-hub] unexpected chat submission error:', err);
      this.sendError(client, 'CHAT_FAILED', 'Failed to send chat message');
    }
  }

  private async onConnection(
    ws: WebSocket,
    matchId: string,
    initialSince: number,
    token: string | null,
  ): Promise<void> {
    // STEP 1: Synchronously register in 'replaying' mode BEFORE any await so zero live balls drop
    const client: ManagedClient = {
      socket: ws,
      matchId,
      phase: 'replaying',
      lastSentCycle: 0,
      lastSentSeq: initialSince,
      buffer: [],
      isAlive: true,
      counted: false,
      token,
      user: null,
      tokenInvalid: false,
    };

    this.addClient(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });
    ws.on('close', () => this.removeClient(client));
    ws.on('error', () => this.removeClient(client));
    ws.on('message', (raw) => {
      void this.onClientMessage(client, raw);
    });

    try {
      if (token) {
        const verified = await verifyAuthToken(token);
        if (verified) {
          client.user = verified;
        } else {
          client.tokenInvalid = true;
        }
      }

      // STEP 2: Load match state
      const match = await getMatchById(matchId);
      if (!match) {
        wsConnectionsTotal.inc({ match_id: matchId, outcome: 'match_not_found' });
        if (ws.readyState === WebSocket.OPEN) {
          this.sendError(client, 'MATCH_NOT_FOUND', `Match '${matchId}' not found`);
          ws.close(1008, 'Match not found');
        }
        this.removeClient(client);
        return;
      }

      if (ws.readyState !== WebSocket.OPEN || !this.rooms.get(matchId)?.has(client)) {
        this.removeClient(client);
        return;
      }

      // Mark counted ONLY after match validation succeeds
      client.counted = true;
      wsConnectionsTotal.inc({ match_id: matchId, outcome: 'connected' });
      wsConnectionsActive.set({ match_id: matchId }, this.getLocalViewerCount(matchId));
      await this.enqueuePresenceSync(matchId);
      this.scheduleViewerCountBroadcast(matchId);

      let effectiveSince = initialSince;
      const currentLastSeq = Number(match.last_seq);
      const matchCycle = Number(match.cycle);
      client.lastSentCycle = matchCycle;
      const recentBalls = await getRecentBallsForInnings(matchId, match.cycle, match.current_innings, 12);
      const currentScorecard = buildScorecard(match, recentBalls);

      // Handle demo cycle rollover while client was offline (e.g. client had seq=42, new cycle is at seq=5)
      if (effectiveSince > currentLastSeq) {
        effectiveSince = 0;
        client.lastSentSeq = 0;
        this.sendDirect(client, {
          type: 'match_reset',
          matchId,
          cycle: matchCycle,
          seq: 0,
          scorecard: currentScorecard,
        });
      }

      // STEP 3: Fetch missed balls (Redis cache first -> Postgres fallback) AND current viewer count
      // BEFORE draining the live buffer so zero awaits occur between draining and phase='live'.
      let missed = await getCachedBallsSince(matchId, match.cycle, effectiveSince, currentLastSeq);
      if (missed === null) {
        missed = await getBallsSince(matchId, match.cycle, effectiveSince);
      }
      const viewerCount = await getMatchViewerCount(matchId, this.getLocalViewerCount(matchId));

      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      // STEP 4: Send missed balls in strict ascending seq order
      for (const ball of missed) {
        if (ball.cycle === client.lastSentCycle && ball.seq <= client.lastSentSeq) continue;
        client.lastSentCycle = ball.cycle;
        client.lastSentSeq = ball.seq;
        this.sendDirect(client, {
          type: 'ball',
          matchId,
          seq: ball.seq,
          cycle: ball.cycle,
          ball,
          scorecard: currentScorecard,
        });
      }

      // Always send fresh match_state snapshot + viewer_count before draining live buffer
      this.sendDirect(client, {
        type: 'match_state',
        matchId,
        cycle: matchCycle,
        scorecard: currentScorecard,
      });
      this.syncViewerGauge(matchId, viewerCount);
      this.sendDirect(client, {
        type: 'viewer_count',
        matchId,
        viewerCount,
      });

      // STEP 5: Synchronously drain ALL buffered live events with ZERO awaits before phase='live'
      while (client.buffer.length > 0 && ws.readyState === WebSocket.OPEN) {
        const evt = client.buffer.shift()!;
        if (evt.type === 'ball') {
          if (evt.cycle === client.lastSentCycle && evt.seq <= client.lastSentSeq) continue;
          client.lastSentCycle = evt.cycle;
          client.lastSentSeq = evt.seq;
        } else if (evt.type === 'match_reset') {
          client.lastSentCycle = evt.cycle;
          client.lastSentSeq = 0;
        }
        this.sendDirect(client, evt);
      }

      // STEP 6: Transition to live delivery (no await happened since buffer became empty!)
      client.phase = 'live';
    } catch (err) {
      wsConnectionsTotal.inc({ match_id: matchId, outcome: 'replay_error' });
      console.error(`[ws-hub] replay failed for match=${matchId} since=${initialSince}:`, err);
      if (ws.readyState === WebSocket.OPEN) {
        this.sendError(client, 'REPLAY_FAILED', 'Failed to catch up missed balls');
        ws.close(1011, 'Internal replay error');
      }
      this.removeClient(client);
    }
  }
}

export const wsHub = new MatchWsHub();
