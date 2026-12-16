# Metrics & Instrumentation Plan

## North Star Metric
**Weekly Qualified Savings Audited (WQSA) — specifically, the number of completed audits per week with >= $1,000/month in verified savings where the user saves or shares the report.**

**Why this (and NOT Daily Active Users):**
An LLM cost calculator is a *diagnostic utility*, not a daily habit app. An engineer or founder uses TokenCut 2–4 times a year—when their bill spikes, before a board meeting, or when a major new model drops. Optimizing for DAU would incentivize noisy vanity gimmicks. WQSA directly measures whether TokenCut is attracting Meterline's real ICP (teams with meaningful, fixable spend) and delivering an output trustworthy enough to save or circulate internally.

## Three Input Metrics That Drive the North Star
1. **Landing-to-Audit Completion Rate (`% of visitors who run Calculate My Savings`):** Measures friction in the plain-English intake + review flow. If visitors bounce at token estimation, this drops immediately.
2. **Audit-to-Action Rate (`% of completed audits that click Create Shareable URL or Email Report`):** Measures trust in the numbers. Engineers only share a report in `#engineering` or email it to finance if the tier reasoning and non-double-counted math pass scrutiny.
3. **High-Spend ICP Share (`% of audited workloads with baseline spend >= $2,000/mo`):** Measures whether our GTM channels (Show HN, newsletters, MLOps communities) are reaching production teams rather than hobbyists.

## What We Would Instrument First
Before adding complex funnels, we would instrument **four lightweight, privacy-safe server/client events** tied to an anonymous session ID:
1. `intake_submitted` (`method: "ai" | "manual"`, `ai_fallback_reason`) — tells us how often the LLM parser succeeds vs. falls back.
2. `audit_calculated` (`line_count`, `baseline_spend_band`, `savings_tier`) — gives immediate visibility into ICP fit and completion volume.
3. `report_shared_or_saved` (`action: "public_url" | "email_save" | "meterline_call" | "price_alert"`, `savings_tier`) — ties directly to our North Star and conversion funnel.
4. `public_report_viewed` (`report_id`, `referrer_domain`) — measures the viral Slack/X growth loop.

## What Number Would Make Us Change Direction
- **If `Audit-to-Action Rate` is < 8% after 100+ completed audits:** Engineers don't trust the recommendations enough to share them. We would pause GTM expansion and fix transparency (e.g., adding side-by-side live prompt spot-checks or CSV usage import from OpenAI/Anthropic billing exports).
- **If `High-Spend ICP Share` is < 15% after 200 audits:** Our messaging is attracting students/hobbyists instead of $3k+/mo SaaS teams, breaking Meterline's unit economics. We would pivot GTM copy and examples toward multi-workload enterprise stacks and engineering cost-review templates.
