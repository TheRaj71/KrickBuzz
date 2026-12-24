import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

export const metricsRegistry = new Registry();

collectDefaultMetrics({
  register: metricsRegistry,
  prefix: 'krikbuzz_',
});

export const wsConnectionsActive = new Gauge({
  name: 'krikbuzz_ws_connections_active',
  help: 'Current active WebSocket connections on this instance per match',
  labelNames: ['match_id'] as const,
  registers: [metricsRegistry],
});

export const liveViewersGauge = new Gauge({
  name: 'krikbuzz_live_viewers',
  help: 'Cluster-aware live viewer count per match',
  labelNames: ['match_id'] as const,
  registers: [metricsRegistry],
});

export const wsConnectionsTotal = new Counter({
  name: 'krikbuzz_ws_connections_total',
  help: 'Total WebSocket connection attempts by match and outcome',
  labelNames: ['match_id', 'outcome'] as const,
  registers: [metricsRegistry],
});

export const wsMessagesSentTotal = new Counter({
  name: 'krikbuzz_ws_messages_sent_total',
  help: 'Total WebSocket messages sent by message type and match',
  labelNames: ['type', 'match_id'] as const,
  registers: [metricsRegistry],
});

export const chatMessagesTotal = new Counter({
  name: 'krikbuzz_chat_messages_total',
  help: 'Total chat messages processed by match and status (allowed|blocked|rate_limited|banned)',
  labelNames: ['match_id', 'status'] as const,
  registers: [metricsRegistry],
});

export const moderationDecisionsTotal = new Counter({
  name: 'krikbuzz_moderation_decisions_total',
  help: 'Total moderation decisions by tier (prefilter|jev|gemini_fallback|admin|fallback), outcome, and match',
  labelNames: ['tier', 'outcome', 'match_id'] as const,
  registers: [metricsRegistry],
});

export const moderationDurationSeconds = new Histogram({
  name: 'krikbuzz_moderation_duration_seconds',
  help: 'Duration of chat moderation evaluation in seconds by tier',
  labelNames: ['tier'] as const,
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export const moderationConfidence = new Histogram({
  name: 'krikbuzz_moderation_confidence',
  help: 'Distribution of moderation confidence scores by tier and outcome',
  labelNames: ['tier', 'outcome'] as const,
  buckets: [0.1, 0.25, 0.5, 0.65, 0.75, 0.85, 0.9, 0.95, 1.0],
  registers: [metricsRegistry],
});

export const jevFallbackTotal = new Counter({
  name: 'krikbuzz_jev_fallback_total',
  help: 'Total times Jev primary moderation fell back to Gemini by reason',
  labelNames: ['reason'] as const,
  registers: [metricsRegistry],
});

export const chatBannedUsersTotal = new Gauge({
  name: 'krikbuzz_chat_banned_users_total',
  help: 'Current number of chat-banned users',
  registers: [metricsRegistry],
});

export const ballsBowledTotal = new Counter({
  name: 'krikbuzz_balls_bowled_total',
  help: 'Total balls bowled by match and innings',
  labelNames: ['match_id', 'innings'] as const,
  registers: [metricsRegistry],
});

export const httpRequestsTotal = new Counter({
  name: 'krikbuzz_http_requests_total',
  help: 'Total HTTP requests by method, route, and status code',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new Histogram({
  name: 'krikbuzz_http_request_duration_seconds',
  help: 'HTTP request duration in seconds by method, route, and status code',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});
