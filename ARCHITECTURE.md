# Krikbuzz Live — System Architecture & Tradeoffs

<p align="center">
  <img src="https://img.shields.io/badge/Architecture-Distributed%20WebSocket%20Hub-4285F4?style=flat-square&logo=diagram&logoColor=white" alt="Distributed WebSocket Hub" />
  <img src="https://img.shields.io/badge/Backend-Fastify%205%20%2B%20TypeScript-11141A?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5" />
  <img src="https://img.shields.io/badge/Data-PostgreSQL%2016%20%2B%20Redis%207-1A73E8?style=flat-square&logo=postgresql&logoColor=white" alt="Postgres and Redis" />
  <img src="https://img.shields.io/badge/AI-J--Ai%20(Jev)%20%2B%20Gemini-F59E0B?style=flat-square&logo=googlegemini&logoColor=white" alt="AI Pipeline" />
</p>

This document describes the end-to-end architecture, real-time delivery guarantees, AI safety & grounding pipelines, key engineering tradeoffs, and the horizontal scaling roadmap to **100,000 concurrent fans**.

---

## 1. High-Level System Topology

```mermaid
flowchart TB
  subgraph Clients["Clients (Mobile-First PWA)"]
    WEB["React 19 + Vite SPA\n(Liquid Glass UI + Recharts)"]
    SW["Service Worker\n(Workbox Precache + Web Push)"]
  end

  subgraph Edge["Load Balancer / Edge"]
    NGX["Nginx Reverse Proxy\n(HTTP + WS Upgrade · Port 4000)"]
  end

  subgraph Cluster["Stateless API & WebSocket Cluster"]
    API1["api-1 · Fastify 5\nREST · WS Hub · Simulator"]
    API2["api-2 · Fastify 5\nREST · WS Hub · Simulator"]
  end

  subgraph Data["Persistent Storage & Messaging"]
    PG[("PostgreSQL 16\n(Neon Serverless)")]
    RD[("Redis 7\n(Pub/Sub · Locks · Rate Limits · Strikes)")]
    S3[("S3 Object Storage\n(Neon Bucket: krickbuzz)")]
  end

  subgraph AI["External AI & Content Services"]
    JEV["J-Ai (Typesafe System One)\nPrimary Moderation Classifier"]
    GEM["G-Ai (Google Gemini)\nCommentary · Summaries · Ask · Fallback Mod"]
    RSS["BBC Sport Cricket RSS\nCached News Feed"]
  end

  subgraph Obs["Observability Stack (Private)"]
    PROM["Prometheus\nScrapes /metrics"]
    GRAF["Grafana Dashboard\nAuth Required"]
  end

  WEB --> NGX
  SW -. "Offline Scorecard Fallback" .-> WEB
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

**Design highlights:**
- **Shared-nothing API instances (`api-1`, `api-2`):** Any client can connect to either replica via HTTP or WebSocket. State lives exclusively in PostgreSQL, Redis, and S3.
- **Distributed Leader Lock for Simulator (`apps/api/src/redis/lock.ts`):** Prevents duplicate balls when two API replicas run simultaneously. Only the replica holding the Redis lease emits scheduled deliveries for a match.
- **Single-Instance Eco Mode (`SINGLE_INSTANCE_ECO=true`):** Lets free-tier deployments (e.g., Render) run with an in-memory fan-out emitter to save Upstash Redis command quota while keeping the exact same code path for multi-instance Redis Pub/Sub (`false` in Docker Compose).

---

## 2. Real-Time Ball Fan-Out & Reconnect Replay

Every delivery is persisted with a monotonically increasing integer `seq` **before** fan-out. A client that loses mobile signal reconnects with `?matchId=<id>&since=<lastSeq>`, receives every missed ball strictly in order, and transitions seamlessly to live updates without duplicates or gaps.

```mermaid
sequenceDiagram
  autonumber
  participant Sim as Ball Simulator (Leader)
  participant PG as PostgreSQL
  participant RD as Redis Pub/Sub
  participant Hub as WS Hub (api-1 / api-2)
  participant Fan as Reconnecting Fan
  participant AI as Gemini Commentary Worker

  Sim->>PG: BEGIN TX · Insert ball (seq = N) & update match scorecard
  PG-->>Sim: COMMIT (ball seq=N durable)
  Sim->>RD: PUBLISH match:{id} { type: "ball", seq: N, ... }
  Sim--)AI: Queue async commentary job (non-blocking)
  RD->>Hub: Fan-out event to all replicas
  Hub->>Fan: Broadcast live ball (seq=N)

  Note over Fan: Fan drops offline at seq=42, reconnects later at seq=47
  Fan->>Hub: WS CONNECT /ws?matchId=demo&since=42
  Hub->>PG: SELECT * FROM balls WHERE match_id=$1 AND seq > 42 ORDER BY seq ASC
  PG-->>Hub: Balls [43, 44, 45, 46, 47]
  Hub-->>Fan: Replay [43, 44, 45, 46, 47] in order
  Hub-->>Fan: Flush buffered live events with seq > 47 (deduped)
  Hub-->>Fan: Resume direct live stream (seq 48, 49, ...)

  AI->>PG: UPDATE balls SET commentary = $1 WHERE seq = N
  AI->>RD: PUBLISH match:{id} { type: "commentary", seq: N, text: ... }
  RD->>Hub: Push enriched commentary line
  Hub->>Fan: Patch commentary on existing ball card (no UI jump)
```

**Why this never loses a ball:**
- Balls arriving *during* the Postgres replay query are held in a **per-socket replay buffer** and flushed only after the historical rows are sent, skipping any `seq <= lastReplayedSeq`.
- The client also deduplicates by `(matchId, cycle, seq)` in `useMatchStream.ts`, guaranteeing idempotent state transitions even across flaky mobile networks.

---

## 3. Tiered AI Moderation, Strike Ladder & Appeals Pipeline

Chat moderation runs **synchronously before persistence or broadcast** — profanity never appears in the chatroom. To keep latency low and AI token spend minimal, messages pass through a 3-tier waterfall backed by a progressive Redis + Postgres enforcement ladder.

```mermaid
flowchart LR
  MSG["Fan sends chat message\nPOST /api/matches/:id/chat"] --> BAN{"Banned in Postgres\nor Muted in Redis?"}
  BAN -- Yes --> R403["HTTP 403\nCHAT_BANNED / CHAT_MUTED\n(Read-only + Raise Issue)"]
  BAN -- No --> CD{"Slow-mode cooldown\n(Redis EX cooldownSec)"}
  CD -- Active --> R429A["HTTP 429\nSLOW_MODE"]
  CD -- Clear --> RL{"Rate limit\n5 msgs / 10s (Redis)"}
  RL -- Exceeded --> R429B["HTTP 429\nRATE_LIMITED"]
  RL -- Clear --> T1["Tier 1: Local Filter\nEN profanity JSON +\nHinglish obfuscated regex"]
  T1 -- Hit --> BLK["Block + Log\nsource: prefilter"]
  T1 -- Clean --> T2["Tier 2: J-Ai\n(Typesafe System One)"]
  T2 -- "Flagged (>= 0.65)" --> BLK2["Block + Log\nsource: jev"]
  T2 -- "Error / Timeout" --> T3["Tier 3: G-Ai\n(Gemini Fallback)"]
  T3 -- Flagged --> BLK3["Block + Log\nsource: gemini_fallback"]
  T2 -- Clean --> ALLOW["Persist + Broadcast WS\n+ Set Slow-Mode TTL"]
  T3 -- Clean --> ALLOW

  BLK --> ST["Increment Redis Strike Counter"]
  BLK2 --> ST
  BLK3 --> ST
  ST -- "1-2" --> W["HTTP 422 Warning"]
  ST -- "3-4" --> M["HTTP 403 Auto 5-min Mute\n(Redis EX 300)"]
  ST -- "5+" --> B["HTTP 403 Auto Chat Ban\n(Postgres users.is_chat_banned)"]
```

**Atomic Unban & Appeal Consistency:**
- Admins review pending **Raise Issue** appeals alongside full incident logs (`source`, clamped `confidence` in `0.00..1.00`, and `reason`).
- Unbanning a user (`POST /api/admin/users/:userId/unban`) **or** approving an appeal (`POST /api/admin/appeals/:appealId/resolve` with `action: "unblock"`) atomically calls `resolveOpenAppealsForUser`, clears Redis `chat:strikes:*`, `chat:mute:*`, and `chat:cd:*` keys across all affected matches, broadcasts `user_ban_updated`, and updates both UI lists together so bans and open appeals never contradict each other.

---

## 4. Viewer-Aware AI Commentary & Grounded "Ask the Match"

### 4.1 Token-Saving Commentary Engine (`apps/api/src/ai/commentary.ts`)
- Live commentary is generated **asynchronously** after ball persistence — an LLM outage or 2-second latency spike **never delays the live scoreboard**.
- Before calling Gemini (`GEMINI_MODEL_FAST`), the server checks the match's **real-time Redis viewer count**:
  - `viewerCount > 0`: generates crisp, data-grounded one-line commentary using only the ball payload (runs, batter, bowler, score, wicket kind).
  - `viewerCount === 0`: falls back to deterministic cricket commentary templates — **zero wasted AI tokens** when nobody is watching simultaneous showcase matches.

### 4.2 Zero-Hallucination "Ask the Match" (`apps/api/src/ai/ask.ts`)

```mermaid
flowchart LR
  Q["Fan Question\nPOST /api/matches/:id/ask"] --> FS["Build Verified Fact Sheet\n(apps/api/src/cricket/factSheet.ts)"]
  PG[("Postgres balls + match")] --> FS
  FS --> PR["Strict Grounded Prompt:\nAnswer ONLY from JSON fact sheet.\nNever invent stats.\nRefuse out-of-scope questions."]
  PR --> GEM["Gemini Reasoning Model\n(GEMINI_MODEL_REASONING)"]
  GEM --> ANS["Verified Answer\n{ answer: '...' }"]
```

**Why the AI cannot invent numbers:**
- The LLM **never** receives raw free-form guesses or unverified text; it reads a freshly computed, deterministic `MatchFactSheet` built straight from Postgres rows (batting table, bowling figures, fall of wickets, partnerships, over totals, current run rate, required run rate).
- Out-of-scope questions (e.g., player salaries, weather tomorrow, unrelated matches) are explicitly refused.

---

## 5. Predictions & Scoring Integrity (`apps/api/src/cricket/engine.ts`)

- **Buckets:** `0-5`, `6-10`, or `11+` runs in a target over.
- **No double predictions:** Enforced by a Postgres `UNIQUE (match_id, cycle, user_id, innings, over)` constraint.
- **Server-side lock:** Predictions for over `O` are rejected once the first delivery of over `O` has been inserted (`over >= currentOver` lock check inside the API transaction).
- **Exact scoring:** Triggered atomically on the final legal delivery of an over — **10 pts** for exact bucket, **3 pts** for adjacent bucket (`0-5` <-> `6-10` <-> `11+`), **0 pts** otherwise — immediately pushing leaderboard deltas over WebSocket.

---

## 6. Key Engineering Tradeoffs

| Decision | Chosen Approach | Alternative Considered | Rationale / Tradeoff |
|---|---|---|---|
| **HTTP + WS Framework** | **Fastify 5 + native `ws`** | Express + Socket.IO / Hono | Fastify offers low overhead and strong JSON schema ergonomics; native `ws` avoids Socket.IO framing overhead and satisfies the strict `/ws?matchId=<id>&since=<seq>` contract cleanly. Tradeoff: we manage our own heartbeat, reconnect buffer, and Redis Pub/Sub adapter. |
| **Auth** | **Stateless Bearer JWT (`jose`) + PKCE OAuth (`arctic`)** | Session cookies / Better Auth | Bearer JWT satisfies the required test contract (`Authorization: Bearer <token>`) and simplifies cross-origin Vercel + Render setups without CSRF complexity. Tradeoff: instant token revocation requires checking user ban/role state against DB for privileged/chat writes (which we do). |
| **Database** | **PostgreSQL 16 (Neon)** | MongoDB | Relational constraints (`UNIQUE`, foreign keys, advisory migration locks, transactional scorecard + ball sequence increments) prevent race conditions on predictions and `seq` ordering. Tradeoff: connection pooling matters under burst traffic. |
| **Realtime Fan-Out** | **Redis 7 Pub/Sub + Single-Instance Eco Flag** | Kafka / NATS | Redis Pub/Sub gives sub-millisecond multi-instance fan-out and doubles as rate-limiter, slow-mode TTL store, leader lock, and live viewer counter. Tradeoff: Pub/Sub is fire-and-forget (at-most-once), mitigated cleanly by Postgres `seq` replay on reconnect. |
| **AI Commentary Timing** | **Async post-commit enrichment** | Inline before WS broadcast | Keeps p99 ball delivery latency well under **100 ms** even when Gemini takes 1–2s or rate-limits. Tradeoff: clients briefly see `"Generating live commentary..."` before the text patches in. |
| **Chat Moderation** | **Tiered Local -> J-Ai -> G-Ai (sync pre-broadcast)** | Post-hoc async removal | Prevents abusive/Hinglish profanity from ever flashing on fans' screens. Tradeoff: clean messages add one fast classifier call (~150–400 ms); mitigated via local prefilter short-circuiting and slow-mode cooldowns. |
| **UI Design** | **Flat obsidian + Gemini blue + selective WebGL2 `<GlassSurface />`** | Heavy blur everywhere / gradients | Keeps mobile GPU usage reasonable and readability crisp (`>= 11px` everywhere, zero gradients). Tradeoff: nested WebGL glass requires explicit `cutout` props and careful transparent tinting. |
| **Avatar Storage** | **S3-compatible Neon bucket (`krickbuzz`) + presigned URLs** | Base64 in Postgres / public CDN | Keeps Postgres lean and private; external OAuth avatars pass through directly without re-hosting. Tradeoff: presigned URLs expire (6h) and are regenerated server-side on read. |

---

## 7. What Breaks First at 100,000 Fans?

Here is the realistic bottleneck order and exact mitigation path:

1. **WebSocket Memory & File Descriptors (~10k–20k sockets/node)**
   - *Breaks first:* Single Node.js event loop CPU/RAM during broadcast serialization (`JSON.stringify` repeated per socket) and OS `ulimit -n` limits.
   - *Fix:* Serialize the JSON frame **once per ball** per node (already done in `wsHub`), disable `perMessageDeflate` for small ball frames, scale horizontally behind L4/L7 WS load balancing, or offload fan-out to a dedicated Go/Rust WS edge or managed Pub/Sub edge (Ably / Cloudflare Durable Objects).
2. **Reconnect "Thundering Herd" Against PostgreSQL**
   - *Scenario:* A cellular tower blip drops 50,000 fans simultaneously; all reconnect with `?since=N` at once and hammer Postgres with `SELECT * FROM balls`.
   - *Fix:* Cache the last 200 balls per match in a **Redis Stream / Sorted Set** (`balls:<matchId>`) so 99% of replays never touch Postgres, plus add client exponential backoff with random jitter.
3. **Database Write Contention & Read Hotspots**
   - *Scenario:* 20,000 prediction submissions in the last 3 seconds before an over starts, or chat spikes during a last-ball thriller.
   - *Fix:* Front Postgres with PgBouncer transaction pooling, queue/batch leaderboard recalculations off-thread, and serve `GET /api/matches` and `GET /api/matches/:id/leaderboard` via short-TTL Redis cache (`1–2s`) + CDN edge caching for static reads.
4. **External AI Rate Limits & Latency**
   - *Scenario:* 1,000 chat msgs/sec hit J-Ai/Gemini API quotas.
   - *Fix:* Per-match slow-mode cooldowns (`15s` default) + per-user rate limits (`5/10s`) + local profanity prefilter already absorb spam cheaply; add a semantic dedupe cache for repeated short cheers and dedicated high-throughput moderation queues if chat volume surges.
5. **Single-Process Prometheus Scraping & Log Volume**
   - *Fix:* Move metrics aggregation to Grafana Cloud / Mimir remote-write and structured JSON log shipping (Loki / Datadog) rather than local container disk.

---

## 8. Security & Access Control Summary

- **Server-enforced RBAC:** `requireAuth` (JWT verification) and `requireAdmin` (server-side DB role check) protect all admin routes and `POST /api/matches/:id/simulate`. Signup hardcodes `role: "fan"` even if a client sends `role: "admin"`.
- **Password hashing:** Salted `scrypt` with timing-safe comparison (`apps/api/src/auth/password.ts`).
- **Observability lockdown:** Prometheus is internal Docker network only; Grafana disables anonymous access and requires `GRAFANA_ADMIN_PASSWORD` from `.env`; `/metrics` supports optional `METRICS_TOKEN` Bearer auth in production.
- **Secret hygiene:** All credentials (Neon DB, Upstash Redis, Gemini, J-Ai, OAuth, VAPID, S3) live strictly in git-ignored `.env`.

See [README.md](./README.md) for setup and screenshots, and [HACKATHON_CHECKLIST.md](./HACKATHON_CHECKLIST.md) for requirement-by-requirement verification.
