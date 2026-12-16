# Build Log

## Day 1 — 2026-12-15
**Hours worked:** 3
**Shipped today:** Researched current official LLM pricing and prompt caching / batch rules across 7 providers (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Together AI, Groq) and mapped per-task model quality tiers against SWE-bench Verified, LiveCodeBench, and Artificial Analysis benchmarks. Designed the sequential non-double-counting cost engine (`downgrade -> caching -> batch -> routing -> Meterline 20%`).
**Learned:** DeepSeek retired legacy `deepseek-chat`/`deepseek-reasoner` aliases in favor of `deepseek-v4-pro` and `deepseek-flash` with a 50% off-peak UTC schedule, and OpenAI/Anthropic require >= 1,024-token prefixes for prompt caching—short classification prompts cannot capture caching savings.
**Stuck on:** Balancing `"cheapest that works"` recommendations so tiny 3B/nano models aren't suggested for multi-step `agentic` or `code_generation` jobs; solved by adding an explicit `unsuitable` tier per task type.
**Tomorrow:** Build the React + Node.js application in plain JavaScript, wire up Zod-validated LLM intake with `$5/day` spend cap, Postgres/Resend persistence, and dynamic PNG OG cards.

## Day 2 — 2026-12-16
**Hours worked:** 7
**Shipped today:** Built the pure-JavaScript React 19 (Vite + Tailwind) frontend and Node.js (Express 5) backend: 22-model catalog across 7 providers, sequential cost engine, `/api/intake` supporting both online APIs (Gemini/OpenAI) and local Ollama (`qwen2.5:1.5b`) with Zod validation + `$5/day` spend cap, crisp white 3D SaaS marketing UI (`Hero3DScene`, `Card3D`, `Crisp White` / `Soft Tint`), live Compute Engine JSON variable viewer, Brevo + Resend + SMTP email delivery with `pdfkit` PDF attachments and `/api/reports/:id/pdf`, dynamic PNG OG cards (`@resvg/resvg-js` optimized from 5.7s to ~0.5s), and 38 automated Vitest tests + GitHub Actions CI.
**Learned:** Small local models like `qwen2.5:1.5b` occasionally omit optional fields like `label` in JSON mode, so safe schema defaults (while still rejecting invalid model IDs and out-of-range numbers) plus compact system prompts make local CPU extraction dramatically more reliable.
**Stuck on:** `node --watch` on Windows triggered restarts from `node_modules` mtime checks until scoped to `--watch-path=server --watch-path=shared --watch-path=.env`, and concurrent Vitest suites exposed a `.data/db.json` race solved with `TOKENCUT_LOCAL_DB_PATH` + an async write lock.
**Tomorrow:** [TODO — Conduct 3 real customer conversations (`CUSTOMER_CONVERSATIONS.md`), configure PostgreSQL `DATABASE_URL` + deploy publicly, and run mobile Lighthouse audit.]

## Day 3 — YYYY-MM-DD
**Hours worked:** [TODO]
**Shipped today:** [TODO — e.g., Customer conversation #1 & #2, live deployment setup with Neon Postgres + Resend]
**Learned:** [TODO]
**Stuck on:** [TODO]
**Tomorrow:** [TODO]

## Day 4 — YYYY-MM-DD
**Hours worked:** [TODO]
**Shipped today:** [TODO — e.g., Product refinements from user interviews, Lighthouse mobile accessibility/performance pass]
**Learned:** [TODO]
**Stuck on:** [TODO]
**Tomorrow:** [TODO]

## Day 5 — YYYY-MM-DD
**Hours worked:** [TODO]
**Shipped today:** [TODO — e.g., Customer conversation #3, OG link preview verification on Twitter/Slack validator, screenshots & demo video]
**Learned:** [TODO]
**Stuck on:** [TODO]
**Tomorrow:** [TODO]

## Day 6 — YYYY-MM-DD
**Hours worked:** [TODO]
**Shipped today:** [TODO — Final CI green check verification, RETRO.md self-review, submission packaging]
**Learned:** [TODO]
**Stuck on:** [TODO]
**Tomorrow:** Submission complete.
