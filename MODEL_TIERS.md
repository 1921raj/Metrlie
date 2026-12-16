# Model Quality Tiers by Task Type

Recommendations in TokenCut are deterministic and grounded in four quality tiers per task type:
- **Frontier**: Top-tier accuracy on multi-step reasoning, complex coding, or nuanced synthesis. Required when the user selects `"must stay frontier"`.
- **Capable**: Production-grade reliability for standard workloads. Eligible for `"good enough is fine"` and `"cheapest that works"`.
- **Economy**: Fast, low-cost models suitable for bounded tasks (tagging, simple chat, short extraction). Eligible only for `"cheapest that works"`.
- **Unsuitable**: Excluded from recommendations for that task type, even when `"cheapest that works"` is selected.

## Benchmark & Evaluation Sources
1. **Artificial Analysis Intelligence Index** (composite reasoning, math, science, coding, and tool-use index): https://artificialanalysis.ai/leaderboards/models
2. **SWE-bench Verified** (real-world GitHub repository bug resolution & agentic coding): https://www.swebench.com/
3. **LiveCodeBench** (contamination-free competitive programming & code repair): https://livecodebench.github.io/
4. **Provider Model Documentation & Context/Tool Specs**:
   - OpenAI Models: https://platform.openai.com/docs/models
   - Anthropic Claude: https://docs.anthropic.com/en/docs/about-claude/models
   - Google Gemini: https://ai.google.dev/gemini-api/docs/models
   - Mistral Models: https://docs.mistral.ai/getting-started/models/models_overview
   - DeepSeek API Docs: https://api-docs.deepseek.com/

## Per-Task Tier Matrix

| Model | Chat | Classification | Summarisation | Code Gen | RAG / Q&A | Agentic |
|---|---|---|---|---|---|---|
| `openai/gpt-5.2` | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| `openai/gpt-4.1` | Capable | Frontier | Capable | Capable | Capable | Capable |
| `openai/gpt-5-mini` | Capable | Frontier | Capable | Capable | Capable | Economy |
| `openai/gpt-5-nano` | Economy | Capable | Economy | Unsuitable | Economy | Unsuitable |
| `anthropic/claude-opus-5.5` | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| `anthropic/claude-sonnet-5.5` | Frontier | Frontier | Frontier | Frontier | Frontier | Capable |
| `anthropic/claude-haiku-5.5` | Capable | Capable | Capable | Economy | Capable | Economy |
| `google/gemini-3-pro` | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| `google/gemini-3-flash` | Capable | Frontier | Frontier | Capable | Frontier | Capable |
| `google/gemini-3.1-flash-lite` | Economy | Capable | Economy | Economy | Economy | Unsuitable |
| `mistral/mistral-large-4` | Capable | Frontier | Capable | Capable | Capable | Capable |
| `mistral/mistral-small-4` | Economy | Capable | Economy | Economy | Economy | Unsuitable |
| `mistral/ministral-3-3b` | Economy | Economy | Unsuitable | Unsuitable | Unsuitable | Unsuitable |
| `deepseek/deepseek-v4-pro` | Frontier | Frontier | Frontier | Frontier | Capable | Frontier |
| `deepseek/deepseek-flash` | Capable | Frontier | Capable | Capable | Capable | Economy |
| `deepseek/deepseek-flash-offpeak` | Capable | Capable | Capable | Capable | Capable | Economy |
| `together/llama-3.3-70b-turbo` | Capable | Capable | Capable | Capable | Capable | Economy |
| `together/llama-3.1-8b-turbo` | Economy | Capable | Economy | Unsuitable | Economy | Unsuitable |
| `together/llama-3.2-3b-instruct` | Economy | Economy | Unsuitable | Unsuitable | Unsuitable | Unsuitable |
| `groq/gpt-oss-120b` | Capable | Frontier | Capable | Capable | Capable | Economy |
| `groq/qwen-3.8-27b` | Capable | Capable | Capable | Capable | Capable | Economy |
| `groq/gpt-oss-20b` | Economy | Capable | Economy | Unsuitable | Economy | Unsuitable |

## Where Engineering Judgment Was Applied

1. **Preventing "Race-to-the-Bottom" Recommendations on Agentic & Code Tasks:**
   Pure benchmark-per-dollar sorting would recommend 3B/nano models (`Ministral 3 3B`, `Llama 3.2 3B`, `GPT-5 nano`) for every `"cheapest that works"` workload. In production, multi-step tool-calling loops and multi-file code generation suffer compounding failure rates below ~20B–70B or specialized reasoning tiers. We explicitly mark ultra-small models as `unsuitable` for `agentic` and `code_generation` so `"cheapest that works"` still produces a model an engineering lead can actually ship.
2. **Separating Classification from Open-Ended Reasoning:**
   Mid-tier models (`GPT-5 mini`, `Gemini 3 Flash`, `DeepSeek Flash`, `GPT-OSS 120B`) achieve near-ceiling F1/JSON adherence on constrained extraction and ticket tagging; therefore they are rated `frontier` for `classification` even when rated `capable` for open-ended `chat` or `code_generation`.
3. **Long-Context RAG & Summarisation Placement:**
   `Gemini 3 Flash` (1M context window) is rated `frontier` for `rag_qa` and `summarisation` based on its native long-context retrieval stability and low hallucination rate relative to 128k-context alternatives.
4. **Legacy `GPT-4.1` Placement:**
   Teams frequently still run GPT-4-class models from launch. We rate `GPT-4.1` as `capable` across general tasks rather than `frontier` because newer `GPT-5` / `Claude 5.5` / `Gemini 3` flagships outperform it on SWE-bench Verified and Artificial Analysis while costing less per output token (`$8` vs `$14` or `$2` on `GPT-5 mini`).
