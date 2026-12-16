function formatUsd(val) {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  if (safe >= 1000) return `$${Math.round(safe).toLocaleString("en-US")}`;
  return `$${safe.toFixed(2)}`;
}

function formatPct(amount, baseline) {
  if (!baseline || baseline <= 0 || amount <= 0) return "0.0%";
  const pct = (amount / baseline) * 100;
  if (pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

function summarizeZeroReason(audit, key) {
  const lines = Array.isArray(audit.lines) ? audit.lines : [];
  if (lines.length === 0) return null;
  if (key === "caching") return lines[0].cachingNote;
  if (key === "batch") return lines[0].batchNote;
  if (key === "routing") return lines[0].routingReasoning;
  if (key === "downgrade") {
    return "Current model is already the lowest-cost option for your quality bar.";
  }
  return null;
}

export function LeverWaterfallChart({ audit }) {
  const {
    leverTotals,
    baselineMonthlyCost,
    totalWithMeterlineSavingsMonthly,
    meterlineMonthlyCost,
  } = audit;

  const levers = [
    {
      key: "downgrade",
      label: "1. Model Downgrade",
      desc: "Cheapest model meeting your task quality bar",
      amount: leverTotals.downgrade,
      color: "bg-emerald-500",
    },
    {
      key: "caching",
      label: "2. Prompt Caching",
      desc: "Applied to the recommended model's repeated prefix",
      amount: leverTotals.caching,
      color: "bg-teal-500",
    },
    {
      key: "batch",
      label: "3. Batch / Off-Peak",
      desc: "Applied to batch-eligible traffic on post-cache cost",
      amount: leverTotals.batch,
      color: "bg-sky-500",
    },
    {
      key: "routing",
      label: "4. Smart Routing",
      desc: "Routes easy real-time share to a small model",
      amount: leverTotals.routing,
      color: "bg-indigo-500",
    },
    {
      key: "meterline",
      label: "5. Meterline Committed (20%)",
      desc: "Flat 20% discount on top of optimized list spend",
      amount: leverTotals.meterlineCommitted,
      color: "bg-amber-500",
    },
  ];

  const remainingPct =
    baselineMonthlyCost > 0
      ? Math.max(0, (meterlineMonthlyCost / baselineMonthlyCost) * 100)
      : 0;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white/95 p-5 sm:p-6 shadow-lg shadow-slate-200/50 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-950">
            Savings Breakdown by Optimization Lever
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Applied sequentially so no dollar is double-counted (downgrade → caching → batch → routing → Meterline 20%).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
            Baseline: {formatUsd(baselineMonthlyCost)}/mo
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
            Saved: {formatUsd(totalWithMeterlineSavingsMonthly)}/mo (
            {formatPct(totalWithMeterlineSavingsMonthly, baselineMonthlyCost)})
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-900">
            Final Spend: {formatUsd(meterlineMonthlyCost)}/mo (
            {formatPct(meterlineMonthlyCost, baselineMonthlyCost)})
          </span>
        </div>
      </div>

      {/* Combined 100% Proportional Waterfall Strip */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span>Full Baseline Reconciliation (100% of {formatUsd(baselineMonthlyCost)}/mo)</span>
          <span className="tabular-nums">
            Savings + Final Spend = {formatUsd(baselineMonthlyCost)}/mo
          </span>
        </div>
        <div
          className="flex h-4 w-full overflow-hidden rounded-full border border-slate-200 bg-slate-100"
          role="img"
          aria-label={`Proportional savings breakdown out of ${formatUsd(baselineMonthlyCost)} per month`}
        >
          {levers.map((lever) => {
            const pct =
              baselineMonthlyCost > 0
                ? (lever.amount / baselineMonthlyCost) * 100
                : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={lever.key}
                title={`${lever.label}: ${formatUsd(lever.amount)}/mo (${formatPct(lever.amount, baselineMonthlyCost)})`}
                className={`${lever.color} h-full transition-all duration-700`}
                style={{ width: `${pct}%` }}
              />
            );
          })}
          {remainingPct > 0 && (
            <div
              title={`Remaining Final Spend: ${formatUsd(meterlineMonthlyCost)}/mo (${formatPct(meterlineMonthlyCost, baselineMonthlyCost)})`}
              className="bg-slate-300 h-full transition-all duration-700"
              style={{ width: `${remainingPct}%` }}
            />
          )}
        </div>
      </div>

      {/* Individual Lever Bars (scaled directly to baselineMonthlyCost so widths match %) */}
      <div className="space-y-3.5" role="list" aria-label="Savings by lever">
        {levers.map((lever) => {
          const rawPct =
            baselineMonthlyCost > 0
              ? (lever.amount / baselineMonthlyCost) * 100
              : 0;
          const widthPct =
            lever.amount > 0 ? Math.min(100, Math.max(0.8, rawPct)) : 0;
          const zeroReason =
            lever.amount === 0 ? summarizeZeroReason(audit, lever.key) : null;

          return (
            <div key={lever.key} role="listitem" className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800">
                    {lever.label}
                  </span>
                  <span className="hidden sm:inline text-slate-500 ml-2">
                    — {zeroReason || lever.desc}
                  </span>
                </div>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatUsd(lever.amount)}/mo{" "}
                  <span className="text-slate-500 font-normal">
                    ({formatPct(lever.amount, baselineMonthlyCost)})
                  </span>
                </span>
              </div>
              {zeroReason && (
                <p className="sm:hidden text-[11px] text-slate-500">
                  {zeroReason}
                </p>
              )}
              <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200 shadow-inner">
                <div
                  className={`bar-shimmer h-full rounded-full ${lever.color} shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)] transition-all duration-700`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}

        {/* Remaining Final Spend row so numbers sum 100% to baseline */}
        <div role="listitem" className="space-y-1 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-slate-700">
                6. Remaining Monthly Spend (with Meterline)
              </span>
              <span className="hidden sm:inline text-slate-500 ml-2">
                — Final monthly bill after all 5 levers
              </span>
            </div>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatUsd(meterlineMonthlyCost)}/mo{" "}
              <span className="text-slate-500 font-normal">
                ({formatPct(meterlineMonthlyCost, baselineMonthlyCost)})
              </span>
            </span>
          </div>
          <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200 shadow-inner">
            <div
              className="h-full rounded-full bg-slate-400 transition-all duration-700"
              style={{ width: `${Math.min(100, remainingPct)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
