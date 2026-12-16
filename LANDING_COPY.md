# Landing Page Copy (`TokenCut by Meterline`)

## Hero Section
- **Hero Headline (9 words):**
  `Stop paying frontier prices for routine LLM calls.`
- **Subheadline (25 words):**
  `Audit your AI bill in 30 seconds across 7 providers—model downgrades, prompt caching, batching, and routing—with zero login required.`
- **Primary CTA Copy:**
  `Audit My Stack` (Intake action: `Extract Workload Lines` / Calculator action: `Calculate My Savings`)

## Social Proof Block (Mocked — explicitly labeled)
> *[Mocked social proof — labeled as mocked in UI and copy]*
>
> 1. *"We moved our ticket tagger off GPT-4.1 to GPT-5 nano + batching in an afternoon and dropped our monthly OpenAI bill by 71%."* — Priya N., Head of Platform (Series B SaaS) [Mocked example]
> 2. *"Seeing caching applied AFTER the model downgrade stopped us from pitching inflated fake ROI to our CFO."* — Marcus T., Staff AI Engineer [Mocked example]

## FAQ (5 Real Questions)

1. **Is my data stored?**
   Your form inputs live locally in your browser's `localStorage` while you edit. We only store a workload snapshot on our servers if you click "Create Shareable URL" or enter your email to save a report—and public report URLs strip your email and company name completely.

2. **How accurate is this?**
   Every per-token, prompt-caching, and batch rate comes directly from official provider pricing pages (checked Dec 15, 2026). All cost math is 100% deterministic JavaScript—AI is only used optionally to turn plain English into structured fields for your review before calculation.

3. **How do you avoid double-counting savings?**
   We apply levers in strict sequence: (1) Model downgrade first, (2) Prompt caching on the recommended model (not the old expensive one), (3) Batch discount on the post-cache cost, and (4) Smart routing only on the remaining non-batch real-time traffic.

4. **What is Meterline's 20% committed capacity?**
   Meterline aggregates committed-use API capacity across providers and runs a smart routing gateway, passing a flat 20% discount off optimized list prices to teams spending $1,000+/mo.

5. **Do I have to use the AI text box?**
   No. Click "Skip AI & enter manually" anytime. The entire cost audit engine works 100% deterministically in your browser with zero LLM calls.
