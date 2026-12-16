# LLM Intake Prompts & Output Schema

AI is used in **exactly one place** in TokenCut: converting a visitor's plain-English workload description (`POST /api/intake`) into structured workload lines for human review before any deterministic calculation runs.

## System Prompt (`buildIntakeSystemPrompt()` in `server/lib/intakeLlm.js`)

```text
Convert the user's LLM workload description into JSON: {"lines":[...]}.
If multiple jobs are mentioned (e.g. bot + nightly job + summariser), output a SEPARATE object in "lines" for each job.

Allowed "currentModelId" values: openai/gpt-5.2, openai/gpt-4.1, openai/gpt-5-mini, openai/gpt-5-nano, anthropic/claude-opus-5.5, anthropic/claude-sonnet-5.5, anthropic/claude-haiku-5.5, google/gemini-3-pro, google/gemini-3-flash, google/gemini-3.1-flash-lite, mistral/mistral-large-4, mistral/mistral-small-4, mistral/ministral-3-3b, deepseek/deepseek-v4-pro, deepseek/deepseek-flash, deepseek/deepseek-flash-offpeak, together/llama-3.3-70b-turbo, together/llama-3.1-8b-turbo, together/llama-3.2-3b-instruct, groq/gpt-oss-120b, groq/qwen-3.8-27b, groq/gpt-oss-20b
Hints: GPT-4/GPT-4o/GPT-4-class->"openai/gpt-4.1"; GPT-5->"openai/gpt-5.2"; GPT-5-mini->"openai/gpt-5-mini"; Claude/Sonnet->"anthropic/claude-sonnet-5.5"; Opus->"anthropic/claude-opus-5.5"; Haiku->"anthropic/claude-haiku-5.5"; Gemini Pro->"google/gemini-3-pro"; Gemini Flash->"google/gemini-3-flash"; Llama 70B->"together/llama-3.3-70b-turbo".

"taskType": "chat"|"classification"|"summarisation"|"code_generation"|"rag_qa"|"agentic"
"qualityRequirement": "frontier"|"balanced"|"cheapest" (default "balanced"; "cheapest" for bulk tagging)
Defaults when omitted (include every defaulted key in "inferredFields"):
- avgInputTokens: chat=1800(2800 long prompt), classification=500, summarisation=3000, code_generation=2500, rag_qa=3500, agentic=4000
- avgOutputTokens: chat=350, classification=80, summarisation=400, code_generation=600, rag_qa=300, agentic=700
- repeatedPrefixPct: 60 if system prompt/shared context mentioned, else 25(chat/rag/agentic) or 10
- batchEligiblePct: 90 if nightly/offline/batch/async, else 10

Valid "inferredFields": ["currentModelId","requestsPerMonth","avgInputTokens","avgOutputTokens","taskType","qualityRequirement","repeatedPrefixPct","batchEligiblePct"]
Each line schema: {"label":string,"currentModelId":string,"requestsPerMonth":number,"avgInputTokens":number,"avgOutputTokens":number,"taskType":string,"qualityRequirement":string,"repeatedPrefixPct":0-100,"batchEligiblePct":0-100,"inferredFields":string[]}
```

## Output Validation Schema (`shared/validation/schemas.js`)

```javascript
export const LlmIntakeLineSchema = z.object({
  label: z.string().trim().min(1).max(100),
  currentModelId: z.string().refine((id) => Boolean(MODEL_BY_ID[id]), {
    message: "currentModelId must match a supported catalog model ID",
  }),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(1_000_000),
  avgOutputTokens: z.number().finite().min(1).max(200_000),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPct: z.number().finite().min(0).max(100),
  batchEligiblePct: z.number().finite().min(0).max(100),
  inferredFields: z.array(z.enum(INFERRED_FIELD_NAMES)).default([]),
});

export const LlmIntakeResponseSchema = z.object({
  lines: z.array(LlmIntakeLineSchema).min(1).max(MAX_WORKLOAD_LINES),
});
```

## Why It Was Written This Way

1. **Enumerated Model Catalog Inside Prompt + Zod Refine Guard:** Without the exact ID list and mapping hints, LLMs routinely invent deprecated or non-existent model IDs like `gpt-4-turbo-preview` or `claude-3.5-sonnet-latest`. Constraining both the prompt and the Zod `refine()` check guarantees every parsed line maps to a verified price row.
2. **Explicit `inferredFields` Tracking:** Users rarely type exact token counts. Asking the model to tag which fields it defaulted lets the React review UI render amber `INFERRED` badges before any calculation occurs.
3. **Low Temperature (`0.1`) + JSON MIME Mode + 8.5s Timeout:** Keeps extraction deterministic and bounded in latency, falling back cleanly to the manual workload editor on timeout or schema failure.

## What We Tried That Didn't Work

1. **Free-form "extract whatever numbers you find" without explicit task token defaults:** Early prompt tests returned `null` or `0` for `avgInputTokens` and `repeatedPrefixPct` whenever a user omitted token lengths (like `"40k chats a month, long system prompt"`), which failed numeric validation. Adding task-specific default heuristics + mandatory `inferredFields` annotation solved both schema rejections and silent guesswork.
2. **Allowing Markdown responses without fence stripping:** Even with JSON mode enabled, some instruction-tuned models occasionally wrap JSON in ```` ```json ... ``` ```` fences. Adding fence stripping in `parseLlmIntakeJson()` before `JSON.parse` eliminated spurious parse errors while still rejecting malformed payloads via Zod.
