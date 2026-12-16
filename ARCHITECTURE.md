# Architecture

## System Diagram

```mermaid
flowchart LR
  User["Visitor (Browser / Mobile)"] --> React["React 19 SPA (Vite + Tailwind)"]
  React -- "POST /api/intake (plain English)" --> Express["Node.js + Express API"]
  Express --> Abuse["Rate Limiter & $5/day Spend Guard"]
  Abuse -- "Under cap" --> LLM["Gemini / OpenAI JSON Mode (8.5s) or Local Ollama Qwen"]
  LLM --> Zod["Zod Schema Validator"]
  Zod -- "Valid -> INFERRED badges" --> React
  Zod -- "Timeout / Error / Over cap" --> Fallback["Graceful Fallback -> Manual Editor"]
  React -- "Deterministic Math (Zero AI)" --> Engine["shared/engine/costEngine.js"]
  React -- "POST /api/reports & /api/leads" --> Express
  Express --> DB["Postgres (Neon/Supabase) or .data/db.json"]
  Express --> Resend["Resend Transactional Email"]
  Crawler["Twitter/X, Slack, HN Crawler"] -- "GET /r/:id" --> Express
  Express -- "Injects OG Meta + /api/og/:id.png" --> Resvg["@resvg/resvg-js PNG Generator"]
```

## Data Flow: Plain-English Input to Final Report

1. **Plain-English Intake (Optional AI):** The visitor enters a description in `PlainEnglishIntake.jsx`. `POST /api/intake` checks the per-IP sliding-window rate limiter (`15 req / 10 min`), validates length (`<= 2,500 chars`), reserves `$0.005` against the persistent UTC daily `$5.00` spend cap, and calls Gemini or OpenAI with an 8.5s `AbortController` timeout.
2. **Schema Validation & Review Gate:** The raw JSON response is parsed and validated against `LlmIntakeResponseSchema` (Zod). Any invalid model ID or out-of-range number triggers a clean fallback to the manual form. Valid extractions populate `WorkloadEditor.jsx` with `INFERRED` badges so the user reviews and edits numbers **before** calculating.
3. **Local Persistence:** Every edit in `WorkloadEditor.jsx` is saved to `localStorage` (`tokencut_workload_v1`), surviving page reloads without requiring a login.
4. **Deterministic Cost Engine:** Clicking **Calculate My Savings** runs `runCostAudit()` (`shared/engine/costEngine.js`) in pure deterministic JavaScript—zero LLM calls. Levers execute in strict sequence (`downgrade -> caching -> batch -> routing -> Meterline 20%`) so savings are never double-counted.
5. **Post-Results Lead Capture & Shareable Public URL:** After viewing results, the user can click **Create Shareable URL** (`POST /api/reports`) or email the report (`POST /api/leads`). Reports and leads are stored in separate tables (`reports` and `leads` in Postgres via `DATABASE_URL`, with automatic `.data/db.json` fallback in local dev). `GET /r/:id` injects dynamic Open Graph / Twitter meta tags pointing to `/api/og/:id.png` (rendered to PNG via `@resvg/resvg-js`) and queries only public report columns—never email or company name.

## Why We Chose This Stack (React + Node.js in Plain JavaScript)

- **Frontend (React 19 + Vite + Tailwind CSS):** Produces a fast, zero-bloat single-page calculator where multi-line workload editing, range sliders, and cost recalculations respond instantaneously at 60fps without full-page round-trips, keeping mobile Lighthouse performance high.
- **Backend (Node.js + Express 5):** A single lightweight Node.js process serves the API (`/api/intake`, `/api/reports`, `/api/leads`, `/api/og/:id.png`), dynamically hydrates Open Graph `<meta>` tags on `/r/:id` for social link crawlers, and serves the static `dist/client` bundle in production.
- **Why Plain JavaScript (`.js`/`.jsx`) with Zod:** Per explicit project direction to use pure React and Node.js in JavaScript without a TypeScript compilation step, Node.js 24 executes ESM `.js` modules natively with zero build/transpile overhead on the server, while **Zod** (`shared/validation/schemas.js`) enforces strict runtime type and bounds validation at every API and LLM boundary.

## How LLM Cost and Latency Are Bounded

1. **Cost Safety (`$5/day` Hard Cap):** `DailySpendGuard` (`server/lib/abuse.js`) persists daily UTC spend (`daily_llm_usage` table in Postgres or `.data/db.json`). Every `/api/intake` request atomically reserves `$0.005` *before* calling the upstream LLM and reconciles actual token usage afterward. Once daily spend reaches `$5.00`, `/api/intake` immediately returns HTTP `429` without hitting the LLM API.
2. **Per-IP Rate Limiting & Input Caps:** `SlidingWindowRateLimiter` limits `/api/intake` to 15 requests / 10 minutes per IP; `IntakeRequestSchema` caps descriptions at 2,500 characters; `maxOutputTokens` is capped at 1,200.
3. **Bounded Latency:** Upstream LLM calls use `AbortSignal.timeout(8500)` (8.5s hard timeout) and lightweight flash/nano models (`gemini-2.5-flash-lite` or `gpt-5-nano`). If an LLM call stalls, the frontend seamlessly falls back to the manual form.

## What We Would Change to Handle 10,000 Reports / Day

At 10,000 reports/day (~0.12 req/s average, ~1–2 req/s peak):
1. **Distributed Rate Limiting & Spend Counters:** Replace the single-instance in-memory `SlidingWindowRateLimiter` with Redis/Upstash atomic `INCR`/`EXPIRE` sliding windows so multiple horizontal Node.js replicas share exact per-IP and daily spend state without extra Postgres write contention.
2. **CDN Edge Caching for OG Images & Public Reports:** Set `Cache-Control: public, max-age=86400, s-maxage=604800` on `/api/og/:id.png` behind Cloudflare/Fastly because report snapshots are immutable, eliminating repeated `@resvg/resvg-js` CPU renders during viral HN/X spikes.
3. **Async Email Queue:** Move Resend API dispatch from the synchronous `/api/leads` request handler onto a lightweight job queue (e.g., BullMQ or pg-boss) with retries and dead-letter logging so third-party email latency never delays the user response.
4. **Read Replicas / Connection Pooling:** Put PgBouncer or Neon's pooled connection string in front of Postgres to handle concurrent bursts cleanly.
