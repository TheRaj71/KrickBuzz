import type {
  AdminAiReportDTO,
  AdminMetricsSummaryDTO,
  AdminUserDTO,
  AuthResponse,
  BallDTO,
  ChatAppealDTO,
  ChatConfigDTO,
  ChatMessageDTO,
  CustomOutcome,
  LeaderboardEntryDTO,
  MatchFactSheetDTO,
  MatchInfoDTO,
  MatchSummaryDTO,
  ModerationAction,
  ModerationLogDTO,
  ModerationSource,
  NewsResponseDTO,
  OAuthProvidersDTO,
  PredictionBucket,
  PredictionDTO,
  UserDTO,
} from '@krikbuzz/shared';

const envApi = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const envWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();

export const API_BASE = envApi && envApi.length > 0 ? envApi.replace(/\/$/, '') : '';
export const WS_BASE =
  envWs && envWs.length > 0
    ? envWs.replace(/\/$/, '')
    : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;

export class ApiError extends Error {
  status: number;
  retryAfterMs?: number;
  code?: string;
  source?: string;
  sourceLabel?: string;
  confidence?: number;
  strikeCount?: number;
  reason?: string;
  muted?: boolean;
  banned?: boolean;

  constructor(
    status: number,
    message: string,
    opts?: {
      retryAfterMs?: number;
      code?: string;
      source?: string;
      sourceLabel?: string;
      confidence?: number;
      strikeCount?: number;
      reason?: string;
      muted?: boolean;
      banned?: boolean;
    },
  ) {
    super(message);
    this.status = status;
    this.retryAfterMs = opts?.retryAfterMs;
    this.code = opts?.code;
    this.source = opts?.source;
    this.sourceLabel = opts?.sourceLabel;
    this.confidence = opts?.confidence;
    this.strikeCount = opts?.strikeCount;
    this.reason = opts?.reason;
    this.muted = opts?.muted;
    this.banned = opts?.banned;
  }
}

async function request<T>(
  path: string,
  opts: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    ...((opts.headers as Record<string, string> | undefined) ?? {}),
  };

  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, {
      retryAfterMs: typeof data.retryAfterMs === 'number' ? data.retryAfterMs : undefined,
      code: typeof data.code === 'string' ? data.code : undefined,
      source: typeof data.source === 'string' ? data.source : undefined,
      sourceLabel: typeof data.sourceLabel === 'string' ? data.sourceLabel : undefined,
      confidence: typeof data.confidence === 'number' ? data.confidence : undefined,
      strikeCount: typeof data.strikeCount === 'number' ? data.strikeCount : undefined,
      reason: typeof data.reason === 'string' ? data.reason : undefined,
      muted: Boolean(data.muted),
      banned: Boolean(data.banned),
    });
  }
  return data as T;
}

export interface ModerationLogsResponse {
  matchId: string;
  logs: ModerationLogDTO[];
  summary: {
    total: number;
    bySource: {
      prefilter: number;
      jev: number;
      gemini_fallback: number;
      admin: number;
    };
  };
}

export const api = {
  signup: (email: string, password: string, name: string) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: (token: string) => request<{ user: UserDTO }>('/api/auth/me', { token }),

  uploadAvatar: (token: string, dataUrl: string) =>
    request<{ user: UserDTO }>('/api/auth/avatar', {
      method: 'POST',
      token,
      body: JSON.stringify({ dataUrl }),
    }),

  removeAvatar: (token: string) =>
    request<{ user: UserDTO }>('/api/auth/avatar', {
      method: 'DELETE',
      token,
    }),

  oauthProviders: () => request<OAuthProvidersDTO>('/api/auth/providers'),

  oauthExchange: (code: string) =>
    request<AuthResponse>('/api/auth/oauth/exchange', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  listMatches: () => request<{ matches: MatchSummaryDTO[] }>('/api/matches'),

  getMatchInfo: (matchId: string) =>
    request<{ info: MatchInfoDTO }>(`/api/matches/${encodeURIComponent(matchId)}/info`),

  getNews: (opts?: { category?: string; q?: string; refresh?: boolean }) => {
    const params = new URLSearchParams();
    if (opts?.category && opts.category !== 'All') params.set('category', opts.category);
    if (opts?.q) params.set('q', opts.q);
    if (opts?.refresh) params.set('refresh', '1');
    const qs = params.toString();
    return request<NewsResponseDTO>(`/api/news${qs ? `?${qs}` : ''}`);
  },

  getMatchViewers: (matchId: string) =>
    request<{ matchId: string; viewerCount: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/viewers`,
    ),

  getBalls: (matchId: string, since = 0) =>
    request<{ balls: BallDTO[] }>(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`),

  getScorecard: (matchId: string) =>
    request<{ factSheet: MatchFactSheetDTO }>(`/api/matches/${encodeURIComponent(matchId)}/scorecard`),

  getLeaderboard: (matchId: string) =>
    request<{ matchId: string; cycle: number; leaderboard: LeaderboardEntryDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    ),

  getMyPredictions: (matchId: string, token: string) =>
    request<{ matchId: string; cycle: number; predictions: PredictionDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      { token },
    ),

  submitPrediction: (
    matchId: string,
    token: string,
    innings: 1 | 2,
    over: number,
    bucket: PredictionBucket,
  ) =>
    request<{ prediction: PredictionDTO }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ innings, over, bucket }),
      },
    ),

  getChat: (matchId: string) =>
    request<{ messages: ChatMessageDTO[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat`),

  getChatConfig: (matchId: string) =>
    request<ChatConfigDTO>(`/api/matches/${encodeURIComponent(matchId)}/chat/config`),

  setAdminChatCooldown: (matchId: string, token: string, cooldownSeconds: number) =>
    request<ChatConfigDTO>(`/api/admin/matches/${encodeURIComponent(matchId)}/chat/config`, {
      method: 'POST',
      token,
      body: JSON.stringify({ cooldownSeconds }),
    }),

  submitChatAppeal: (matchId: string, token: string, reason: string) =>
    request<{ appeal: ChatAppealDTO }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat/appeals`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ reason }),
      },
    ),

  listAdminAppeals: (token: string, status?: 'open' | 'resolved' | 'dismissed') => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ appeals: ChatAppealDTO[] }>(`/api/admin/appeals${qs}`, { token });
  },

  resolveAdminAppeal: (
    token: string,
    appealId: string,
    action: 'unblock' | 'dismiss',
    note?: string,
  ) =>
    request<{ ok: boolean; status: string }>(
      `/api/admin/appeals/${encodeURIComponent(appealId)}/resolve`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ action, ...(note ? { note } : {}) }),
      },
    ),

  sendChat: (matchId: string, token: string, text: string) =>
    request<{ message: ChatMessageDTO }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      token,
      body: JSON.stringify({ text }),
    }),

  askMatch: (matchId: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (
    matchId: string,
    token: string,
    payload: { action: 'ball' | 'custom' | 'pause' | 'resume' | 'reset'; outcome?: CustomOutcome },
  ) =>
    request<{ ok: boolean; isPaused?: boolean; ball?: BallDTO; scorecard?: unknown }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      },
    ),

  createMatch: (
    token: string,
    payload: { id: string; title: string; teamA: string; teamB: string; oversLimit: number },
  ) =>
    request<{ match: MatchSummaryDTO }>('/api/matches', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    }),

  deleteAdminChatMessage: (
    matchId: string,
    token: string,
    messageId: string,
    reason?: string,
  ) =>
    request<{ ok: boolean; messageId: string }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/chat/${encodeURIComponent(messageId)}`,
      {
        method: 'DELETE',
        token,
        body: JSON.stringify(reason ? { reason } : {}),
      },
    ),

  getModerationLogs: (
    matchId: string,
    token: string,
    opts?: {
      limit?: number;
      source?: Exclude<ModerationSource, 'fallback'> | '';
      action?: ModerationAction | '';
      cycle?: number;
    },
  ) => {
    const params = new URLSearchParams();
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.source) params.set('source', opts.source);
    if (opts?.action) params.set('action', opts.action);
    if (opts?.cycle) params.set('cycle', String(opts.cycle));
    const qs = params.toString();
    return request<ModerationLogsResponse>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/moderation-logs${qs ? `?${qs}` : ''}`,
      { token },
    );
  },

  banUser: (
    userId: string,
    token: string,
    payload?: { reason?: string; matchId?: string },
  ) =>
    request<{ user: AdminUserDTO }>(
      `/api/admin/users/${encodeURIComponent(userId)}/ban`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload ?? {}),
      },
    ),

  unbanUser: (
    userId: string,
    token: string,
    payload?: { reason?: string; matchId?: string },
  ) =>
    request<{ user: AdminUserDTO }>(
      `/api/admin/users/${encodeURIComponent(userId)}/unban`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload ?? {}),
      },
    ),

  listBannedUsers: (token: string) =>
    request<{ users: AdminUserDTO[] }>('/api/admin/bans', { token }),

  listAdmins: (token: string) =>
    request<{ admins: AdminUserDTO[] }>('/api/admin/admins', { token }),

  searchUsers: (token: string, query: string, limit = 10) => {
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    return request<{ users: AdminUserDTO[] }>(
      `/api/admin/users/search?${params.toString()}`,
      { token },
    );
  },

  promoteAdmin: (token: string, userId: string) =>
    request<{ user: AdminUserDTO }>('/api/admin/admins/promote', {
      method: 'POST',
      token,
      body: JSON.stringify({ userId }),
    }),

  demoteAdmin: (token: string, userId: string) =>
    request<{ user: AdminUserDTO }>('/api/admin/admins/demote', {
      method: 'POST',
      token,
      body: JSON.stringify({ userId }),
    }),

  getAdminMetricsSummary: (token: string) =>
    request<AdminMetricsSummaryDTO>('/api/admin/metrics/summary', { token }),

  getAdminMetricsRaw: (token: string) =>
    request<{ contentType: string; text: string; generatedAt: string }>(
      '/api/admin/metrics/raw',
      { token },
    ),

  runAdminAiReport: (token: string, payload: { matchId?: string; question?: string }) =>
    request<AdminAiReportDTO>('/api/admin/ai/report', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    }),

  getVapidKey: () => request<{ enabled: boolean; publicKey: string | null }>('/api/push/vapid-public-key'),

  subscribePush: (sub: PushSubscriptionJSON, token?: string | null) =>
    request<{ ok: boolean }>('/api/push/subscribe', {
      method: 'POST',
      token,
      body: JSON.stringify({
        endpoint: sub.endpoint,
        keys: sub.keys,
      }),
    }),

  unsubscribePush: (endpoint: string, token?: string | null) =>
    request<{ ok: boolean; removed: number }>('/api/push/unsubscribe', {
      method: 'POST',
      token,
      body: JSON.stringify({ endpoint }),
    }),
};
