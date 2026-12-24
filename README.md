# Krikbuzz Live — Real-Time AI Cricket Match Centre

Built for the **India AI Open · Full Stack Developer** challenge.

## Architecture

- **`packages/shared`**: Shared TypeScript contracts, Zod schemas, cricket overs/run-rate math, and prediction bucket scoring (`10` exact, `3` adjacent, `0` otherwise).
- **`apps/api`**: **Fastify 5 + native `ws` (Node.js + TypeScript)**
  - **Auth (M1 + OAuth):** Stateless JWT (`jose`, HS256) + `crypto.scrypt` password hashing + optional Google/GitHub OAuth 2.0 PKCE (`arctic`) with 60s single-use Redis code exchange. Roles `fan` and `admin` strictly enforced on the server.
  - **Live Feed & Cricket Engine (M2):** PostgreSQL-persisted balls with strictly monotonic `seq` per cycle (`FOR UPDATE` row lock), legal-ball overs, strike/bowler rotation, free-hit rules, and auto-looping `demo` match simulator (distributed Redis leader lock).
  - **Real-Time WS Hub & Scaling (M3 + G1):** Native `ws` with `perMessageDeflate: false`, single JSON serialization per room, Redis sorted-set ball ring buffer, **gap-free reconnect replay** (`replaying` buffer registered before DB/Redis query, deduplicating by `seq`), and **Redis Pub/Sub across multiple API instances**.
  - **Predictions & Leaderboard (M4):** Atomic over locking once the first ball arrives, unique constraint per fan/over, exact `+10` / adjacent `+3` scoring, Redis-cached live leaderboard.
  - **Fan Chat (M5):** Redis Lua atomic sliding-window rate limit (**5 msgs / 10s** → `429`) + two-stage moderation (deterministic pre-filter + Gemini classifier → `422`).
  - **AI Features (M6 + G2):** Google Gemini (`@google/genai`) with env-configurable active models (`gemini-3.5-flash-lite` & `gemini-3.8-flash`):
    - **M6a:** Non-blocking async 1-line ball commentary strictly from ball data (with viewer-aware + RPM quota guard and grounded fallback).
    - **M6b:** Zero-hallucination "Ask the match" from a deterministic SQL/TS Match Fact Sheet + out-of-scope refusal + numeric grounding sanity check.
    - **G2:** 3-highlight AI innings summary when each innings completes.
  - **Bonus:** Web Push VAPID notifications for wickets (`web-push`).
- **`apps/web`**: Mobile-first **Liquid-Glass React + Vite + Tailwind CSS v4 PWA** (`vite-plugin-pwa` `injectManifest` custom SW for offline scorecard & wicket push), Voice "Ask the match" (`SpeechRecognition` `en-IN` + TTS), and Admin Console (`/admin` tab for `admin` users).

## Walkthrough Key Answers

1. **How does a reconnecting fan get missed balls?**
   On `WS /ws?matchId=<id>&since=<seq>`, the server synchronously adds the socket to the match room in `replaying` mode (buffering any incoming live Pub/Sub events) *before* querying Redis/Postgres for `seq > since`. It sends missed balls in ascending `seq`, drains the buffer skipping any `seq <= lastSentSeq`, and transitions to `live`. If the `demo` cycle rolled over while offline (`since > lastSeq`), it emits `match_reset` first and replays the current cycle.
2. **How do you stop the AI from inventing stats?**
   Every stat (runs, wickets, overs, SR, economy, leaders, fall of wickets, last 12 balls) is computed deterministically from Postgres into a verified `MatchFactSheetDTO`. Gemini receives *only* that JSON with strict verbatim/refusal instructions, plus a post-response numeric check that rejects ungrounded numbers and falls back cleanly.
3. **What breaks first at 100,000 fans?**
   (a) Reconnect thundering herd hitting Postgres → mitigated by Redis sorted-set ball caching + jittered client reconnect backoff; (b) single-node WS memory/CPU/file descriptors → mitigated by horizontal Fastify+`ws` pods behind Nginx/LB using Redis Pub/Sub, `perMessageDeflate: false`, and single room-level `JSON.stringify`; (c) DB read contention on leaderboard → Redis caching invalidated per scored over.

## Required Contract

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | `{ "status": "ok" }` |
| `POST /api/auth/signup` | `{ email, password, name }` → `201 { token, user }` (always `role: "fan"`) |
| `POST /api/auth/login` | `{ email, password }` → `200 { token, user }` |
| `GET /api/matches` | Match list + live scorecards |
| `GET /api/matches/:id/balls?since=<seq>` | `{ balls: [...] }` strictly after `seq` |
| `WS /ws?matchId=<id>&since=<seq>` | Replay missed balls then live `{ type: "ball", seq, ... }` |
| `POST /api/matches/:id/predictions` | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Ranked fan leaderboard |
| `POST /api/matches/:id/chat` | `{ text }` — `429` over 5/10s, `422` on abuse |
| `POST /api/matches/:id/ask` | `{ question }` → `{ answer }` |
| `POST /api/matches/:id/simulate` | Admin only (`401`/`403` enforced on server) |

## Quick Start (Local Docker — 2 Instances + Nginx + Redis + Postgres)

```bash
cp .env.example .env
docker compose up --build -d
# API + WS load-balanced at http://localhost:4000 (api-1 on :4001, api-2 on :4002)

# Run frontend locally
pnpm install
pnpm dev:web
```

## Verification Tests

```bash
pnpm --filter @krikbuzz/api test:unit
pnpm --filter @krikbuzz/api test:contract
pnpm --filter @krikbuzz/api test:ws-load
```

## Deployment (Render + Neon + Upstash)

- Use `render.yaml` Blueprint:
  - Backend: **Render Free Web Service** (`Dockerfile` → `/api/health` cron ping every 5–10 min to prevent sleep).
  - Frontend: **Render Static Site** (`apps/web/dist`, 0 compute hours).
  - Database: **Neon** PostgreSQL (`DATABASE_URL`).
  - Cache / Pub/Sub: **Upstash** Redis (`REDIS_URL` with `rediss://`).
