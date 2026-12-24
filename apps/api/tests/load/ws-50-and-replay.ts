import WebSocket from 'ws';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const WS_URL = process.env.WS_URL ?? 'ws://localhost:4000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123';
const CLIENT_COUNT = Number(process.env.CLIENT_COUNT ?? 50);

interface ClientState {
  id: number;
  ws: WebSocket;
  receivedBalls: number[];
  latencies: number[];
}

async function loginAdmin(): Promise<string> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!res.ok) throw new Error(`Admin login failed: ${res.status}`);
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function triggerBall(matchId: string, token: string): Promise<number> {
  const res = await fetch(`${API_URL}/api/matches/${matchId}/simulate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'custom', outcome: '4' }),
  });
  if (!res.ok) throw new Error(`Simulate failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { ball: { seq: number } };
  return data.ball.seq;
}

function connectClient(
  matchId: string,
  since: number,
  id: number,
  onBall?: (seq: number, state: ClientState) => void,
): Promise<ClientState> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`);
    const state: ClientState = { id, ws, receivedBalls: [], latencies: [] };
    // Attach listener synchronously BEFORE 'open' so fast Redis replay frames aren't dropped!
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        state.receivedBalls.push(msg.seq);
        onBall?.(msg.seq, state);
      }
    });
    const timeout = setTimeout(() => reject(new Error(`Client ${id} connect timeout`)), 5000);
    ws.once('open', () => {
      clearTimeout(timeout);
      resolve(state);
    });
    ws.once('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function main() {
  const adminToken = await loginAdmin();
  const matchId = `ws-load-${Date.now()}`;

  // Create fresh isolated match so auto-simulator doesn't interfere with exact assertions
  const createRes = await fetch(`${API_URL}/api/matches`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      id: matchId,
      title: 'WS 50-Client Load Test',
      teamA: 'India Legends',
      teamB: 'Australia Legends',
      oversLimit: 5,
    }),
  });
  if (!createRes.ok) throw new Error(`Failed to create match: ${createRes.status}`);

  const pendingTimers = new Map<number, number>();
  console.log(`Connecting ${CLIENT_COUNT} concurrent WebSocket clients to ${WS_URL}...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) =>
      connectClient(matchId, 0, i, (seq, state) => {
        const sentAt = pendingTimers.get(seq);
        if (sentAt !== undefined) {
          state.latencies.push(Date.now() - sentAt);
        }
      }),
    ),
  );

  // Phase 1: Broadcast 5 live balls to all 50 clients and measure latency
  const liveSeqs: number[] = [];
  for (let i = 0; i < 5; i++) {
    const start = Date.now();
    const seq = await triggerBall(matchId, adminToken);
    pendingTimers.set(seq, start);
    liveSeqs.push(seq);
    await new Promise((r) => setTimeout(r, 150));
  }
  await new Promise((r) => setTimeout(r, 500));

  const allLatencies = clients.flatMap((c) => c.latencies).sort((a, b) => a - b);
  const p50 = allLatencies[Math.floor(allLatencies.length * 0.5)] ?? 0;
  const p95 = allLatencies[Math.floor(allLatencies.length * 0.95)] ?? 0;
  const max = allLatencies[allLatencies.length - 1] ?? 0;

  for (const c of clients) {
    const got = [...new Set(c.receivedBalls)];
    if (got.length !== liveSeqs.length || got.some((s, i) => s !== liveSeqs[i])) {
      throw new Error(`Client ${c.id} missed/reordered live balls: got=${got} expected=${liveSeqs}`);
    }
  }
  console.log(`PASS Live fan-out (${CLIENT_COUNT} clients x ${liveSeqs.length} balls): p50=${p50}ms p95=${p95}ms max=${max}ms`);
  if (max >= 1000) {
    throw new Error(`FAIL: max fan-out latency ${max}ms exceeded 1000ms SLA`);
  }

  // Phase 2: Disconnect 10 clients at seq=5, emit 5 balls offline, reconnect with ?since=5
  const lastSeqBeforeDrop = liveSeqs[liveSeqs.length - 1]!;
  for (let i = 0; i < 10; i++) {
    clients[i]!.ws.close();
  }
  await new Promise((r) => setTimeout(r, 200));

  const missedSeqs: number[] = [];
  for (let i = 0; i < 5; i++) {
    missedSeqs.push(await triggerBall(matchId, adminToken));
  }

  const reconnected = await Promise.all(
    Array.from({ length: 10 }, (_, i) => connectClient(matchId, lastSeqBeforeDrop, 100 + i)),
  );

  await new Promise((r) => setTimeout(r, 500));
  const afterReconnectSeq = await triggerBall(matchId, adminToken);
  await new Promise((r) => setTimeout(r, 500));

  const expectedReplayAndLive = [...missedSeqs, afterReconnectSeq];
  for (const c of reconnected) {
    if (
      c.receivedBalls.length !== expectedReplayAndLive.length ||
      c.receivedBalls.some((s, i) => s !== expectedReplayAndLive[i])
    ) {
      throw new Error(
        `FAIL Reconnect client ${c.id}: got=${JSON.stringify(c.receivedBalls)} expected=${JSON.stringify(expectedReplayAndLive)}`,
      );
    }
  }
  console.log(`PASS Reconnect replay (10 clients, since=${lastSeqBeforeDrop}): exact order ${expectedReplayAndLive.join(',')} with 0 gaps / 0 dupes`);

  for (const c of [...clients, ...reconnected]) {
    c.ws.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
