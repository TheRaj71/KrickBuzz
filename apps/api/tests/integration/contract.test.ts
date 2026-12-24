import { describe, expect, it } from 'vitest';

const API_BASE = process.env.API_URL ?? 'http://localhost:4000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123';

async function jsonReq(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

describe('Krikbuzz Live contract tests (requires running API)', () => {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const fanEmail = `fan-${unique}@test.local`;
  let fanToken = '';
  let adminToken = '';
  const matchId = `contract-${unique}`;

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await jsonReq('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates fan even if role: "admin" is spoofed, and rejects duplicate', async () => {
    const res = await jsonReq('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: fanEmail,
        password: 'password123',
        name: 'Test Fan',
        role: 'admin',
      }),
    });
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.role).toBe('fan');
    fanToken = res.body.token;

    const dup = await jsonReq('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: fanEmail.toUpperCase(), password: 'password123', name: 'Dup' }),
    });
    expect(dup.status).toBe(409);
  });

  it('enforces server-side RBAC on POST /api/matches/:id/simulate', async () => {
    const unauth = await jsonReq('/api/matches/demo/simulate', { method: 'POST', body: '{}' });
    expect(unauth.status).toBe(401);

    const asFan = await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: '{}',
    });
    expect(asFan.status).toBe(403);

    const adminLogin = await jsonReq('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;
  });

  it('creates isolated match, locks predictions on start, prevents doubles, scores accurately, and updates leaderboard', async () => {
    const created = await jsonReq('/api/matches', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        id: matchId,
        title: 'Contract Test Match',
        teamA: 'India Legends',
        teamB: 'Australia Legends',
        oversLimit: 2,
      }),
    });
    expect(created.status).toBe(201);

    // Predict 6-10 for Over 1 before ball 1
    const pred1 = await jsonReq(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    expect(pred1.status).toBe(201);

    // Duplicate prediction rejected
    const predDup = await jsonReq(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
    });
    expect(predDup.status).toBe(409);

    // Predict 11+ for Over 2 (still unlocked)
    const pred2 = await jsonReq(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 2, bucket: '11+' }),
    });
    expect(pred2.status).toBe(201);

    // Bowl ball 1 of Over 1 (1 run) -> locks Over 1!
    const b1 = await jsonReq(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'custom', outcome: '1' }),
    });
    expect(b1.status).toBe(200);
    expect(b1.body.ball.seq).toBe(1);

    // Verify new fan cannot predict Over 1 once started
    const fan2 = await jsonReq('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: `fan2-${unique}@test.local`, password: 'password123', name: 'Fan 2' }),
    });
    const locked = await jsonReq(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    expect(locked.status).toBe(409);

    // Bowl 5 more balls totaling 8 runs in Over 1 (1 + 4 + 1 + 1 + 1 + 0 = 8 -> bucket 6-10 exact = 10 pts)
    for (const outcome of ['4', '1', '1', '1', '0']) {
      const r = await jsonReq(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ action: 'custom', outcome }),
      });
      expect(r.status).toBe(200);
    }

    // Verify /balls?since=3 returns balls 4,5,6 in order
    const replay = await jsonReq(`/api/matches/${matchId}/balls?since=3`);
    expect(replay.status).toBe(200);
    expect(replay.body.balls.map((b: { seq: number }) => b.seq)).toEqual([4, 5, 6]);

    // Verify leaderboard shows exact 10 pts
    const lb = await jsonReq(`/api/matches/${matchId}/leaderboard`);
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard[0].points).toBe(10);
    expect(lb.body.leaderboard[0].exactHits).toBe(1);
  });

  it('enforces AI moderation (422) and 5 msgs / 10s rate limit (429) in chat', async () => {
    const abusive = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'you are a f*ck idiot' }),
    });
    expect(abusive.status).toBe(422);

    // 1 abusive counted above + 4 allowed = 5 total within 10s
    for (let i = 0; i < 4; i++) {
      const ok = await jsonReq(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fanToken}` },
        body: JSON.stringify({ text: `Go team! message ${i + 1}` }),
      });
      expect(ok.status).toBe(201);
    }

    const limited = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'Message 6 should be rate limited' }),
    });
    expect(limited.status).toBe(429);
  });

  it('answers grounded match questions and refuses out-of-scope queries', async () => {
    const stat = await jsonReq(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    expect(stat.status).toBe(200);
    expect(typeof stat.body.answer).toBe('string');
    expect(stat.body.answer.length).toBeGreaterThan(5);

    const oos = await jsonReq(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: 'What is the weather tomorrow and Kohli IPL career runs?' }),
    });
    expect(oos.status).toBe(200);
    expect(oos.body.answer.toLowerCase()).toMatch(/don't have|not available|cannot|can only/);
  });
});
