import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

const API_BASE = process.env.API_URL ?? 'http://localhost:4000';
const WS_BASE = process.env.WS_URL ?? API_BASE.replace(/^http/, 'ws');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123';

const REQUIRED_METRICS = [
  'krikbuzz_ws_connections_active',
  'krikbuzz_live_viewers',
  'krikbuzz_chat_messages_total',
  'krikbuzz_moderation_decisions_total',
  'krikbuzz_http_requests_total',
  'krikbuzz_process_resident_memory_bytes',
] as const;

interface WsClientHandle {
  ws: WebSocket;
  messages: Array<Record<string, unknown>>;
  closed: Promise<number>;
}

const trackedSockets: WebSocket[] = [];

async function jsonReq(reqPath: string, init: RequestInit = {}) {
  const headers: Record<string, string> = {
    ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  };
  const res = await fetch(`${API_BASE}${reqPath}`, {
    ...init,
    headers,
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

async function waitFor<T>(
  check: () => Promise<T | null | false | undefined> | T | null | false | undefined,
  timeoutMs = 5000,
  intervalMs = 100,
  label = 'condition',
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown;
  while (Date.now() < deadline) {
    try {
      const val = await check();
      if (val !== null && val !== false && val !== undefined) {
        return val;
      }
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for ${label}${lastErr ? `: ${String(lastErr)}` : ''}`,
  );
}

function connectWs(matchId: string, token?: string, since = 0): Promise<WsClientHandle> {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ matchId, since: String(since) });
    if (token) params.set('token', token);

    const ws = new WebSocket(`${WS_BASE}/ws?${params.toString()}`);
    trackedSockets.push(ws);
    const messages: Array<Record<string, unknown>> = [];
    const closed = new Promise<number>((res) => {
      ws.once('close', (code) => res(code));
    });

    ws.on('message', (raw) => {
      try {
        messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
      } catch {
        // Ignore non-JSON frames
      }
    });

    const timeout = setTimeout(() => reject(new Error(`WS connect timeout for ${matchId}`)), 5000);
    ws.once('open', () => {
      clearTimeout(timeout);
      resolve({ ws, messages, closed });
    });
    ws.once('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function closeWsClients(...clients: WsClientHandle[]): Promise<void> {
  await Promise.all(
    clients.map(async (c) => {
      if (c.ws.readyState === WebSocket.OPEN || c.ws.readyState === WebSocket.CONNECTING) {
        c.ws.close();
        await Promise.race([c.closed, new Promise((r) => setTimeout(r, 1500))]);
      }
    }),
  );
}

describe('Krikbuzz Live R1-R4 enhanced acceptance tests (live stack)', () => {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const fan1Email = `enh-fan1-${unique}@test.local`;
  const fan2Email = `enh-fan2-${unique}@test.local`;
  const matchId = `enh-${unique}`;

  let fan1Token = '';
  let fan1Id = '';
  let fan2Token = '';
  let fan2Id = '';
  let adminToken = '';
  let adminId = '';

  beforeAll(async () => {
    const [f1, f2, admin] = await Promise.all([
      jsonReq('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          email: fan1Email,
          password: 'password123',
          name: `Enh Fan1 ${unique}`,
        }),
      }),
      jsonReq('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          email: fan2Email,
          password: 'password123',
          name: `Enh Fan2 ${unique}`,
        }),
      }),
      jsonReq('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      }),
    ]);

    expect(f1.status).toBe(201);
    expect(f2.status).toBe(201);
    expect(admin.status).toBe(200);

    fan1Token = f1.body.token;
    fan1Id = f1.body.user.id;
    fan2Token = f2.body.token;
    fan2Id = f2.body.user.id;
    adminToken = admin.body.token;
    adminId = admin.body.user.id;

    const created = await jsonReq('/api/matches', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        id: matchId,
        title: `Enhanced Test Match ${unique}`,
        teamA: 'India Legends',
        teamB: 'Australia Legends',
        oversLimit: 5,
      }),
    });
    expect(created.status).toBe(201);
  });

  afterEach(async () => {
    while (trackedSockets.length > 0) {
      const ws = trackedSockets.pop()!;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  });

  afterAll(async () => {
    // Ensure test accounts return to non-admin, unbanned state if needed
    await jsonReq(`/api/admin/users/${fan1Id}/unban`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: '{}',
    }).catch(() => {});
  });

  it('R1: tracks live viewer counts across simultaneous matches without phantom/negative counts or ball clobbering', async () => {
    const demoInitial = await jsonReq('/api/matches/demo/viewers');
    expect(demoInitial.status).toBe(200);
    const demoBaseline = Number(demoInitial.body.viewerCount);
    expect(demoBaseline).toBeGreaterThanOrEqual(0);

    const customInitial = await jsonReq(`/api/matches/${matchId}/viewers`);
    expect(customInitial.status).toBe(200);
    expect(customInitial.body.viewerCount).toBe(0);

    const [demoWs1, demoWs2, matchWs1, matchWs2] = await Promise.all([
      connectWs('demo'),
      connectWs('demo'),
      connectWs(matchId),
      connectWs(matchId),
    ]);

    try {
      await waitFor(
        () =>
          matchWs1.messages.some((m) => m.type === 'viewer_count' && m.viewerCount === 2) &&
          demoWs1.messages.some(
            (m) => m.type === 'viewer_count' && m.viewerCount === demoBaseline + 2,
          ),
        5000,
        100,
        'WS viewer_count=2 broadcast',
      );

      const [vDemo, vMatch, listRes] = await Promise.all([
        jsonReq('/api/matches/demo/viewers'),
        jsonReq(`/api/matches/${matchId}/viewers`),
        jsonReq('/api/matches'),
      ]);
      expect(vDemo.body.viewerCount).toBe(demoBaseline + 2);
      expect(vMatch.body.viewerCount).toBe(2);

      const matchesList = listRes.body.matches as Array<{ id: string; viewerCount: number }>;
      expect(matchesList.find((m) => m.id === matchId)?.viewerCount).toBe(2);
      expect(matchesList.find((m) => m.id === 'demo')?.viewerCount).toBe(demoBaseline + 2);

      // Verify ball broadcasts do NOT carry or clobber viewerCount
      const simRes = await jsonReq(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ action: 'custom', outcome: '4' }),
      });
      expect(simRes.status).toBe(200);
      expect(simRes.body.scorecard.viewerCount).toBeUndefined();

      const ballFrame = await waitFor(
        () =>
          matchWs1.messages.find(
            (m) => m.type === 'ball' && m.seq === simRes.body.ball.seq,
          ) as { scorecard?: { viewerCount?: unknown } } | undefined,
        4000,
        50,
        'ball WS frame',
      );
      expect(ballFrame.scorecard?.viewerCount).toBeUndefined();

      // Disconnect one viewer from custom match -> count drops cleanly to 1
      await closeWsClients(matchWs2);
      await waitFor(
        async () => {
          const r = await jsonReq(`/api/matches/${matchId}/viewers`);
          return r.body.viewerCount === 1;
        },
        5000,
        100,
        'viewerCount=1 after 1 disconnect',
      );
      await waitFor(
        () => matchWs1.messages.some((m) => m.type === 'viewer_count' && m.viewerCount === 1),
        4000,
        100,
        'WS viewer_count=1 after disconnect',
      );

      // Disconnect all remaining clients -> return cleanly to 0 / baseline
      await closeWsClients(matchWs1, demoWs1, demoWs2);
      await waitFor(
        async () => {
          const [rMatch, rDemo] = await Promise.all([
            jsonReq(`/api/matches/${matchId}/viewers`),
            jsonReq('/api/matches/demo/viewers'),
          ]);
          return rMatch.body.viewerCount === 0 && rDemo.body.viewerCount === demoBaseline;
        },
        6000,
        150,
        'viewerCounts reset to baseline after all disconnects',
      );
    } finally {
      await closeWsClients(demoWs1, demoWs2, matchWs1, matchWs2);
    }
  });

  it('R2: enforces admin RBAC, deletes chat messages with WS/log sync, supports autocomplete promote + immediate permissions + demote safeguards, and enforces HTTP/WS bans', async () => {
    // 1. Unauthenticated & non-admin RBAC checks across admin endpoints
    const adminEndpoints: Array<{ method: string; path: string; body?: string }> = [
      { method: 'GET', path: '/api/admin/admins' },
      { method: 'GET', path: '/api/admin/bans' },
      { method: 'GET', path: '/api/admin/users/search?q=enh' },
      { method: 'GET', path: `/api/admin/matches/${matchId}/moderation-logs` },
      { method: 'GET', path: '/api/admin/metrics/summary' },
      {
        method: 'DELETE',
        path: `/api/admin/matches/${matchId}/chat/00000000-0000-0000-0000-000000000000`,
      },
      { method: 'POST', path: `/api/admin/users/${fan1Id}/ban`, body: '{}' },
      { method: 'POST', path: `/api/admin/users/${fan1Id}/unban`, body: '{}' },
      { method: 'POST', path: '/api/admin/admins/promote', body: JSON.stringify({ userId: fan2Id }) },
      { method: 'POST', path: '/api/admin/admins/demote', body: JSON.stringify({ userId: fan2Id }) },
    ];

    for (const ep of adminEndpoints) {
      const unauth = await jsonReq(ep.path, { method: ep.method, body: ep.body });
      expect(unauth.status).toBe(401);

      const asFan = await jsonReq(ep.path, {
        method: ep.method,
        headers: { Authorization: `Bearer ${fan1Token}` },
        body: ep.body,
      });
      expect(asFan.status).toBe(403);
    }

    // 2. Admin deletes a chat message -> HTTP GET removes it, WS broadcasts chat_deleted, logs record removed/admin
    const observer = await connectWs(matchId);
    await waitFor(
      () => observer.messages.some((m) => m.type === 'viewer_count'),
      4000,
      50,
      'observer ready',
    );

    const posted = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ text: 'Clean message to be removed by admin' }),
    });
    expect(posted.status).toBe(201);
    const msgId = posted.body.message.id as string;

    const chatBefore = await jsonReq(`/api/matches/${matchId}/chat`);
    expect(
      (chatBefore.body.messages as Array<{ id: string }>).some((m) => m.id === msgId),
    ).toBe(true);

    const delRes = await jsonReq(`/api/admin/matches/${matchId}/chat/${msgId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Admin cleanup test' }),
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ ok: true, messageId: msgId });

    const chatAfter = await jsonReq(`/api/matches/${matchId}/chat`);
    expect(
      (chatAfter.body.messages as Array<{ id: string }>).some((m) => m.id === msgId),
    ).toBe(false);

    await waitFor(
      () =>
        observer.messages.some(
          (m) => m.type === 'chat_deleted' && m.matchId === matchId && m.messageId === msgId,
        ),
      4000,
      50,
      'chat_deleted WS broadcast',
    );

    const logsAfterDel = await jsonReq(`/api/admin/matches/${matchId}/moderation-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(logsAfterDel.status).toBe(200);
    const removalLog = (
      logsAfterDel.body.logs as Array<{
        action: string;
        source: string;
        messageId: string | null;
      }>
    ).find((l) => l.action === 'removed' && l.messageId === msgId);
    expect(removalLog).toBeDefined();
    expect(removalLog?.source).toBe('admin');

    await closeWsClients(observer);

    // 3. Autocomplete search + promote + immediate JWT admin permissions + demote safeguards
    const searchRes = await jsonReq(
      `/api/admin/users/search?q=${encodeURIComponent(fan2Email)}`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    expect(searchRes.status).toBe(200);
    expect(
      (searchRes.body.users as Array<{ id: string; role: string }>).some(
        (u) => u.id === fan2Id && u.role === 'fan',
      ),
    ).toBe(true);

    const promoteRes = await jsonReq('/api/admin/admins/promote', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ userId: fan2Id }),
    });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.user.role).toBe('admin');

    const adminsRes = await jsonReq('/api/admin/admins', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminsRes.status).toBe(200);
    expect((adminsRes.body.admins as Array<{ id: string }>).some((a) => a.id === fan2Id)).toBe(
      true,
    );

    // Promoted fan2 immediately gains admin permissions with EXISTING JWT (no re-login)
    const fan2ImmediateAdmin = await jsonReq('/api/admin/metrics/summary', {
      headers: { Authorization: `Bearer ${fan2Token}` },
    });
    expect(fan2ImmediateAdmin.status).toBe(200);

    // Demote safeguards: cannot demote self (400), cannot demote primary admin (409)
    const selfDemote = await jsonReq('/api/admin/admins/demote', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ userId: fan2Id }),
    });
    expect(selfDemote.status).toBe(400);

    const primaryDemote = await jsonReq('/api/admin/admins/demote', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ userId: adminId }),
    });
    expect(primaryDemote.status).toBe(409);

    const demoteRes = await jsonReq('/api/admin/admins/demote', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ userId: fan2Id }),
    });
    expect(demoteRes.status).toBe(200);
    expect(demoteRes.body.user.role).toBe('fan');

    const revokedAdmin = await jsonReq('/api/admin/admins', {
      headers: { Authorization: `Bearer ${fan2Token}` },
    });
    expect(revokedAdmin.status).toBe(403);

    // 4. Banning & unbanning across HTTP and WS
    const banRes = await jsonReq(`/api/admin/users/${fan1Id}/ban`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Toxic chat behavior', matchId }),
    });
    expect(banRes.status).toBe(200);
    expect(banRes.body.user.isChatBanned).toBe(true);

    const bansList = await jsonReq('/api/admin/bans', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(bansList.status).toBe(200);
    expect((bansList.body.users as Array<{ id: string }>).some((u) => u.id === fan1Id)).toBe(true);

    // Banned user cannot be promoted (409)
    const promoteBanned = await jsonReq('/api/admin/admins/promote', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ userId: fan1Id }),
    });
    expect(promoteBanned.status).toBe(409);

    // Banned user rejected on HTTP POST chat (403 CHAT_BANNED)
    const bannedHttp = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ text: 'Can I chat while banned?' }),
    });
    expect(bannedHttp.status).toBe(403);
    expect(bannedHttp.body.code).toBe('CHAT_BANNED');

    // Banned user rejected on WS { type: 'chat' } with CHAT_BANNED
    const bannedWs = await connectWs(matchId, fan1Token);
    await waitFor(
      () => bannedWs.messages.some((m) => m.type === 'viewer_count'),
      4000,
      50,
      'banned WS live',
    );
    bannedWs.ws.send(JSON.stringify({ type: 'chat', text: 'WS message while banned' }));
    await waitFor(
      () => bannedWs.messages.some((m) => m.type === 'error' && m.code === 'CHAT_BANNED'),
      4000,
      50,
      'WS CHAT_BANNED error',
    );
    await closeWsClients(bannedWs);

    // Unban restores HTTP & WS chat ability
    const unbanRes = await jsonReq(`/api/admin/users/${fan1Id}/unban`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Appeal approved', matchId }),
    });
    expect(unbanRes.status).toBe(200);
    expect(unbanRes.body.user.isChatBanned).toBe(false);

    const unbannedHttp = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ text: 'Back in the stadium chat!' }),
    });
    expect(unbannedHttp.status).toBe(201);
  });

  it('R3: blocks profanity pre-broadcast via HTTP & WS, suppresses broadcast, logs reason/source/confidence, and allows clean banter', async () => {
    const observer = await connectWs(matchId);
    const senderWs = await connectWs(matchId, fan2Token);
    await waitFor(
      () =>
        observer.messages.some((m) => m.type === 'viewer_count') &&
        senderWs.messages.some((m) => m.type === 'viewer_count'),
      4000,
      50,
      'R3 WS clients ready',
    );

    const hinglishText = `tu ekdum chutiya hai ${unique}`;
    const englishText = `what a bullshit call ${unique}`;
    const cleanText = `Great boundary! Smash the bowler ${unique}`;

    // HTTP Hinglish abuse -> 422 prefilter
    const blockedHttp = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ text: hinglishText }),
    });
    expect(blockedHttp.status).toBe(422);
    expect(blockedHttp.body.source).toBe('prefilter');
    expect(typeof blockedHttp.body.confidence).toBe('number');

    // WS English abuse -> MODERATION_BLOCKED error to sender
    senderWs.ws.send(JSON.stringify({ type: 'chat', text: englishText }));
    await waitFor(
      () => senderWs.messages.some((m) => m.type === 'error' && m.code === 'MODERATION_BLOCKED'),
      4000,
      50,
      'WS MODERATION_BLOCKED',
    );

    // Clean banter passes (201) and broadcasts to observer
    const cleanHttp = await jsonReq(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ text: cleanText }),
    });
    expect(cleanHttp.status).toBe(201);

    await waitFor(
      () =>
        observer.messages.some(
          (m) =>
            m.type === 'chat' &&
            (m.message as { text?: string } | undefined)?.text === cleanText,
        ),
      4000,
      50,
      'clean WS chat broadcast',
    );

    // Neither blocked message ever reached chat history or observer WS
    const observerTexts = observer.messages
      .filter((m) => m.type === 'chat')
      .map((m) => (m.message as { text?: string })?.text);
    expect(observerTexts).not.toContain(hinglishText);
    expect(observerTexts).not.toContain(englishText);

    const history = await jsonReq(`/api/matches/${matchId}/chat`);
    const historyTexts = (history.body.messages as Array<{ text: string }>).map((m) => m.text);
    expect(historyTexts).toContain(cleanText);
    expect(historyTexts).not.toContain(hinglishText);
    expect(historyTexts).not.toContain(englishText);

    // Moderation logs contain both blocked entries with source='prefilter', reason, and numeric confidence
    const logsRes = await jsonReq(`/api/admin/matches/${matchId}/moderation-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(logsRes.status).toBe(200);
    const logs = logsRes.body.logs as Array<{
      action: string;
      source: string;
      reason: string;
      confidence: number | null;
      messageText: string | null;
    }>;

    for (const blockedText of [hinglishText, englishText]) {
      const entry = logs.find((l) => l.messageText === blockedText);
      expect(entry).toBeDefined();
      expect(entry?.action).toBe('blocked');
      expect(entry?.source).toBe('prefilter');
      expect(typeof entry?.reason).toBe('string');
      expect((entry?.reason ?? '').length).toBeGreaterThan(0);
      expect(typeof entry?.confidence).toBe('number');
    }

    await closeWsClients(observer, senderWs);
  });

  it('R4: exports Prometheus metrics on /metrics and validates Grafana dashboard PromQL queries', async () => {
    // Check /metrics on API_BASE (:4000) and direct instances (:4001, :4002) if reachable
    const candidateUrls = [
      process.env.METRICS_URL ?? 'http://localhost:4001/metrics',
      'http://localhost:4002/metrics',
      `${API_BASE}/metrics`,
    ];

    const exportedMetricTexts: string[] = [];
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const text = await res.text();
          for (const metric of REQUIRED_METRICS) {
            expect(text, `Missing ${metric} at ${url}`).toContain(metric);
          }
          exportedMetricTexts.push(text);
        }
      } catch {
        // Direct instance port may not be exposed in single-instance runs; API_BASE/metrics must succeed
      }
    }
    expect(exportedMetricTexts.length).toBeGreaterThanOrEqual(1);

    // Explicitly verify direct metrics endpoint returns 200 and public proxy blocks /metrics (403)
    const metricsHeaders: Record<string, string> = process.env.METRICS_TOKEN
      ? { Authorization: `Bearer ${process.env.METRICS_TOKEN}` }
      : {};
    const mainMetricsUrl = process.env.METRICS_URL ?? 'http://localhost:4001/metrics';
    const mainMetricsRes = await fetch(mainMetricsUrl, { headers: metricsHeaders });
    expect(mainMetricsRes.status).toBe(200);
    const mainMetricsText = await mainMetricsRes.text();
    for (const metric of REQUIRED_METRICS) {
      expect(mainMetricsText).toContain(metric);
    }

    const proxyMetricsRes = await fetch(`${API_BASE}/metrics`);
    expect([401, 403]).toContain(proxyMetricsRes.status);

    // Parse all exported metric names from Prometheus exposition text
    const exportedNames = new Set<string>();
    for (const line of mainMetricsText.split('\n')) {
      const m = line.match(/^#\s+TYPE\s+([a-zA-Z0-9_:]+)\s+/);
      if (m?.[1]) exportedNames.add(m[1]);
    }

    // Load and validate Grafana dashboard JSON
    const here = path.dirname(fileURLToPath(import.meta.url));
    const dashboardPath = path.resolve(
      here,
      '../../../../observability/grafana/dashboards/krikbuzz-live-overview.json',
    );
    const rawDashboard = fs.readFileSync(dashboardPath, 'utf8');
    const dashboard = JSON.parse(rawDashboard) as {
      uid: string;
      panels: Array<{
        type: string;
        title: string;
        datasource?: { type?: string; uid?: string };
        targets?: Array<{
          expr?: string;
          datasource?: { type?: string; uid?: string };
        }>;
      }>;
    };

    expect(dashboard.uid).toBe('krikbuzz-live-overview');
    const dataPanels = dashboard.panels.filter((p) => p.type !== 'row');
    expect(dataPanels.length).toBeGreaterThan(0);

    for (const panel of dataPanels) {
      expect(panel.datasource?.uid, `Panel "${panel.title}" datasource.uid`).toBe('prometheus');
      expect(panel.targets?.length ?? 0, `Panel "${panel.title}" targets`).toBeGreaterThan(0);

      for (const target of panel.targets ?? []) {
        if (target.datasource?.uid) {
          expect(target.datasource.uid).toBe('prometheus');
        }
        const expr = target.expr ?? '';
        const referencedMetrics = expr.match(/\bkrikbuzz_[a-zA-Z0-9_]+\b/g) ?? [];
        expect(referencedMetrics.length, `Panel "${panel.title}" expr "${expr}"`).toBeGreaterThan(0);

        for (const rawName of referencedMetrics) {
          const baseName = rawName.replace(/_(bucket|sum|count)$/, '');
          expect(
            exportedNames.has(baseName),
            `Panel "${panel.title}" references unknown metric "${rawName}" (base "${baseName}")`,
          ).toBe(true);
        }
      }
    }
  });
});
