<div align="center">
  <img src="apps/web/public/logo.png" alt="Krikbuzz Live Logo" width="96" height="96" />

  <h1>Krikbuzz Live</h1>

  <p><strong>Real-time cricket match centre with AI commentary, grounded Q&amp;A, predictions, tiered moderation, and Liquid Glass UX.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-19-4285F4?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Fastify-5-11141A?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <img src="https://img.shields.io/badge/Redis-7%20Pub%2FSub-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis 7" />
    <img src="https://img.shields.io/badge/Gemini-AI%20Grounded-F59E0B?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini AI" />
    <img src="https://img.shields.io/badge/PWA-Offline%20%2B%20Push-1A73E8?style=flat-square&logo=pwa&logoColor=white" alt="PWA Ready" />
  </p>

  <p>
    <a href="#ui-showcase">Screenshots</a> &middot;
    <a href="#key-features">Features</a> &middot;
    <a href="#required-api-contract">API Contract</a> &middot;
    <a href="#system-architecture">Architecture</a> &middot;
    <a href="#quick-start">Quick Start</a> &middot;
    <a href="./ARCHITECTURE.md">Architecture Deep Dive</a> &middot;
    <a href="./HACKATHON_CHECKLIST.md">Hackathon Checklist</a>
  </p>
</div>

---

## Overview

When a live cricket match is on, millions of fans open the same screen at the exact same second. **Krikbuzz Live** delivers every delivery in under a second over WebSockets, replays every missed ball in order when a fan reconnects on flaky mobile networks, runs an always-live simulated demo match (`demo`), and layers grounded AI commentary, Q&A, predictions, and tiered chat safety without ever blocking the live score.

Designed with an **obsidian dark + Gemini blue (`#4285f4`)** visual system, **zero CSS gradients**, **zero emojis**, crisp Lucide icons, **shadcn/ui** components, **Recharts** analytics, and selective **WebGL2 Liquid Glass** surfaces.

---

## UI Showcase

### Live Match Centre (Desktop &amp; AI Summaries)

| Desktop Live View (`1440x900`) | Desktop with Right Rail AI Innings Summaries |
| :---: | :---: |
| ![Desktop Live Match Centre](docs/screenshots/desktop-live.png) | ![Desktop AI Summaries](docs/screenshots/desktop-ai-summary.png) |
| *Top `MatchStrip`, collapsible sidebar with `MATCH` &amp; `MORE` navigation, expanded `ScoreHeader` with live batters (`R (B)`, `4s/6s`, `SR`) &amp; bowler economy, `Fan Room` with Liquid Glass header, and floating `DesktopGlassDock`.* | *Completed innings automatically display stacked `INNINGS 1` &amp; `INNINGS 2 AI SUMMARY` cards cleanly in the Right Rail with zero clipping.* |

### Mobile-First PWA (`390x844`)

| Mobile Live Feed &amp; Liquid Glass Dock | Mobile AI Innings Summaries |
| :---: | :---: |
| ![Mobile Live View](docs/screenshots/mobile-live.png) | ![Mobile AI Summary](docs/screenshots/mobile-ai-summary.png) |
| *Secondary tabs live at the top while primary views (`Live`, `Score`, `Predict`, `Chat`) sit in the floating Liquid Glass capsule dock with zero duplication.* | *AI Innings Summary cards appear inline on smaller viewports (`< xl`) and move exclusively to the Right Rail on desktop.* |

### Match Analytics &amp; Redesigned Fan Chat

| Distinct Analytics Charts &amp; Scoring Breakdown Donut | Bespoke Grouped Fan Chat with Liquid Glass |
| :---: | :---: |
| ![Analytics Charts](docs/screenshots/analytics-charts.png) | ![Fan Chat Room](docs/screenshots/fan-chat.png) |
| *High-contrast solid palette: Innings 1 (`#4285f4`), Innings 2 (`#f59e0b`), Required RR &amp; Wickets (`#ef4444`), plus a Donut chart for Scoring Breakdown with `All / Inn 1 / Inn 2` toggle.* | *Apple-Messages-inspired grouped messages, real user avatars, floating Liquid Glass header, `@mention` replies, icon-only Quick Cheer chips, slow-mode SVG cooldown ring, and `J-Ai · G-Ai` protection badge.* |

### Dedicated Full-Screen Admin Console

| Admin Overview &amp; Matches Directory | Match Simulation Deck &amp; Explicit Cooldown |
| :---: | :---: |
| ![Admin Overview](docs/screenshots/admin-overview.png) | ![Admin Match Deck](docs/screenshots/admin-match-deck.png) |
| *Separate full-screen ops shell with collapsible left sidebar (`240px` &harr; `64px`), synced live status pill, KPI cards, and shadcn `Table` directory (zero fan clutter).* | *Per-ball simulator (`0-6 / W / WD / NB`), pause/reset, custom room creator, header match picker, and draft slow-mode slider requiring explicit **Apply Cooldown**.* |

| AI Moderation Logs &amp; Appeals Queue | System Telemetry &amp; Source Distribution |
| :---: | :---: |
| ![Admin Moderation](docs/screenshots/admin-moderation.png) | ![Admin System Telemetry](docs/screenshots/admin-system.png) |
| *Expandable Appeals Queue synced atomically with user unbans, plus AI moderation logs displaying model source (`J-Ai` / `G-Ai` / `Local Filter` / `Admin`), confidence score meter bar, percentage, and full reason.* | *Ranked horizontal viewer meters across all 8 match rooms alongside a Donut chart for cumulative moderation source distribution.* |

---

## Key Features

### Real-Time Match Engine
- **Always-Live Multi-Match Simulator:** Drives `demo` (10-over looping Legends showcase) and `hyd-mum-ranji` simultaneously using a distributed Redis leader lock so multi-instance clusters never emit duplicate deliveries.
- **Full Series Fixtures:** Includes the 3-match India vs Sri Lanka T20I series with full squads and automatic UTC schedule start, plus BBL &amp; Women's ODI completed fixtures.
- **Monotonic Sequenced Feed &amp; Replay:** Every ball is committed with an increasing integer `seq`. Reconnecting clients pass `?since=<seq>` to receive every missed ball strictly in order before transitioning seamlessly to buffered live deliveries.
- **Live Viewer Counts:** Real-time per-match connected viewer counts tracked across instances.
- **Accurate Live Quick Stats:** `ScoreHeader` computes striker/non-striker `R (B)`, `4s/6s`, `SR` and active bowler `W-R (O)`, `ECON` directly from the delivery log (handling wides, no-balls, byes, leg-byes, and run-outs accurately).

### AI Features &amp; Guardrails
- **Viewer-Aware AI Commentary:** Asynchronous Gemini commentary generated strictly from ball data (never blocking the live score). Automatically drops to predefined commentary templates when `viewerCount === 0` to conserve API tokens.
- **Grounded "Ask the Match":** Answers natural-language match questions (top scorer, economy rates, partnerships, chase math) exclusively from a freshly computed database fact sheet. Refuses out-of-scope questions and never invents statistics.
- **AI Innings Summaries (G2):** Generates 3 structured highlights when each innings finishes, rendered in the Right Rail on desktop and inline on smaller screens.

### Fan Chat, Tiered Moderation &amp; Appeals
- **3-Tier Pre-Broadcast Moderation:** Local English + obfuscated Hinglish filter &rarr; **J-Ai** (Typesafe System One) &rarr; **G-Ai** (Gemini fallback). Abusive messages return `HTTP 422` and **never enter the chatroom**.
- **Configurable Slow Mode &amp; Rate Limiting:** `5 msgs / 10s` Redis rate limit (`HTTP 429`) plus per-match admin-configurable slow-mode cooldown (`15s` default on showcase rooms, `0–120s` live via WS `chat_config`).
- **Progressive Strike Ladder &amp; Appeals:**
  - Strikes **1–2:** Warning (`HTTP 422`)
  - Strikes **3–4:** Auto 5-minute temporary mute (`HTTP 403 CHAT_MUTED`, Redis TTL)
  - Strike **5+:** Auto chat ban (`HTTP 403 CHAT_BANNED`, persisted in Postgres)
  - Muted/banned fans remain read-only and can click **Raise Issue** (`POST /api/matches/:id/chat/appeals`). Unbanning or approving an appeal atomically resolves all open appeals and clears Redis restrictions.

### Auth, Avatars, News &amp; PWA
- **Auth &amp; RBAC:** Email/password (`scrypt` + Bearer JWT via `jose`) plus optional Google &amp; GitHub OAuth 2.0 PKCE (`arctic`). Server-enforced `fan` and `admin` roles; signup always forces `fan`.
- **Profile Avatars (Neon S3):** OAuth avatar pass-through plus custom avatar uploads stored in an S3-compatible bucket (`krickbuzz`) with presigned GET URLs.
- **Live Cricket News:** Cached BBC Sport Cricket RSS endpoint (`GET /api/news`) with HD article thumbnails.
- **Offline PWA &amp; Web Push:** Standalone manifest with custom K-monogram batsman PNG icons (`192`, `512`, `maskable`, `apple-touch-icon`), Workbox `NetworkFirst` offline scorecard caching, and granular push/open-tab alerts (`newMatches`, `wickets`, `boundaries`, `milestones`).

---

## System Architecture

```mermaid
flowchart LR
  WEB["React 19 PWA\n(Vite + Liquid Glass)"] --> NGX["Nginx Proxy\n(:4000)"]
  NGX --> API1["api-1\nFastify 5 + WS"]
  NGX --> API2["api-2\nFastify 5 + WS"]
  API1 <--> PG[("PostgreSQL 16\n(Neon)")]
  API2 <--> PG
  API1 <--> RD[("Redis 7\nPub/Sub · Locks · TTL")]
  API2 <--> RD
  API1 --> S3[("S3 Storage\nAvatars")]
  API1 --> JEV["J-Ai\n(Moderation)"]
  API1 --> GEM["G-Ai\n(Gemini)"]
  PROM["Prometheus"] --> API1
  PROM --> API2
  GRAF["Grafana\n(:3001)"] --> PROM
```

Read **[ARCHITECTURE.md](./ARCHITECTURE.md)** for full sequence diagrams (WS fan-out + reconnect replay, tiered moderation waterfall, grounded Q&amp;A), design tradeoffs, and the **100,000-fan scaling analysis**.

---

## Required API Contract

| Method | Endpoint | Auth | Response / Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` &rarr; `201 { token, user }` (forces `role: "fan"`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` &rarr; `200 { token, user }` |
| `GET` | `/api/matches` | Public | Lists all live, upcoming, and completed matches |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | `{ "balls": [...] }` every ball strictly after `seq` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public (optional token) | Replays missed balls in order, then streams `{ "type": "ball", "seq": N, ... }` |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); locked at over start, 1 per fan/over |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked prediction scores (`10` exact, `3` adjacent) |
| `POST` | `/api/matches/:id/chat` | Bearer | `{ text }` &rarr; `201` allowed, `422` AI/local block, `429` rate/slow mode, `403` muted/banned |
| `POST` | `/api/matches/:id/ask` | Public | `{ question }` &rarr; `{ "answer": "..." }` grounded strictly in DB fact sheet |
| `POST` | `/api/matches/:id/simulate` | Admin | `{ action, outcome? }` — `401`/`403` for non-admins |

---

## Quick Start

### 1. Prerequisites
- **Node.js 22+** and **pnpm 10+**
- **Docker Desktop** (for full 2-instance Redis Pub/Sub cluster + Postgres + Prometheus + Grafana)

### 2. Configure Environment
```powershell
Copy-Item .env.example .env
```
Fill in at minimum `JWT_SECRET`, `ADMIN_PASSWORD`, `GRAFANA_ADMIN_PASSWORD`, and optional API keys (`GEMINI_API_KEY`, `JEV_API_KEY`, OAuth, VAPID, S3). `.env` is git-ignored.

### 3. Run Backend Stack (Docker Compose — 2 API Replicas + Nginx + Redis + Postgres)
```powershell
docker compose up -d --build
```
Services started:
- **Load-balanced API &amp; WS:** `http://localhost:4000` (`api-1` on `:4001`, `api-2` on `:4002`)
- **PostgreSQL 16:** `localhost:5432`
- **Redis 7:** `localhost:6379`
- **Grafana (auth required):** `http://localhost:3001` (Prometheus is internal-only on `:9090`)

### 4. Run Frontend Dev Server
```powershell
pnpm install
pnpm dev:web
```
Open **[http://localhost:5173](http://localhost:5173)**.

### 5. Build &amp; Run Tests
```powershell
# Typecheck and build all workspaces
pnpm --filter @krikbuzz/shared build
pnpm --filter @krikbuzz/api build
pnpm --filter @krikbuzz/web build

# Unit tests (63 tests: cricket engine, replay buffer, viewers, tiered moderation)
pnpm --filter @krikbuzz/api test:unit

# Live contract & enhanced R1-R4 integration tests (requires running API on :4000)
pnpm --filter @krikbuzz/api test:contract

# 50-client WebSocket fan-out latency & reconnect replay load test
# Latest verified: p50=50ms p95=120ms max=138ms | 0 gaps / 0 dupes
pnpm --filter @krikbuzz/api test:ws-load
```

---

## Repository Structure

```text
Krikkbuzz_Live/
├── apps/
│   ├── api/                 # Fastify 5 API, WS hub, simulator, AI pipelines, migrations, tests
│   └── web/                 # React 19 + Vite + Tailwind v4 + shadcn/ui + PWA + Liquid Glass
├── packages/
│   └── shared/              # Shared TypeScript DTOs, Zod schemas & ball formatting helpers
├── observability/           # Prometheus scrape config & provisioned Grafana dashboard
├── docs/screenshots/        # UI screenshots referenced in documentation
├── docker-compose.yml       # Postgres, Redis, api-1, api-2, Nginx, Prometheus, Grafana
├── ARCHITECTURE.md          # Detailed diagrams, tradeoffs & 100k-fan scaling plan
└── HACKATHON_CHECKLIST.md   # Requirement-by-requirement fulfillment & verification matrix
```

---

## Walkthrough Q&amp;A Quick Guide

1. **How does a reconnecting fan get missed balls?**
   The client tracks its highest seen `seq` and connects to `/ws?matchId=<id>&since=<seq>`. The hub queries Postgres for `seq > lastSeq ORDER BY seq ASC`, buffers any concurrent live broadcasts on that socket, sends the historical replay first, flushes strictly newer buffered messages, and then streams live.
2. **How do you stop the AI from inventing stats?**
   Every `POST /api/matches/:id/ask` request builds a deterministic `MatchFactSheet` directly from stored Postgres deliveries. Gemini receives only that verified JSON summary with strict grounding rules and explicit refusal instructions for out-of-scope questions.
3. **What breaks first at 100,000 fans?**
   Single-node WebSocket RAM/FDs and reconnect replay query spikes against Postgres. Mitigations include single-serialization broadcasts, Redis Streams replay caching, PgBouncer pooling, short-TTL read caching, and horizontal edge fan-out (detailed in [ARCHITECTURE.md](./ARCHITECTURE.md#7-what-breaks-first-at-100000-fans)).

---

## License

Built for the **India AI Open — Full Stack Developer** challenge.
