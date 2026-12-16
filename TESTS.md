# Automated Tests

All automated tests run via **Vitest** (`npm test`). Minimum assignment requirement: 8 tests (5+ on cost engine, 2+ on LLM output validation). This repository includes **38 automated tests** across 4 test files.

## How to Run

```bash
npm test
```

CI runs `npm run check` (ESLint + `node --check`), `npm test`, and `npm run build` on every push to `main` via `.github/workflows/ci.yml`.

## Test Inventory

### 1. `tests/costEngine.test.js` (8 tests)
1. **Baseline monthly cost calculation**: Verifies exact arithmetic from published per-1M input and output token prices (`openai/gpt-4.1` at 100k requests).
2. **Unsuitable model exclusion (`cheapest` safety floor)**: Confirms `"cheapest that works"` on an `agentic` workload never recommends models marked `unsuitable` (`gpt-5-nano`, `llama-3.2-3b-instruct`, `ministral-3-3b`).
3. **Frontier quality enforcement**: Confirms `"must stay frontier"` only selects and compares `frontier`-tier models for `code_generation`.
4. **No double-counting proof across sequential levers**: Audits a high-volume `claude-opus-5.5` chat workload with 75% repeated prefix and 40% batch share; proves caching/batch/routing apply strictly to the post-downgrade model, `downgrade + caching + batch + routing === baseline - optimizedList`, and `optimizedList >= 0`.
5. **Batch vs. routing non-overlap**: Proves `routingSavings === 0` when `batchEligiblePct === 100`, because zero real-time traffic remains to route.
6. **Minimum cacheable prefix & unsupported caching providers**: Verifies OpenAI's 1,024-token minimum cache prefix rule and confirms `cachedInputReadPer1M: null` models (`together/llama-3.2-3b-instruct`) report `$0` caching savings.
7. **Meterline 20% discount & threshold classification**: Verifies `< $50/mo` classifies as `already_lean`, `>= $1,000/mo` classifies as `high_meterline`, and Meterline savings equal exactly 20% of `optimizedListMonthlyCost`.
8. **Catalog completeness check**: Confirms all 6+ required providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`) have flagship, mid-tier, and small models.

### 2. `tests/intakeAndAbuse.test.js` (9 tests)
9. **Valid structured LLM JSON parsing**: Verifies `parseLlmIntakeJson` + `mapValidatedToWorkloadLines` accepts valid payloads and preserves `inferredFields`.
10. **Markdown fence stripping**: Confirms ```` ```json ... ``` ```` wrappers around valid JSON are stripped cleanly before Zod validation.
11. **Qwen3 `<think>` block stripping**: Confirms `<think>...</think>` reasoning blocks emitted by local Qwen3 models are stripped cleanly before parsing JSON.
12. **Provider resolution (`auto` / `gemini` / `openai` / `ollama`)**: Verifies online API keys and local Ollama configuration resolve deterministically.
13. **Hallucinated model ID rejection**: Verifies unknown `currentModelId` values (e.g. `openai/gpt-99-ultra`) are strictly rejected by `LlmIntakeResponseSchema`.
14. **Malformed JSON & out-of-range field rejection**: Confirms syntax errors, negative request counts, and `repeatedPrefixPct > 100` fail schema validation cleanly.
15. **Per-IP sliding-window rate limiting**: Verifies `SlidingWindowRateLimiter` blocks bursts past the limit with a positive `retryAfterSeconds` while leaving other IPs unaffected.
16. **Hard daily `$5/day` LLM spend cap**: Verifies `DailySpendGuard` blocks additional reservations once the daily USD cap is reached.
17. **Public report privacy stripping**: Saves a report + lead containing `email`, `companyName`, and `role`, then verifies `getPublicReport()` strips all PII from the public payload.

### 3. `tests/apiRoutes.test.js` (8 tests)
18. **`GET /api/health`**: Verifies service status, active AI intake provider resolution, and database configuration flag.
19. **`POST /api/intake` bounds enforcement**: Confirms descriptions `< 10` chars and `> 2,500` chars return HTTP `400`.
20. **`POST /api/intake` multi-line extraction**: Verifies multi-workload parsing via Ollama JSON output returns 2 distinct validated lines.
21. **`POST /api/intake` graceful AI-off fallback**: Confirms `DISABLE_AI_INTAKE=true` returns `{ ok: false, failureReason: "disabled" }`.
22. **`POST /api/reports` & `GET /api/reports/:id`**: Creates a report, retrieves it, and verifies `404` on invalid/missing IDs.
23. **`GET /api/reports/:id/pdf`**: Verifies `application/pdf` response header, filename disposition, and `%PDF-` magic bytes.
24. **`GET /api/og/:id.png`**: Verifies `image/png` response header and valid PNG magic bytes (`89 50 4E 47`).
25. **`GET /r/:id` SSR Open Graph hydration**: Verifies `<meta property="og:image"` and `twitter:card` tags are injected into `dist/client/index.html`.

### 4. `tests/email.test.js` (13 tests)
26–38. **Email settings, PDF attachments, Resend, Brevo, SMTP, local outbox preview & `POST /api/leads`**: Verifies `resolveFromEmail()` sanitization/fallback, `escapeHtml()` + `sanitizeHttpUrl()`, HTML/text rendering across all 3 intents (`save_report`, `book_meterline_call`, `price_drop_alert`), Resend mocked `200`/`422`/`500` responses, Brevo REST API delivery with attached `%PDF-` report, local `.data/emails/` HTML+JSON+PDF preview saving, zero-dependency SMTP (`net.createServer`) success & `535` auth error handling, `resolveAppBaseUrl` dev/prod/spoof checks, and full `POST /api/leads` E2E flow without PII leakage.
