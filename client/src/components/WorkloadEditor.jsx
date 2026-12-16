import { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Calculator,
  Info,
  Braces,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from "lucide-react";
import {
  MODEL_BY_ID,
  MODELS,
  PROVIDERS,
  TASK_TYPE_LABELS,
} from "../../../shared/catalog/models.js";
import { MAX_WORKLOAD_LINES } from "../../../shared/validation/schemas.js";

const PROVIDER_ORDER = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "together",
  "groq",
];

const QUALITY_OPTIONS = [
  { value: "frontier", label: "Must stay frontier" },
  { value: "balanced", label: "Good enough is fine" },
  { value: "cheapest", label: "Cheapest that works" },
];

function InferredBadge({ show }) {
  if (!show) return null;
  return (
    <span
      title="This value was estimated by AI intake — verify before calculating"
      className="ml-1.5 inline-flex items-center rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800"
    >
      Inferred
    </span>
  );
}

export function WorkloadEditor({
  lines,
  onChangeLines,
  onCalculate,
  hasPendingReview,
}) {
  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  useEffect(() => {
    if (hasPendingReview) {
      setShowJsonPanel(true);
    }
  }, [hasPendingReview]);

  const computeEnginePayload = {
    workloadLines: lines.map((line) => {
      const model = MODEL_BY_ID[line.currentModelId];
      const monthlyInputMTok = Number(
        (((line.requestsPerMonth || 0) * (line.avgInputTokens || 0)) / 1_000_000).toFixed(4)
      );
      const monthlyOutputMTok = Number(
        (((line.requestsPerMonth || 0) * (line.avgOutputTokens || 0)) / 1_000_000).toFixed(4)
      );
      return {
        id: line.id,
        label: line.label,
        currentModelId: line.currentModelId,
        requestsPerMonth: line.requestsPerMonth,
        avgInputTokens: line.avgInputTokens,
        avgOutputTokens: line.avgOutputTokens,
        taskType: line.taskType,
        qualityRequirement: line.qualityRequirement,
        repeatedPrefixPct: line.repeatedPrefixPct,
        batchEligiblePct: line.batchEligiblePct,
        inferredFields: line.inferredFields || [],
        derivedComputeVars: {
          monthlyInputMTok,
          monthlyOutputMTok,
          cachedPrefixTokensPerReq: Math.round(
            ((line.avgInputTokens || 0) * (line.repeatedPrefixPct || 0)) / 100
          ),
          batchShare: Number(((line.batchEligiblePct || 0) / 100).toFixed(2)),
          currentRatesUsdPer1M: model
            ? {
                input: model.inputPer1M,
                output: model.outputPer1M,
                cachedRead: model.cachedInputReadPer1M,
                batchDiscount: model.batchDiscount,
              }
            : null,
        },
      };
    }),
  };

  const formattedComputeJson = JSON.stringify(computeEnginePayload, null, 2);

  async function handleCopyJson() {
    await navigator.clipboard.writeText(formattedComputeJson);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  }
  function updateLine(index, patch) {
    const next = lines.map((line, i) => {
      if (i !== index) return line;
      const updatedKeys = Object.keys(patch);
      const remainingInferred = (line.inferredFields || []).filter(
        (f) => !updatedKeys.includes(f)
      );
      return { ...line, ...patch, inferredFields: remainingInferred };
    });
    onChangeLines(next);
  }

  function addLine() {
    if (lines.length >= MAX_WORKLOAD_LINES) return;
    onChangeLines([
      ...lines,
      {
        id: `line_${Date.now()}`,
        label: `Workload #${lines.length + 1}`,
        currentModelId: "openai/gpt-5.2",
        requestsPerMonth: 50000,
        avgInputTokens: 1500,
        avgOutputTokens: 350,
        taskType: "chat",
        qualityRequirement: "balanced",
        repeatedPrefixPct: 40,
        batchEligiblePct: 10,
        inferredFields: [],
      },
    ]);
  }

  function removeLine(index) {
    if (lines.length <= 1) return;
    onChangeLines(lines.filter((_, i) => i !== index));
  }

  const anyInferred = lines.some(
    (l) => Array.isArray(l.inferredFields) && l.inferredFields.length > 0
  );

  return (
    <section
      id="workload-builder"
      aria-labelledby="builder-heading"
      className="rounded-3xl border border-slate-200/90 bg-white/95 p-5 sm:p-7 shadow-xl shadow-slate-200/60 backdrop-blur"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 id="builder-heading" className="text-lg font-bold text-slate-950">
            Step 2: Review &amp; customize your workload lines
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Your inputs persist automatically across reloads. Add separate lines for chat, batch jobs, or coding agents.
          </p>
        </div>

        <button
          type="button"
          onClick={addLine}
          disabled={lines.length >= MAX_WORKLOAD_LINES}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Workload Line ({lines.length}/{MAX_WORKLOAD_LINES})
        </button>
      </div>

      {(anyInferred || hasPendingReview) && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-sky-600" aria-hidden="true" />
          <span>
            Fields marked <strong className="text-amber-800">INFERRED</strong> were estimated from your plain-English description. Confirm or adjust them, then click <strong>Calculate My Savings</strong>.
          </span>
        </div>
      )}

      <div className="space-y-5">
        {lines.map((line, idx) => {
          const inf = new Set(line.inferredFields || []);
          return (
            <div
              key={line.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex-1 min-w-[200px]">
                  <label
                    htmlFor={`label-${line.id}`}
                    className="block text-xs font-semibold text-slate-600 mb-1"
                  >
                    Workload name
                  </label>
                  <input
                    id={`label-${line.id}`}
                    type="text"
                    value={line.label}
                    onChange={(e) => updateLine(idx, { label: e.target.value })}
                    className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    aria-label={`Remove workload ${line.label}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label
                    htmlFor={`model-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Current Provider &amp; Model
                    <InferredBadge show={inf.has("currentModelId")} />
                  </label>
                  <select
                    id={`model-${line.id}`}
                    value={line.currentModelId}
                    onChange={(e) =>
                      updateLine(idx, { currentModelId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {PROVIDER_ORDER.map((providerId) => {
                      const provider = PROVIDERS[providerId];
                      const models = MODELS.filter(
                        (m) => m.provider === providerId
                      );
                      return (
                        <optgroup key={providerId} label={provider.name}>
                          {models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} (${m.inputPer1M}/1M in · ${m.outputPer1M}/1M out)
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`task-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Task Type
                    <InferredBadge show={inf.has("taskType")} />
                  </label>
                  <select
                    id={`task-${line.id}`}
                    value={line.taskType}
                    onChange={(e) =>
                      updateLine(idx, { taskType: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {Object.entries(TASK_TYPE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`quality-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Quality Requirement
                    <InferredBadge show={inf.has("qualityRequirement")} />
                  </label>
                  <select
                    id={`quality-${line.id}`}
                    value={line.qualityRequirement}
                    onChange={(e) =>
                      updateLine(idx, { qualityRequirement: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {QUALITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`req-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Requests / Month
                    <InferredBadge show={inf.has("requestsPerMonth")} />
                  </label>
                  <input
                    id={`req-${line.id}`}
                    type="number"
                    min={1}
                    max={1000000000}
                    value={line.requestsPerMonth}
                    onChange={(e) =>
                      updateLine(idx, {
                        requestsPerMonth: Math.max(1, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`in-tok-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Avg Input Tokens / Req
                    <InferredBadge show={inf.has("avgInputTokens")} />
                  </label>
                  <input
                    id={`in-tok-${line.id}`}
                    type="number"
                    min={1}
                    max={2000000}
                    value={line.avgInputTokens}
                    onChange={(e) =>
                      updateLine(idx, {
                        avgInputTokens: Math.max(1, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`out-tok-${line.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Avg Output Tokens / Req
                    <InferredBadge show={inf.has("avgOutputTokens")} />
                  </label>
                  <input
                    id={`out-tok-${line.id}`}
                    type="number"
                    min={1}
                    max={500000}
                    value={line.avgOutputTokens}
                    onChange={(e) =>
                      updateLine(idx, {
                        avgOutputTokens: Math.max(1, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <label htmlFor={`prefix-${line.id}`}>
                      Repeated Prefix Share (system prompt / shared docs)
                      <InferredBadge show={inf.has("repeatedPrefixPct")} />
                    </label>
                    <span className="tabular-nums font-bold text-emerald-700">
                      {line.repeatedPrefixPct}%
                    </span>
                  </div>
                  <input
                    id={`prefix-${line.id}`}
                    type="range"
                    min={0}
                    max={95}
                    step={5}
                    value={line.repeatedPrefixPct}
                    onChange={(e) =>
                      updateLine(idx, {
                        repeatedPrefixPct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <label htmlFor={`batch-${line.id}`}>
                      Can Wait Up to 24h (Batch-eligible)
                      <InferredBadge show={inf.has("batchEligiblePct")} />
                    </label>
                    <span className="tabular-nums font-bold text-emerald-700">
                      {line.batchEligiblePct}%
                    </span>
                  </div>
                  <input
                    id={`batch-${line.id}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={line.batchEligiblePct}
                    onChange={(e) =>
                      updateLine(idx, {
                        batchEligiblePct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compute Engine JSON Variables Inspector */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden shadow-inner">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-900 border-b border-slate-800">
          <button
            type="button"
            onClick={() => setShowJsonPanel((v) => !v)}
            aria-expanded={showJsonPanel}
            className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
          >
            <Braces className="h-4 w-4" aria-hidden="true" />
            Compute Engine Input JSON Variables (runCostAudit)
            {showJsonPanel ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-500/60 cursor-pointer"
          >
            {copiedJson ? (
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            {copiedJson ? "Copied JSON" : "Copy JSON"}
          </button>
        </div>

        {showJsonPanel && (
          <pre
            aria-label="Compute engine JSON variables"
            className="max-h-80 overflow-auto p-4 text-[11px] leading-relaxed font-mono text-emerald-200"
          >
            {formattedComputeJson}
          </pre>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
        <p className="text-xs text-slate-500">
          Zero login required. Email is only optional after you view your breakdown.
        </p>
        <button
          type="button"
          onClick={onCalculate}
          className="btn-3d inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
        >
          <Calculator className="h-4 w-4" aria-hidden="true" />
          Calculate My Savings
        </button>
      </div>
    </section>
  );
}
