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
    <a href="#visual-architecture-diagrams">Diagrams</a> &middot;
    <a href="#key-features">Features</a> &middot;
    <a href="#required-api-contract">API Contract</a> &middot;
    <a href="#quick-start">Quick Start</a> &middot;
    <a href="#and-more-to-come">Roadmap</a> &middot;
    <a href="./ARCHITECTURE.md">Architecture Deep Dive</a> &middot;
    <a href="./HACKATHON_CHECKLIST.md">Hackathon Checklist</a>
  </p>
</div>

---

## Overview

When a live cricket match is on, millions of fans open the same screen at the exact same second. **Krikbuzz Live** delivers every delivery in under a second over WebSockets (`p50 = 50 ms`, `p95 = 120 ms` across 50 concurrent clients), replays every missed ball in strict sequence order when a fan reconnects on a flaky mobile network, runs simultaneous live simulated fixtures (`demo` &amp; `hyd-mum-ranji`), and layers grounded AI commentary, voice-enabled Q&amp;A, over predictions, and tiered moderation without ever blocking the live score.

Designed with an **obsidian dark + Gemini blue (`#4285f4`)** visual system, **zero CSS gradients**, **zero emojis**, crisp Lucide icons, **shadcn/ui** components, **Recharts** analytics, and selective **WebGL2 Liquid Glass** surfaces.

---

## UI Showcase

### Live Match Centre (Desktop &amp; AI Summaries)

| Desktop Live View (`1440x900`) | Desktop with Right Rail AI Innings Summaries |
| :---: | :---: |
| ![Desktop Live Match Centre](docs/screenshots/desktop-live.png) | ![Desktop AI Summaries](docs/screenshots/desktop-ai-summary.png) |
| *Top `MatchStrip`, collapsible sidebar (`MATCH` &amp; `MORE`), expanded `ScoreHeader` with live batters (`R (B)`, `4s/6s`, `SR`) &amp; bowler economy, `Fan Room` with Liquid Glass header, and floating `DesktopGlassDock`.* | *Completed innings display stacked `INNINGS 1` &amp; `INNINGS 2 AI SUMMARY` cards cleanly in the Right Rail with zero clipping.* |

### Mobile-First PWA (`390x844`)

| Mobile Live Feed &amp; Liquid Glass Dock | Mobile AI Innings Summaries |
| :---: | :---: |
| ![Mobile Live View](docs/screenshots/mobile-live.png) | ![Mobile AI Summary](docs/screenshots/mobile-ai-summary.png) |
| *Secondary tabs sit at the top while primary views (`Live`, `Score`, `Predict`, `Chat`) live in the floating Liquid Glass capsule dock with zero duplication.* | *AI Innings Summary cards appear inline on smaller viewports (`< xl`) and move exclusively to the Right Rail on desktop.* |

### Match Analytics, Scorecard &amp; Squads

| Distinct Analytics Charts &amp; Scoring Breakdown Donut | Full Batting &amp; Bowling Scorecard |
| :---: | :---: |
| ![Analytics Charts](docs/screenshots/analytics-charts.png) | ![Scorecard Tab](docs/screenshots/scorecard-tab.png) |
| *High-contrast solid palette: Innings 1 (`#4285f4`), Innings 2 (`#f59e0b`), Required RR &amp; Wickets (`#ef4444`), plus a Donut chart for Scoring Breakdown (`All / Inn 1 / Inn 2`).* | *Full innings batting and bowling tables computed directly from persisted ball-by-ball records.* |

| India vs Sri Lanka T20I Full Squads | Live Cricket News (BBC Sport RSS) |
| :---: | :---: |
| ![Squads Tab](docs/screenshots/squads-tab.png) | ![Cricket News Tab](docs/screenshots/news-tab.png) |
| *Side-by-side full squads and support staff for the 3-match India vs Sri Lanka T20I series.* | *24 cached live cricket articles from BBC Sport RSS with HD (`800px`) thumbnails.* |

### Grounded AI, Fan Chat &amp; Liquid Glass Polish

| Grounded "Ask the Match" (with Voice Input) | Bespoke Grouped Fan Chat with Liquid Glass |
| :---: | :---: |
| ![Ask AI Tab](docs/screenshots/ask-ai-tab.png) | ![Fan Chat Room](docs/screenshots/fan-chat.png) |
| *Answers match questions strictly from a verified database fact sheet (`VERIFIED STATS`), with Web Speech voice microphone support.* | *Apple-Messages-inspired grouped messages, real avatars, floating Liquid Glass header, `@mention` replies, icon-only Quick Cheer chips, SVG cooldown ring, and `J-Ai · G-Ai` protection badge.* |

| Nested Liquid Glass Profile &amp; Settings | Collapsed Viewer Sidebar (`64px` Icon Rail) |
| :---: | :---: |
| ![Profile Liquid Glass Modal](docs/screenshots/profile-liquid-glass.png) | ![Collapsed Viewer Sidebar](docs/screenshots/viewer-sidebar-collapsed.png) |
| *Nested React Bits `<GlassSurface cutout />` WebGL2 Liquid Glass dialog with Neon S3 avatar upload, notification settings, and red liquid-glass Sign Out.* | *Smoothly collapsible desktop rail persisted in `localStorage`, giving maximum room to live scores and charts.* |

### Dedicated Full-Screen Admin Console

| Admin Overview &amp; Matches Directory | Collapsed Admin Console Rail (`64px`) |
| :---: | :---: |
| ![Admin Overview](docs/screenshots/admin-overview.png) | ![Admin Collapsed Sidebar](docs/screenshots/admin-collapsed.png) |
| *Separate full-screen ops shell with synced live status pill, KPI cards, and shadcn `Table` directory (zero fan clutter).* | *Persistent compact icon-only sidebar leaving full width for tables, logs, and controls.* |

| Match Simulation Deck &amp; Explicit Cooldown | Users, Administrators &amp; Bans |
| :---: | :---: |
| ![Admin Match Deck](docs/screenshots/admin-match-deck.png) | ![Admin Users Tab](docs/screenshots/admin-users.png) |
| *Per-ball simulator (`0-6 / W / WD / NB`), pause/reset, room creator, match picker, and draft slow-mode slider requiring explicit **Apply Cooldown**.* | *Autocomplete admin promotion/demotion, active admins table (`1 admin` singular grammar), and banned users list synced with appeals.* |

| AI Moderation Logs &amp; Appeals Queue | System Telemetry &amp; Source Distribution |
| :---: | :---: |
| ![Admin Moderation](docs/screenshots/admin-moderation.png) | ![Admin System Telemetry](docs/screenshots/admin-system.png) |
| *Expandable Appeals Queue synced atomically with unbans, plus moderation logs displaying source (`J-Ai` / `G-Ai` / `Local Filter` / `Admin`), confidence score meter bar, `%`, and full reason.* | *Ranked horizontal viewer meters across all match rooms alongside a Donut chart for cumulative moderation source distribution, Chat Safety Outcomes bar, and live time-series trend panels.* |

### Live Production Observability (Grafana Cloud &amp; Prometheus)

Grafana Cloud scrapes `/metrics` from the live Render backend every 60 seconds using Bearer `METRICS_TOKEN`. View the live public dashboard: [Krikbuzz Live — Match, Moderation &amp; Platform Overview](https://cosmicgnocchi1055.grafana.net/public-dashboards/45218f0822b4432bbec61392aa38b47f).

| Live Viewers &amp; Match Pulse | Chat &amp; Tiered Moderation |
| :---: | :---: |
| ![Grafana Live Viewers and Match Pulse](docs/screenshots/grafana-live-pulse.png) | ![Grafana Chat and Moderation](docs/screenshots/grafana-moderation.png) |
| *Real-time viewer gauge, concurrent room counts, and cumulative balls bowled across active fixtures (`demo` &amp; `hyd-mum-ranji`).* | *Chat throughput by status, moderation decisions by tier (`J-Ai` / `G-Ai` / `Local Filter`), latency percentiles, and fallback rate.* |

| API &amp; WebSocket Health | System &amp; Node.js Runtime |
| :---: | :---: |
| ![Grafana API and WebSocket Health](docs/screenshots/grafana-api-ws.png) | ![Grafana System Runtime](docs/screenshots/grafana-runtime.png) |
| *HTTP request rate by status (`~0.25 req/s`, `p95 = 4.75 ms`), WS broadcast rate by message type, and connection outcomes.* | *Process resident memory (`97.4 MiB`), heap used (`37.8 MiB`), event-loop lag (`p99 = 10.7 ms`), and CPU usage (`~0.56%`).* |

---

## Visual Architecture Diagrams

### 1. High-Level Distributed System Topology

```mermaid
flowchart TB
  subgraph Clients["Clients (Mobile-First PWA)"]
    WEB["React 19 + Vite SPA\nLiquid Glass + Recharts"]
    SW["Workbox Service Worker\nOffline Cache + Web Push"]
  end

  subgraph Edge["Edge / Load Balancer"]
    NGX["Nginx Reverse Proxy\nHTTP + WS Upgrade (:4000)"]
  end

  subgraph Cluster["Stateless API & WebSocket Cluster"]
    API1["api-1 · Fastify 5\nREST · WS Hub · Simulator"]
    API2["api-2 · Fastify 5\nREST · WS Hub · Simulator"]
  end

  subgraph Storage["Data, Pub/Sub & Media"]
    PG[("PostgreSQL 16\nNeon Serverless")]
    RD[("Redis 7\nPub/Sub · Locks · TTL")]
    S3[("S3 Object Storage\nBucket: krickbuzz")]
  end

  subgraph AI["AI & Live Feeds"]
    JEV["J-Ai (Typesafe)\nPrimary Moderation"]
    GEM["G-Ai (Gemini)\nCommentary · Ask · Fallback"]
    RSS["BBC Sport Cricket RSS\nCached News Feed"]
  end

  subgraph Obs["Observability (Private)"]
    PROM["Prometheus\nScrapes /metrics"]
    GRAF["Grafana (:3001)\nAuth Required"]
  end

  WEB --> NGX
  SW -. "Offline Scorecard" .-> WEB
  NGX --> API1
  NGX --> API2
  API1 <--> PG
  API2 <--> PG
  API1 <--> RD
  API2 <--> RD
  API1 --> S3
  API2 --> S3
  API1 --> JEV
  API1 --> GEM
  API2 --> JEV
  API2 --> GEM
  API1 --> RSS
  PROM --> API1
  PROM --> API2
  GRAF --> PROM
```

### 2. Real-Time WebSocket Fan-Out &amp; Gapless Reconnect Replay

```mermaid
sequenceDiagram
  autonumber
  participant Sim as Ball Simulator (Leader)
  participant PG as PostgreSQL
  participant RD as Redis Pub/Sub
  participant Hub as WS Hub (api-1 / api-2)
  participant Fan as Reconnecting Fan
  participant AI as Gemini Commentary Worker

  Sim->>PG: BEGIN TX · Insert ball (seq = N) & update scorecard
  PG-->>Sim: COMMIT (durable)
  Sim->>RD: PUBLISH match:{id} { type: "ball", seq: N }
  Sim--)AI: Queue async commentary (non-blocking)
  RD->>Hub: Fan-out across all API replicas
  Hub->>Fan: Broadcast live delivery (seq = N)

  Note over Fan: Signal drops at seq=42, reconnects at seq=47
  Fan->>Hub: WS /ws?matchId=demo&since=42
  Hub->>PG: SELECT * FROM balls WHERE seq > 42 ORDER BY seq ASC
  PG-->>Hub: Balls [43, 44, 45, 46, 47]
  Hub-->>Fan: Replay [43..47] strictly in order
  Hub-->>Fan: Flush buffered live balls with seq > 47 (deduped)
  Hub-->>Fan: Resume live stream (48, 49, ...)

  AI->>PG: UPDATE balls SET commentary = $1 WHERE seq = N
  AI->>RD: PUBLISH match:{id} { type: "commentary", seq: N }
  Hub->>Fan: Patch commentary line onto existing ball card
```

### 3. Tiered AI Moderation, Strike Ladder &amp; Appeals Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Preflight: Fan submits message
  Preflight --> Blocked403: Banned in Postgres or Muted in Redis
  Preflight --> RateLimited429: Slow-mode cooldown or >5 msgs / 10s
  Preflight --> Tier1Local: Passes limits

  Tier1Local --> StrikeLadder: Hit (EN JSON or Hinglish obfuscated regex)
  Tier1Local --> Tier2JAi: Clean

  Tier2JAi --> StrikeLadder: J-Ai flagged (>= 0.65)
  Tier2JAi --> Tier3GAi: Timeout / HTTP error
  Tier2JAi --> Broadcast201: Clean

  Tier3GAi --> StrikeLadder: G-Ai fallback flagged
  Tier3GAi --> Broadcast201: Clean

  state StrikeLadder {
    [*] --> StrikeCount
    StrikeCount --> Warn422: Strikes 1-2
    StrikeCount --> TempMute403: Strikes 3-4 (Redis EX 300s)
    StrikeCount --> AutoBan403: Strike 5+ (Postgres persisted)
  }

  TempMute403 --> AppealOpen: Fan clicks Raise Issue
  AutoBan403 --> AppealOpen: Fan clicks Raise Issue
  AppealOpen --> Unblocked: Admin Unbans or Approves Appeal
  Unblocked --> [*]: Clears all open appeals + Redis keys
  Broadcast201 --> [*]: Saved & pushed via WebSocket
```

### 4. Grounded "Ask the Match" &amp; Viewer-Aware AI Commentary

```mermaid
flowchart LR
  subgraph Ask["Ask the Match (Zero Hallucination)"]
    Q["Fan Question\n(Text or Voice)"] --> FS["Compute MatchFactSheet\nfrom Postgres rows"]
    FS --> GP["Strict Grounded Prompt\n(Facts only · Refuse unknown)"]
    GP --> GEM1["Gemini Reasoning Model"]
    GEM1 --> ANS["{ answer: '...' }"]
  end

  subgraph Comm["Async Ball Commentary (Token Saver)"]
    BALL["Committed Ball (seq = N)"] --> VC{"Redis viewerCount > 0?"}
    VC -- Yes --> GEM2["Gemini Fast Model\n(1-line from ball JSON)"]
    VC -- No --> TPL["Deterministic Template\n(0 AI tokens spent)"]
    GEM2 --> PATCH["WS Commentary Patch"]
    TPL --> PATCH
  end
```

### 5. Over Predictions Locking &amp; Atomic Scoring Flow

```mermaid
flowchart LR
  P["POST /api/matches/:id/predictions\n(innings, over, bucket)"] --> LCK{"Has over started?"}
  LCK -- Yes --> REJ["HTTP 409 · Prediction Locked"]
  LCK -- No --> UNQ{"UNIQUE constraint\n(match, cycle, user, inn, over)"}
  UNQ -- Duplicate --> DUP["HTTP 409 · Already Predicted"]
  UNQ -- Valid --> SAV["Insert Pending Prediction"]
  SAV --> FIN["Final Legal Ball of Over"]
  FIN --> SCR{"Compare Actual Runs vs Bucket"}
  SCR -- Exact --> P10["+10 Points"]
  SCR -- Adjacent --> P3["+3 Points"]
  SCR -- Miss --> P0["0 Points"]
  P10 --> LB["Update & Broadcast Live Leaderboard"]
  P3 --> LB
  P0 --> LB
```

### 6. Core PostgreSQL Entity-Relationship Model

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : submits
  USERS ||--o{ CHAT_MESSAGES : sends
  USERS ||--o{ MODERATION_LOGS : flagged_in
  USERS ||--o{ CHAT_APPEALS : files
  USERS ||--o{ PUSH_SUBSCRIPTIONS : registers
  MATCHES ||--o{ BALLS : records
  MATCHES ||--o{ PREDICTIONS : hosts
  MATCHES ||--o{ CHAT_MESSAGES : contains
  MATCHES ||--o{ CHAT_APPEALS : scopes

  USERS {
    uuid id PK
    text email UK
    text name
    text role
    text avatar_url
    boolean is_chat_banned
  }
  MATCHES {
    text id PK
    text title
    int cycle
    int last_seq
    text status
    boolean is_paused
    jsonb state_json
  }
  BALLS {
    text match_id FK
    int cycle
    int seq
    int innings
    int over_num
    int total_runs
    boolean is_wicket
    text commentary
  }
  PREDICTIONS {
    uuid id PK
    uuid user_id FK
    text match_id FK
    int innings
    int over_num
    text bucket
    int points_awarded
  }
  CHAT_MESSAGES {
    uuid id PK
    uuid user_id FK
    text match_id FK
    text message_text
    boolean is_deleted
  }
  CHAT_APPEALS {
    uuid id PK
    uuid user_id FK
    text match_id FK
    text reason
    text status
    int strike_count
  }
  MODERATION_LOGS {
    uuid id PK
    uuid user_id FK
    text source
    float confidence
    text reason
    text action
  }
  PUSH_SUBSCRIPTIONS {
    uuid id PK
    uuid user_id FK
    text endpoint UK
  }
```

For deeper design rationale, tradeoffs, and the **100,000-fan scaling plan**, see **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

---

## Key Features

- **Always-Live Multi-Match Simulator:** Drives `demo` and `hyd-mum-ranji` simultaneously using a distributed Redis leader lock so 2+ API replicas never emit duplicate balls.
- **Full Series Fixtures:** Includes the 3-match India vs Sri Lanka T20I series with full squads and automatic UTC schedule start, plus BBL &amp; Women's ODI completed fixtures.
- **Gapless Reconnect Replay:** Clients reconnect with `?since=<seq>` to catch up strictly in order before live broadcasts resume.
- **Live Viewer Counts &amp; Quick Stats:** Real-time per-match WebSocket audience counters plus ball-accurate striker/non-striker `R (B)`, `4s/6s`, `SR` and bowler `W-R (O)`, `ECON`.
- **Viewer-Aware AI Commentary:** Asynchronous Gemini commentary that switches to deterministic templates when `viewerCount === 0` to eliminate wasted token spend.
- **Grounded "Ask the Match" + Voice:** Answers questions exclusively from a Postgres `MatchFactSheet`, refuses out-of-scope queries, and supports Web Speech microphone input.
- **Predictions &amp; Live Leaderboard:** Server-locked over predictions (`0-5`, `6-10`, `11+`), DB-enforced uniqueness, `10` exact / `3` adjacent scoring, real-time WS leaderboard updates.
- **Tiered Moderation &amp; Appeals:** Local EN + Hinglish obfuscated prefilter &rarr; `J-Ai` &rarr; `G-Ai` fallback, configurable slow-mode cooldown (`0–120s`), `5/10s` rate limit, progressive strike ladder, and atomic unban/appeal synchronization.
- **Dedicated Admin Console:** Full-screen collapsible ops shell with shadcn `<Table>`s, Match Deck, explicit `Apply Cooldown`, AI confidence meter bars, and System telemetry Donut charts.
- **Auth, Avatars, News &amp; Offline PWA:** `scrypt` + Bearer JWT, Google &amp; GitHub OAuth 2.0 PKCE, Neon S3 avatar uploads, BBC Sport Cricket RSS news, standalone manifest with K-monogram PNG icons, offline scorecard caching, and granular Web Push alerts.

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
- **Docker Desktop** (for the 2-instance Redis Pub/Sub cluster + Postgres + Prometheus + Grafana)

### 2. Configure Environment
```powershell
Copy-Item .env.example .env
```
Fill in at minimum `JWT_SECRET`, `ADMIN_PASSWORD`, `GRAFANA_ADMIN_PASSWORD`, and optional API keys (`GEMINI_API_KEY`, `JEV_API_KEY`, OAuth, VAPID, S3). `.env` is git-ignored.

### 3. Start Backend Cluster (Docker Compose)
```powershell
docker compose up -d --build
```
- **Load-balanced API &amp; WS:** `http://localhost:4000` (`api-1` on `:4001`, `api-2` on `:4002`)
- **PostgreSQL 16:** `localhost:5432`
- **Redis 7:** `localhost:6379`
- **Grafana (auth required):** `http://localhost:3001` (Prometheus is internal-only on `:9090`)

### 4. Start Frontend Dev Server
```powershell
pnpm install
pnpm dev:web
```
Open **[http://localhost:5173](http://localhost:5173)**.

### 5. Build &amp; Run Tests
```powershell
pnpm --filter @krikbuzz/shared build
pnpm --filter @krikbuzz/api build
pnpm --filter @krikbuzz/web build

# Unit tests (63/63 passed)
pnpm --filter @krikbuzz/api test:unit

# Contract & enhanced R1-R4 integration tests (10/10 passed against :4000)
pnpm --filter @krikbuzz/api test:contract

# 50-client WS fan-out & reconnect replay (p50=50ms p95=120ms max=138ms | 0 gaps / 0 dupes)
pnpm --filter @krikbuzz/api test:ws-load
```

---

## And More to Come

Planned next milestones as **Krikbuzz Live** evolves beyond the hackathon release:

| Planned Area | Upcoming Capability | Status |
| :--- | :--- | :--- |
| **Live External Cricket Feeds** | Plug-in adapter for real-time international/IPL match APIs alongside the deterministic simulator | Planned |
| **Observability Cloud** | Remote-write Prometheus metrics &amp; structured logs to Grafana Cloud / Mimir for zero-cost Render deploys | Planned |
| **Edge WebSocket Scaling** | Redis Streams replay cache + multi-region WS edge nodes targeting `100,000+` concurrent fans | Planned |
| **Regional Voice Ask AI** | Hindi, Hinglish, and Tamil voice recognition + spoken commentary snippets | Planned |
| **Interactive Ball Visuals** | Pitch map / wagon wheel visualizers computed from shot-zone metadata | Planned |
| **Private Fan Mini-Leagues** | Invite-code prediction rooms, season streaks, and head-to-head fan rankings | Planned |
| **Moment Clip &amp; Share Cards** | One-tap shareable scorecard &amp; wicket milestone cards optimized for mobile messaging | Planned |
| **Automated CI / E2E Pipeline** | GitHub Actions running unit, contract, WS load, Playwright mobile/desktop visual regression, and Lighthouse PWA checks on every PR | Planned |

---

## Walkthrough Q&amp;A Quick Guide

1. **How does a reconnecting fan get missed balls?**
   The client tracks its highest seen `seq` and connects to `/ws?matchId=<id>&since=<seq>`. The hub fetches `seq > lastSeq ORDER BY seq ASC` from Postgres, buffers concurrent live frames on that socket, sends historical rows first, flushes strictly newer buffered frames, and then resumes live streaming.
2. **How do you stop the AI from inventing stats?**
   Every `POST /api/matches/:id/ask` builds a deterministic `MatchFactSheet` from stored Postgres deliveries. Gemini reads only that JSON with strict grounding rules and explicit refusal instructions for out-of-scope queries.
3. **What breaks first at 100,000 fans?**
   Single-node WebSocket RAM/FDs and reconnect replay query spikes against Postgres. Mitigations include single-serialization broadcasts, Redis Streams replay caching, PgBouncer pooling, short-TTL read caches, and horizontal edge fan-out (detailed in [ARCHITECTURE.md](./ARCHITECTURE.md#7-what-breaks-first-at-100000-fans)).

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
├── docs/screenshots/        # 18 verified UI screenshots linked in README
├── docker-compose.yml       # Postgres, Redis, api-1, api-2, Nginx, Prometheus, Grafana
├── ARCHITECTURE.md          # Detailed diagrams, tradeoffs & 100k-fan scaling plan
└── HACKATHON_CHECKLIST.md   # Requirement-by-requirement fulfillment & verification matrix
```

---

## License

Built for the **India AI Open — Full Stack Developer** challenge.
