/**
 * Shared plain-English and structured workload presets used across the React UI
 * (Step 1 quick-fill chips) and Node.js backend (`GET /api/presets` & E2E verification).
 */
export const WORKLOAD_PRESETS = [
  {
    id: "support_plus_nightly",
    label: "Support bot + nightly ticket tagger",
    description:
      "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.",
    expectedTier: "moderate",
  },
  {
    id: "high_spend_opus_rag",
    label: "High-spend SaaS (Claude Opus coding + RAG)",
    description:
      "We spend heavily on Claude Opus 5.5 for an agentic coding assistant doing 120k runs/mo (4500 input tokens, 900 output tokens, big repo context prompt) plus 300k RAG Q&A calls on GPT-5.2 with 3000 input tokens.",
    expectedTier: "high_meterline",
  },
  {
    id: "already_lean",
    label: "Already lean pipeline",
    description:
      "We run 25k short email classifications per month on GPT-5 nano (400 input tokens, 50 output tokens) as an overnight batch job.",
    expectedTier: "already_lean",
  },
  {
    id: "multi_provider_stack",
    label: "Multi-provider (Claude + Gemini + Llama)",
    description:
      "We use Claude Sonnet 5.5 for 80k RAG Q&A lookups a month with a huge 3000-token knowledge context, Gemini 3 Pro for 30k nightly document summaries, and Llama 3.3 70B for 150k chat replies.",
    expectedTier: "high_meterline",
  },
  {
    id: "frontier_code_and_fraud",
    label: "Fintech code review + fraud classifier",
    description:
      "Our engineering team runs 60k GPT-5.2 code generation and PR review calls per month (must stay frontier, 3500 input tokens, 700 output tokens) plus 400k real-time fraud classification checks on Claude Sonnet 5.5.",
    expectedTier: "high_meterline",
  },
  {
    id: "short_prefix_below_min",
    label: "Short prompts (<1,024 cache min)",
    description:
      "We process 150k short support chats a month on GPT-5.2 with 300 input tokens and 100 output tokens, repeated 50% system prompt, no batching.",
    expectedTier: "moderate",
  },
];
