import { useState } from "react";
import { AlertTriangle, Sparkles, Loader2, ArrowDown } from "lucide-react";
import { WORKLOAD_PRESETS } from "../../../shared/catalog/presets.js";
import { MAX_INTAKE_CHARS } from "../../../shared/validation/schemas.js";
import { parsePlainEnglishIntake } from "../lib/api.js";

export function PlainEnglishIntake({ onParsedLines, onFocusManual }) {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [successNotice, setSuccessNotice] = useState(null);

  async function handleParse(e) {
    e.preventDefault();
    setFallbackNotice(null);
    setSuccessNotice(null);

    if (description.trim().length < 10) {
      setFallbackNotice(
        "Please write at least 10 characters describing your LLM workload, or pick an example above."
      );
      return;
    }

    setLoading(true);
    try {
      const result = await parsePlainEnglishIntake(description);
      if (result.ok && Array.isArray(result.lines)) {
        onParsedLines(result.lines);
        setSuccessNotice(
          `Extracted ${result.lines.length} workload line${result.lines.length === 1 ? "" : "s"} (${result.providerUsed || "AI"}). Review and adjust the highlighted "Inferred" fields below before calculating.`
        );
      } else {
        setFallbackNotice(
          result.message ||
            "AI intake could not parse that description. Use the manual workload builder below."
        );
        onFocusManual?.();
      }
    } catch {
      setFallbackNotice(
        "Network error reaching AI intake. No problem — edit your workload manually below."
      );
      onFocusManual?.();
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="intake-box"
      aria-labelledby="intake-heading"
      className="rounded-3xl border border-slate-200/90 bg-white/95 p-5 sm:p-7 shadow-xl shadow-slate-200/60 backdrop-blur"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2
            id="intake-heading"
            className="text-lg font-bold text-slate-950 flex items-center gap-2"
          >
            <Sparkles className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            Step 1: Describe your LLM workload in plain English
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Don&apos;t know your exact token counts? Describe your setup and we&apos;ll
            fill the form for you to review — or skip straight to the manual editor.
          </p>
        </div>
        <button
          type="button"
          onClick={onFocusManual}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-700 border border-slate-300 bg-slate-50 rounded-lg px-3 py-1.5 cursor-pointer transition-colors"
        >
          Skip AI &amp; enter manually
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <span className="text-xs font-semibold text-slate-500 self-center">
          Try example:
        </span>
        {WORKLOAD_PRESETS.map((ex) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => {
              setDescription(ex.description);
              setFallbackNotice(null);
            }}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 transition-colors cursor-pointer"
          >
            {ex.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleParse} className="space-y-3">
        <div>
          <label htmlFor="workload-description" className="sr-only">
            Describe your LLM workload
          </label>
          <textarea
            id="workload-description"
            rows={3}
            maxLength={MAX_INTAKE_CHARS}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder='e.g. "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."'
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
            <span>
              AI is used only to extract structured fields — all cost math is 100% deterministic code.
            </span>
            <span className="tabular-nums font-medium">
              {description.length}/{MAX_INTAKE_CHARS}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="btn-3d inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Extracting workload...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Extract Workload Lines
              </>
            )}
          </button>
        </div>
      </form>

      {fallbackNotice && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Manual editor ready</p>
            <p className="text-amber-800 text-xs mt-0.5">{fallbackNotice}</p>
          </div>
        </div>
      )}

      {successNotice && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium"
        >
          {successNotice}
        </div>
      )}
    </section>
  );
}
