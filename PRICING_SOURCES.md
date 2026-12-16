# Pricing Sources

Every per-token, prompt-caching, and batch rate used in `shared/catalog/models.js` is recorded below with its official pricing page and verification date.

## OpenAI
- `openai/gpt-5.2` (flagship): input $1.75 / output $14.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- `openai/gpt-4.1` (legacy flagship): input $2.00 / output $8.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- `openai/gpt-5-mini` (mid-tier): input $0.25 / output $2.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- `openai/gpt-5-nano` (smallest): input $0.05 / output $0.40 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Prompt caching: cached read $0.175 (`gpt-5.2`), $0.50 (`gpt-4.1`), $0.025 (`gpt-5-mini`), $0.005 (`gpt-5-nano`) per 1M tokens (1,024-token minimum prefix) — https://platform.openai.com/docs/pricing — checked 2026-12-15
- Batch API: 50% discount on standard input & output rates for 24h asynchronous jobs — https://platform.openai.com/docs/pricing — checked 2026-12-15

## Anthropic
- `anthropic/claude-opus-5.5` (flagship): input $4.00 / output $20.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- `anthropic/claude-sonnet-5.5` (mid-tier): input $2.00 / output $10.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- `anthropic/claude-haiku-5.5` (smallest, prompts <= 100K): input $0.10 / output $0.50 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Prompt caching (5-minute TTL):
  - `claude-opus-5.5`: write $5.00 (1.25x) / read $0.20 (0.05x) per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
  - `claude-sonnet-5.5`: write $2.50 (1.25x) / read $0.10 (0.05x) per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
  - `claude-haiku-5.5`: write $0.125 (1.25x) / read $0.01 (0.10x) per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Batch API: 50% discount on standard input & output rates — https://www.anthropic.com/pricing — checked 2026-12-15

## Google (Gemini)
- `google/gemini-3-pro` (flagship, prompts <= 200K): input $2.00 / output $12.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- `google/gemini-3-flash` (mid-tier): input $0.50 / output $3.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- `google/gemini-3.1-flash-lite` (smallest): input $0.25 / output $1.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Context caching: read $0.20 (`gemini-3-pro`), $0.05 (`gemini-3-flash`), $0.025 (`gemini-3.1-flash-lite`) per 1M tokens (~90% discount; engine excludes hourly TTL storage fee for high-throughput continuous traffic and documents this assumption) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Batch API: 50% discount on standard rates — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15

## Mistral
- `mistral/mistral-large-4` (flagship): input $0.70 / output $2.10 per 1M tokens — https://docs.mistral.ai/getting-started/models/models_overview — checked 2026-12-15
- `mistral/mistral-small-4` (mid-tier): input $0.15 / output $0.60 per 1M tokens — https://docs.mistral.ai/getting-started/models/models_overview — checked 2026-12-15
- `mistral/ministral-3-3b` (smallest): input $0.10 / output $0.10 per 1M tokens — https://docs.mistral.ai/getting-started/models/models_overview — checked 2026-12-15
- Prompt caching: `mistral-large-4` cached read $0.07 per 1M tokens (90% off); `mistral-small-4` and `ministral-3-3b` have no published cache-read discount (`cachedInputReadPer1M: null`) — https://docs.mistral.ai/getting-started/models/models_overview — checked 2026-12-15
- Batch API: 50% discount on asynchronous batch inference — https://mistral.ai/pricing — checked 2026-12-15

## DeepSeek
- `deepseek/deepseek-v4-pro` (flagship, peak UTC): input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- `deepseek/deepseek-flash` (mid-tier, `DeepSeek-V4.1-Flash`, peak UTC): input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- `deepseek/deepseek-flash-offpeak` (smallest-cost tier, off-peak UTC window): input $0.15 / output $0.60 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
  - *Note:* DeepSeek retired legacy `deepseek-chat`/`deepseek-reasoner` aliases in favor of `deepseek-v4-pro` and `deepseek-flash` and applies a 50% off-peak discount outside 01:00–04:00 & 06:00–10:00 UTC Mon–Fri. In our engine, the 50% off-peak window acts as the batch-equivalent discount (`batchDiscount: 0.5`) for peak-priced models and `0` for the already-off-peak profile.
- Context caching: cache hit $0.044 (`deepseek-v4-pro` peak), $0.006 (`deepseek-flash` peak), $0.003 (`deepseek-flash` off-peak) per 1M tokens (64-token block minimum) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15

## Together AI (Open-Weight Llama)
- `together/llama-3.3-70b-turbo` (flagship open-weight): input $1.04 / output $1.04 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- `together/llama-3.1-8b-turbo` (mid-tier open-weight): input $0.18 / output $0.18 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- `together/llama-3.2-3b-instruct` (smallest open-weight): input $0.06 / output $0.06 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- Prompt caching: not listed on standard serverless Llama endpoints (`cachedInputReadPer1M: null`).
- Batch API: 50% discount for 24h async batch jobs — https://www.together.ai/pricing — checked 2026-12-15

## Groq (Open-Weight GPT-OSS & Qwen — 7th Bonus Provider)
- `groq/gpt-oss-120b`: input $0.15 / output $0.60 per 1M tokens — https://groq.com/pricing — checked 2026-12-15
- `groq/qwen-3.8-27b`: input $0.80 / output $4.00 per 1M tokens — https://groq.com/pricing — checked 2026-12-15
- `groq/gpt-oss-20b`: input $0.075 / output $0.30 per 1M tokens — https://groq.com/pricing — checked 2026-12-15
- Prompt caching: 50% off input on `gpt-oss-120b` ($0.075/1M) and `gpt-oss-20b` ($0.0375/1M) — https://groq.com/pricing — checked 2026-12-15
- Batch API: 50% discount on batch jobs — https://groq.com/pricing — checked 2026-12-15

## Meterline Committed Capacity Assumption
- Assumed flat **20% discount** applied on top of post-optimization provider list spend (explicitly separated from provider list-price savings in UI and reports).
