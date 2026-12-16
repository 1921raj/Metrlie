import { ArrowRight, CheckCircle2, Layers, Shield, Zap } from "lucide-react";
import { Card3D } from "./Card3D.jsx";

const MOCKED_SOCIAL_PROOF = [
  {
    quote:
      "We moved our ticket tagger off GPT-4.1 to GPT-5 nano + batching in an afternoon and dropped our monthly OpenAI bill by 71%.",
    author: "Priya N.",
    role: "Head of Platform · Series B SaaS",
    savingsBadge: "-71% Monthly Bill [Mocked]",
  },
  {
    quote:
      "Seeing caching applied AFTER the model downgrade stopped us from pitching inflated fake ROI to our CFO. Cleanest LLM cost audit online.",
    author: "Marcus T.",
    role: "Staff AI Engineer · FinTech",
    savingsBadge: "$4,200/mo Saved [Mocked]",
  },
];

const FAQS = [
  {
    q: "Is my data stored?",
    a: "Your form inputs live locally in your browser's localStorage while you edit. We only store a workload snapshot on our servers if you click 'Create Shareable URL' or enter your email to save a report — and public report URLs strip your email and company name completely.",
  },
  {
    q: "How accurate is this?",
    a: "Every per-token, prompt-caching, and batch rate comes directly from official provider pricing pages (checked Dec 15, 2026). All cost math is 100% deterministic — AI is only used optionally to turn plain English into structured fields before calculation.",
  },
  {
    q: "How do you avoid double-counting savings?",
    a: "We apply levers in strict sequence: (1) Model downgrade first, (2) Prompt caching on the recommended model (not the old expensive one), (3) Batch discount on the post-cache cost, and (4) Smart routing only on the remaining non-batch real-time traffic.",
  },
  {
    q: "What is Meterline's 20% committed capacity?",
    a: "Meterline aggregates committed-use API capacity across providers and runs a smart routing gateway, passing a flat 20% discount off optimized list prices to teams spending $1,000+/mo.",
  },
  {
    q: "Do I have to use the AI text box?",
    a: "No. Click 'Skip AI & enter manually' anytime. The entire cost audit engine works 100% deterministically in your browser with zero LLM calls.",
  },
];

export function LandingSections() {
  return (
    <div className="space-y-14 pt-6">
      {/* How It Works — 3D White Cards */}
      <section id="how-it-works" aria-labelledby="how-heading" className="space-y-5">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
            Why Founders &amp; Staff Engineers Use TokenCut
          </p>
          <h2 id="how-heading" className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-950">
            Defensible AI FinOps math in 30 seconds — zero spreadsheet guesswork.
          </h2>
        </div>

        <div className="perspective-1200 grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card3D className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-lg shadow-slate-200/60">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 mb-4">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-slate-950">
              1. Plain-English or Manual Intake
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Describe your chatbots, RAG pipelines, or nightly batch jobs in one sentence. Review every AI-inferred token count before a single dollar is calculated.
            </p>
          </Card3D>

          <Card3D className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-lg shadow-slate-200/60">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 border border-sky-200 text-sky-600 mb-4">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-slate-950">
              2. Non-Double-Counted Waterfall
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Every lever runs sequentially—Downgrade, Caching, Batching, and Routing—backed by official rate cards and SWE-bench / Artificial Analysis quality tiers.
            </p>
          </Card3D>

          <Card3D className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-lg shadow-slate-200/60">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-600 mb-4">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-slate-950">
              3. Board-Ready Shareable Reports
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Generate a public <code className="text-emerald-700 font-semibold">/r/:id</code> URL with rich Open Graph savings cards to justify optimization sprints in Slack or to finance.
            </p>
          </Card3D>
        </div>
      </section>

      {/* Meterline Committed Capacity & Routing Gateway Spotlight */}
      <section
        id="meterline-spotlight"
        aria-labelledby="meterline-heading"
        className="perspective-1200"
      >
        <Card3D
          maxTilt={3}
          className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-sky-50/70 p-6 sm:p-9 shadow-xl shadow-emerald-100/70"
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Meterline Enterprise Gateway
              </span>
              <h2
                id="meterline-heading"
                className="text-2xl sm:text-3xl font-extrabold text-slate-950"
              >
                Spending $1,000+/month on LLM APIs? Capture an extra flat 20% off.
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                After you right-size models, cache prefixes, and batch async jobs, Meterline pools committed-use capacity across providers and automatically routes easy queries to compact models—without changing your application code.
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs font-medium text-slate-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Flat 20% committed discount on optimized spend
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Automated semantic routing + failover across 7 providers
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Zero multi-vendor billing or key-rotation headaches
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Honest audit: we tell you if your stack is already lean
                </li>
              </ul>
            </div>

            <div className="lg:col-span-4 flex flex-col items-start lg:items-end justify-center gap-3">
              <a
                href="#workload-builder"
                className="btn-3d inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-emerald-500"
              >
                Calculate Your 20% Savings
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <span className="text-[11px] text-slate-500">
                No credit card · No login required
              </span>
            </div>
          </div>
        </Card3D>
      </section>

      {/* Social proof block (explicitly labeled as mocked) */}
      <section aria-labelledby="social-proof-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="social-proof-heading"
            className="text-sm font-bold uppercase tracking-wider text-slate-500"
          >
            What Engineering Teams Catch in 60 Seconds (Mocked Social Proof)
          </h2>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Mocked Examples
          </span>
        </div>
        <div className="perspective-1200 grid grid-cols-1 gap-4 md:grid-cols-2">
          {MOCKED_SOCIAL_PROOF.map((item) => (
            <Card3D
              key={item.author}
              maxTilt={4}
              className="rounded-3xl border border-slate-200 bg-white/95 p-6 text-sm text-slate-700 shadow-lg shadow-slate-200/50"
            >
              <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 mb-3">
                {item.savingsBadge}
              </span>
              <blockquote className="leading-relaxed text-slate-800">
                &ldquo;{item.quote}&rdquo;
              </blockquote>
              <footer className="mt-4 text-xs text-slate-500">
                <strong className="text-slate-900">{item.author}</strong> · {item.role}
              </footer>
            </Card3D>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-heading" className="space-y-4">
        <h2 id="faq-heading" className="text-2xl font-bold text-slate-950">
          Methodology &amp; Frequently Asked Questions
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {FAQS.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-xs hover:border-slate-300 transition-colors"
            >
              <h3 className="text-sm font-bold text-slate-950">{item.q}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
