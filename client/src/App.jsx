import { useEffect, useState } from "react";
import { runCostAudit } from "../../shared/engine/costEngine.js";
import { Hero3DScene } from "./components/Hero3DScene.jsx";
import { LandingSections } from "./components/LandingSections.jsx";
import { Navbar } from "./components/Navbar.jsx";
import { PlainEnglishIntake } from "./components/PlainEnglishIntake.jsx";
import { PublicReportPage } from "./components/PublicReportPage.jsx";
import { ResultsView } from "./components/ResultsView.jsx";
import { WorkloadEditor } from "./components/WorkloadEditor.jsx";

const STORAGE_KEY = "tokencut_workload_v1";
const THEME_STORAGE_KEY = "tokencut_white_theme_v1";

const DEFAULT_LINES = [
  {
    id: "line_default_1",
    label: "Customer support chatbot",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 40000,
    avgInputTokens: 2400,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "balanced",
    repeatedPrefixPct: 60,
    batchEligiblePct: 0,
    inferredFields: [],
  },
  {
    id: "line_default_2",
    label: "Nightly ticket tagging",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 200000,
    avgInputTokens: 600,
    avgOutputTokens: 80,
    taskType: "classification",
    qualityRequirement: "cheapest",
    repeatedPrefixPct: 20,
    batchEligiblePct: 100,
    inferredFields: [],
  },
];

function loadSavedWorkload() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LINES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LINES;
}

function getReportIdFromPath() {
  const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

function loadSavedTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "white" || saved === "soft-slate") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "white";
}

export function App() {
  const [publicReportId, setPublicReportId] = useState(getReportIdFromPath);
  const [workloadLines, setWorkloadLines] = useState(loadSavedWorkload);
  const [hasPendingReview, setHasPendingReview] = useState(false);
  const [auditResult, setAuditResult] = useState(null);
  const [bgTheme, setBgTheme] = useState(loadSavedTheme);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, bgTheme);
    } catch {
      // ignore storage errors
    }
  }, [bgTheme]);

  useEffect(() => {
    const onPopState = () => setPublicReportId(getReportIdFromPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workloadLines));
    } catch {
      // ignore quota errors
    }
  }, [workloadLines]);

  function handleParsedLines(newLines) {
    setWorkloadLines(newLines);
    setHasPendingReview(true);
    setAuditResult(null);
    document
      .getElementById("workload-builder")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function handleCalculate() {
    setHasPendingReview(false);
    const result = runCostAudit(workloadLines);
    setAuditResult(result);
    setTimeout(() => {
      document
        .getElementById("results-section")
        ?.scrollIntoView({ behavior: "smooth" });
    }, 50);
  }

  function handleNewAudit() {
    window.history.pushState({}, "", "/");
    setPublicReportId(null);
  }

  return (
    <div
      className={`theme-${bgTheme} aurora-backdrop relative min-h-screen flex flex-col text-slate-900 overflow-x-clip`}
    >
      {/* Layered light 3D depth background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="perspective-floor-grid absolute inset-x-0 top-0 h-[520px] opacity-90" />
        <div className="animate-float-slow absolute -top-24 -left-24 h-96 w-96 rounded-full bg-emerald-400/12 blur-3xl" />
        <div
          className="animate-float-slow absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-sky-400/12 blur-3xl"
          style={{ animationDelay: "2s" }}
        />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          isPublicReport={Boolean(publicReportId)}
          onNewAudit={handleNewAudit}
          theme={bgTheme}
          onChangeTheme={setBgTheme}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12 space-y-8">
          {publicReportId ? (
            <PublicReportPage
              reportId={publicReportId}
              onNewAudit={handleNewAudit}
            />
          ) : (
            <>
              {/* 3D Entrepreneurial Marketing Hero */}
              <section className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-5 animate-fade-up">
                  <p className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-xs">
                    Free LLM FinOps Audit · Zero Login · 7 Providers
                  </p>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 leading-[1.08]">
                    Stop paying frontier prices for{" "}
                    <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 bg-clip-text text-transparent">
                      routine LLM calls.
                    </span>
                  </h1>
                  <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                    Audit your AI bill in 30 seconds across 7 providers—model downgrades, prompt caching, batching, and routing—with zero login required.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#intake-box"
                      className="btn-3d inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500"
                    >
                      Audit My Stack Free
                    </a>
                    <button
                      type="button"
                      onClick={handleCalculate}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-xs hover:border-emerald-500 hover:text-emerald-800 transition-colors cursor-pointer"
                    >
                      Run Live Sample Stack
                    </button>
                  </div>

                  {/* Trust KPIs + Supported Providers Strip */}
                  <div className="grid grid-cols-3 gap-3 pt-2 max-w-lg">
                    <div className="rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 shadow-xs">
                      <p className="text-lg font-extrabold text-slate-950 tabular-nums">30s</p>
                      <p className="text-[11px] text-slate-500">Time to full audit</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 shadow-xs">
                      <p className="text-lg font-extrabold text-emerald-600 tabular-nums">22</p>
                      <p className="text-[11px] text-slate-500">Benchmarked models</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 shadow-xs">
                      <p className="text-lg font-extrabold text-sky-600 tabular-nums">0%</p>
                      <p className="text-[11px] text-slate-500">Double-counting</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700 mr-1">Pricing indexed:</span>
                    {["OpenAI", "Anthropic", "Google Gemini", "Mistral", "DeepSeek", "Together AI", "Groq"].map((p) => (
                      <span
                        key={p}
                        className="rounded-md border border-slate-200 bg-white/90 px-2 py-0.5 font-medium text-slate-700 shadow-2xs"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-5 animate-fade-up" style={{ animationDelay: "120ms" }}>
                  <Hero3DScene />
                </div>
              </section>

              {/* Step 1: Plain-English Intake */}
              <PlainEnglishIntake
                onParsedLines={handleParsedLines}
                onFocusManual={() =>
                  document
                    .getElementById("workload-builder")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              />

              {/* Step 2: Review / Manual Workload Editor */}
              <WorkloadEditor
                lines={workloadLines}
                onChangeLines={(next) => {
                  setWorkloadLines(next);
                  if (auditResult) {
                    setAuditResult(runCostAudit(next));
                  }
                }}
                onCalculate={handleCalculate}
                hasPendingReview={hasPendingReview}
              />

              {/* Step 3: Results */}
              {auditResult && (
                <ResultsView
                  audit={auditResult}
                  workloadLines={workloadLines}
                />
              )}

              {/* Marketing & FAQ */}
              <LandingSections />
            </>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white/80 backdrop-blur py-6 text-center text-xs text-slate-500">
          <p>
            TokenCut by Meterline · Published provider pricing checked Dec 15, 2026 · Built with React &amp; Node.js
          </p>
        </footer>
      </div>
    </div>
  );
}
export default App;
