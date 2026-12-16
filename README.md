# TokenCut by Meterline

**TokenCut** is a free LLM API cost audit and optimization calculator built for engineering leads and founders running production AI workloads. Visitors describe their stack in plain English (or enter workload lines manually), get a deterministic breakdown across model downgrades, prompt caching, batch pricing, routing, and Meterline's 20% committed capacity, and receive a shareable public report URL with a dynamic Open Graph savings card.

> **Deployed URL:** `[TODO: Add your live Render / Fly.io / Railway URL after deployment]`  
> **Demo Video:** `[TODO: Add Loom / YouTube walkthrough link]`

## Screenshots
- `[TODO: Add screenshot 1 — Plain-English intake & review editor with INFERRED badges]`
- `[TODO: Add screenshot 2 — Results dashboard with lever waterfall chart & top 3 model comparison]`
- `[TODO: Add screenshot 3 — Shareable public report /r/:id and dynamic PNG OG preview]`

## Quick Start

### 1. Install
```bash
npm install
```

### 2. Environment Variables
Copy `.env.example` to `.env` and fill in as needed (the app works locally even with all API keys blank—AI intake gracefully falls back to the manual editor, and storage falls back to `.data/db.json`):

| Variable | Required? | Purpose |
|---|---|---|
| `PORT` | Optional (default `3001`) | Port for the Node.js Express server |
| `APP_BASE_URL` | Prod recommended | Public origin used in email links & OG meta tags |
| `LLM_PROVIDER` | Optional (`auto`) | `auto`, `gemini`, `openai`, or `ollama` (local Qwen testing) |
| `GEMINI_API_KEY` or `OPENAI_API_KEY` | Optional | Online LLM API key for production Plain-English Intake |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Optional (local dev) | Local Ollama endpoint (`http://localhost:11434`) & model (e.g. `qwen3:4b`) |
| `DISABLE_AI_INTAKE` | Optional (`false`) | Set `"true"` to force manual-only mode |
| `DAILY_LLM_SPEND_CAP_USD` | Optional (`5.00`) | Hard daily USD cap on server LLM spend |
| `DATABASE_URL` | Prod / local PG | PostgreSQL URL (`postgresql://postgres:<password>@localhost:5432/tokencut` or Neon/Supabase). Schema in `db/schema.sql` |
| `RESEND_API_KEY` | Optional | Enables transactional report emails via Resend |
| `RESEND_FROM_EMAIL` | Optional | Verified sender address for Resend |

### 3. Run Locally
```bash
npm run dev
```
- React frontend (Vite): `http://localhost:5173` (proxies `/api/*` to Node.js)
- Node.js API server: `http://localhost:3001`

### 4. Test, Lint & Production Build
```bash
npm test
npm run check
npm run build
npm start
```

### 5. Run with Docker (Frontend + Backend + Postgres)
```bash
docker compose up --build
```
- Serves the built React frontend (`dist/client/`), Node.js API, `/r/:id` Open Graph hydration, `/api/og/:id.png`, and `/api/reports/:id/pdf` at `http://localhost:3001` backed by PostgreSQL 16 (`db/schema.sql`).
- Connects to local Ollama on the host via `host.docker.internal:11434` when `GEMINI_API_KEY`/`OPENAI_API_KEY` are unset.

### 6. Deploy (Render / Fly.io / Railway)
1. Provision a PostgreSQL database (Neon or Supabase) and set `DATABASE_URL` (tables auto-create on first request, or apply `db/schema.sql`).
2. Set `APP_BASE_URL`, `GEMINI_API_KEY` (or `OPENAI_API_KEY`), `RESEND_API_KEY`, and `DAILY_LLM_SPEND_CAP_USD=5.00`.
3. Build command: `npm ci && npm run build`
4. Start command: `npm start` (serves `dist/client` + API + `/r/:id` OG hydration + `/api/og/:id.png`).

## Decisions (5 Key Trade-Offs)

1. **Pure React + Node.js in Plain JavaScript + Zod (vs. Next.js / TypeScript):**
   Chose a Vite-bundled React 19 SPA and an Express 5 Node.js backend in native ESM `.js` per stack requirements, using Zod (`shared/validation/schemas.js`) for strict runtime contract enforcement at LLM and HTTP boundaries. *Trade-off:* No build-time static type checker, offset by zero server transpile latency and strict runtime schema guards.
2. **Sequential Waterfall Math (vs. Independent Lever Percentages):**
   Applied optimization levers in strict sequence (`downgrade -> caching -> batch -> routing -> Meterline 20%`) on the *remaining* cost rather than multiplying percentages against the original baseline. *Trade-off:* Individual lever dollar amounts appear smaller than naive calculators, but total savings never double-count or exceed 100%.
3. **Reserving `$0.005` Before Each LLM Call (vs. Post-Hoc Spend Logging):**
   `DailySpendGuard` atomically reserves an upper-bound estimate *before* calling Gemini/OpenAI and reconciles actual token spend afterward. *Trade-off:* Slightly conservative under heavy concurrency, but guarantees a burst of visitors cannot breach the `$5/day` cap.
4. **Excluding Ultra-Small Models from `agentic` and `code_generation` (`unsuitable` tier):**
   Even when a user picks `"cheapest that works"`, 3B/nano models are blocked for complex coding and multi-step tool loops in `MODEL_TIERS.md`. *Trade-off:* Savings look slightly less dramatic on agentic workloads, but recommended models actually work in production.
5. **Server-Hydrated `/r/:id` Meta Tags + `@resvg/resvg-js` PNG OG Images (vs. Static Preview):**
   Because a pure React SPA renders client-side, Express intercepts `GET /r/:id` in production to inject report-specific `<meta property="og:*">` tags and serves dynamic PNGs at `/api/og/:id.png`. *Trade-off:* Slightly more server code than pure static hosting, essential for the viral Slack/Twitter sharing growth loop.
