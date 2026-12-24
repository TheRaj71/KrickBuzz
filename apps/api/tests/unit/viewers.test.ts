import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import type { DbMatchRow } from '../../src/db/queries.js';
import { createInitialMatchState } from '../../src/cricket/rosters.js';

const {
  mockGetMatchById,
  mockGetRecentBallsForInnings,
  mockGetBallsSince,
  mockGetCachedBallsSince,
  mockGetMatchViewerCount,
  mockSetInstanceViewers,
} = vi.hoisted(() => ({
  mockGetMatchById: vi.fn(),
  mockGetRecentBallsForInnings: vi.fn(async () => []),
  mockGetBallsSince: vi.fn(async () => []),
  mockGetCachedBallsSince: vi.fn(async () => []),
  mockGetMatchViewerCount: vi.fn(async (_matchId: string, local?: number) => local ?? 0),
  mockSetInstanceViewers: vi.fn(async () => {}),
}));

vi.mock('../../src/db/queries.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/db/queries.js')>();
  return {
    ...actual,
    getMatchById: mockGetMatchById,
    getRecentBallsForInnings: mockGetRecentBallsForInnings,
    getBallsSince: mockGetBallsSince,
  };
});

vi.mock('../../src/redis/client.js', () => ({
  redis: {
    publish: vi.fn(async () => 1),
  },
  redisSub: {
    on: vi.fn(),
    psubscribe: vi.fn(async () => {}),
  },
}));

vi.mock('../../src/redis/cache.js', () => ({
  getCachedBallsSince: mockGetCachedBallsSince,
  getMatchViewerCount: mockGetMatchViewerCount,
  matchEventsChannel: (matchId: string) => `match:${matchId}:events`,
  setInstanceViewers: mockSetInstanceViewers,
}));

import { env } from '../../src/env.js';
import { buildScorecard } from '../../src/cricket/engine.js';
import { MatchWsHub } from '../../src/ws/hub.js';

function makeMatchRow(id: string): DbMatchRow {
  const now = new Date();
  return {
    id,
    title: `Match ${id}`,
    team_a: 'India Legends',
    team_b: 'Australia Legends',
    overs_limit: 5,
    status: 'live',
    cycle: 1,
    last_seq: 0,
    current_innings: 1,
    batting_team: 'India Legends',
    bowling_team: 'Australia Legends',
    innings1_runs: null,
    innings1_wickets: null,
    innings1_legal_balls: null,
    innings1_summary: null,
    innings2_summary: null,
    state_json: createInitialMatchState('India Legends', 'Australia Legends'),
    winner_text: null,
    is_paused: false,
    updated_at: now,
    created_at: now,
  };
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Timed out waiting for condition');
}

function connectWs(
  url: string,
): Promise<{ ws: WebSocket; messages: Array<Record<string, unknown>>; closed: Promise<number> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: Array<Record<string, unknown>> = [];
    const closed = new Promise<number>((res) => {
      ws.once('close', (code) => res(code));
    });
    ws.on('message', (raw) => {
      messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
    });
    const timer = setTimeout(() => reject(new Error('WS connect timeout')), 3000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve({ ws, messages, closed });
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('Live viewer counts & MatchWsHub unit tests', () => {
  const origEco = env.SINGLE_INSTANCE_ECO;
  let hub: MatchWsHub;
  let server: http.Server;
  let port: number;
  const openSockets: WebSocket[] = [];

  beforeEach(async () => {
    env.SINGLE_INSTANCE_ECO = true;
    mockGetMatchById.mockReset();
    mockGetRecentBallsForInnings.mockClear();
    mockGetBallsSince.mockClear();
    mockGetCachedBallsSince.mockClear();
    mockGetMatchViewerCount.mockClear();
    mockSetInstanceViewers.mockClear();

    hub = new MatchWsHub();
    await hub.init();
    server = http.createServer((_req, res) => {
      res.statusCode = 404;
      res.end();
    });
    server.on('upgrade', (req, socket, head) => {
      hub.handleUpgrade(req, socket, head);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const ws of openSockets.splice(0)) {
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.terminate();
        }
      } catch {
        // Ignore cleanup error
      }
    }
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    env.SINGLE_INSTANCE_ECO = origEco;
  });

  it('starts at 0 for unknown matches and never goes negative', () => {
    expect(hub.getLocalViewerCount('non-existent')).toBe(0);
    expect(hub.getLocalViewerCount('')).toBe(0);
  });

  it('never counts unverified / 404 match clients or bad upgrade paths', async () => {
    mockGetMatchById.mockResolvedValue(null);

    const missing = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=missing-404`);
    openSockets.push(missing.ws);
    const closeCode = await missing.closed;
    expect(closeCode).toBe(1008);
    expect(hub.getLocalViewerCount('missing-404')).toBe(0);
    expect(
      missing.messages.some((m) => m.type === 'error' && m.code === 'MATCH_NOT_FOUND'),
    ).toBe(true);

    // Bad path rejected during HTTP upgrade
    await expect(connectWs(`ws://127.0.0.1:${port}/wrong-path?matchId=demo`)).rejects.toThrow();
    expect(hub.getLocalViewerCount('demo')).toBe(0);
  });

  it('tracks simultaneous matches accurately and enforces removeClient idempotency & non-negative bounds', async () => {
    const matchA = makeMatchRow('match-a');
    const matchB = makeMatchRow('match-b');
    mockGetMatchById.mockImplementation(async (id: string) => {
      if (id === 'match-a') return matchA;
      if (id === 'match-b') return matchB;
      return null;
    });

    const a1 = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=match-a`);
    const a2 = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=match-a`);
    const b1 = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=match-b`);
    openSockets.push(a1.ws, a2.ws, b1.ws);

    await waitForCondition(
      () => hub.getLocalViewerCount('match-a') === 2 && hub.getLocalViewerCount('match-b') === 1,
    );
    expect(hub.getLocalViewerCount('match-a')).toBe(2);
    expect(hub.getLocalViewerCount('match-b')).toBe(1);

    // Wait for debounced viewer_count broadcast
    await waitForCondition(() =>
      a1.messages.some((m) => m.type === 'viewer_count' && m.viewerCount === 2),
    );

    // Disconnect one client from match-a (remaining = 1) and verify presence sync still fires when room.size > 0
    mockSetInstanceViewers.mockClear();
    a2.ws.close();
    await a2.closed;

    // Trigger duplicate close/removeClient calls on the already-removed client to assert idempotency
    const hubInternal = hub as unknown as {
      removeClient: (c: unknown) => void;
    };
    const fakeClient = { matchId: 'match-a', counted: true };
    hubInternal.removeClient(fakeClient);
    a2.ws.emit('close');
    a2.ws.emit('error', new Error('duplicate teardown'));

    await waitForCondition(() => hub.getLocalViewerCount('match-a') === 1);
    expect(hub.getLocalViewerCount('match-a')).toBe(1);
    expect(hub.getLocalViewerCount('match-b')).toBe(1);
    expect(mockSetInstanceViewers).toHaveBeenCalledWith(expect.any(String), 'match-a', 1);

    // Close remaining clients -> both drop cleanly to 0
    a1.ws.close();
    b1.ws.close();
    await Promise.all([a1.closed, b1.closed]);
    await waitForCondition(
      () => hub.getLocalViewerCount('match-a') === 0 && hub.getLocalViewerCount('match-b') === 0,
    );
    expect(hub.getLocalViewerCount('match-a')).toBe(0);
    expect(hub.getLocalViewerCount('match-b')).toBe(0);
  });

  it('buildScorecard leaves viewerCount undefined unless explicitly passed', () => {
    const match = makeMatchRow('demo');
    const implicit = buildScorecard(match, []);
    expect(implicit.viewerCount).toBeUndefined();
    expect('viewerCount' in implicit).toBe(false);

    const explicit = buildScorecard(match, [], 17);
    expect(explicit.viewerCount).toBe(17);

    const clamped = buildScorecard(match, [], -4);
    expect(clamped.viewerCount).toBe(0);
  });
});
