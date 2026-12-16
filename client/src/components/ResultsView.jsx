import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  Copy,
  FileDown,
  Mail,
  PhoneCall,
  Share2,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { TASK_TYPE_LABELS } from "../../../shared/catalog/models.js";
import { apiUrl, createPublicReport, submitLeadCapture } from "../lib/api.js";
import { Card3D } from "./Card3D.jsx";
import { LeverWaterfallChart } from "./LeverWaterfallChart.jsx";

function formatUsd(val) {
  if (val >= 1000) return `$${Math.round(val).toLocaleString("en-US")}`;
  return `$${val.toFixed(2)}`;
}

function tierBadgeStyle(tier) {
  if (tier === "frontier") {
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  if (tier === "capable") {
    return "bg-sky-50 text-sky-700 border-sky-200";
  }
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

export function ResultsView({
  audit,
  workloadLines,
  existingReportId,
  isPublicView = false,
}) {
  const [reportId, setReportId] = useState(existingReportId || null);
  const [shareLoading, setShareLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [shareError, setShareError] = useState(null);
  const [copied, setCopied] = useState(false);

  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [role, setRole] = useState("");
  const [monthlySpendBand, setMonthlySpendBand] = useState("");
  const [websiteHoneypot, setWebsiteHoneypot] = useState("");
  const [leadStatus, setLeadStatus] = useState(null);
  const [leadLoading, setLeadLoading] = useState(false);
  const [leadError, setLeadError] = useState(null);

  const defaultIntent =
    audit.savingsTier === "already_lean"
      ? "price_drop_alert"
      : audit.savingsTier === "high_meterline"
        ? "book_meterline_call"
        : "save_report";

  const [intent, setIntent] = useState(defaultIntent);

  useEffect(() => {
    if (!existingReportId) {
      setReportId(null);
      setLeadStatus(null);
      setShareError(null);
      setLeadError(null);
      setIntent(defaultIntent);
    }
  }, [audit.generatedAtIso, defaultIntent, existingReportId]);

  const shareUrl = reportId
    ? `${window.location.origin}/r/${reportId}`
    : null;

  async function handleGenerateShareLink() {
    setShareLoading(true);
    setShareError(null);
    try {
      const saved = await createPublicReport(workloadLines);
      setReportId(saved.id);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Could not generate public link."
      );
    } finally {
      setShareLoading(false);
    }
  }

  async function handleCopyShareLink() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleDownloadPdf() {
    setPdfLoading(true);
    setShareError(null);
    try {
      let targetId = reportId;
      if (!targetId) {
        const saved = await createPublicReport(workloadLines);
        targetId = saved.id;
        setReportId(targetId);
      }
      const link = document.createElement("a");
      link.href = apiUrl(`/api/reports/${encodeURIComponent(targetId)}/pdf`);
      link.download = `tokencut-report-${targetId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Could not generate PDF report."
      );
    } finally {
      setPdfLoading(false);
    }
  }

  async function handleLeadSubmit(e) {
    e.preventDefault();
    setLeadError(null);
    setLeadLoading(true);
    try {
      const res = await submitLeadCapture({
        reportId: reportId || undefined,
        workloadLines,
        email,
        companyName,
        role,
        monthlySpendBand,
        intent,
        website: websiteHoneypot,
      });
      setReportId(res.reportId);
      setLeadStatus(res);
    } catch (err) {
      setLeadError(
        err instanceof Error ? err.message : "Failed to save report."
      );
    } finally {
      setLeadLoading(false);
    }
  }

  return (
    <section
      id="results-section"
      aria-labelledby="results-heading"
      className="space-y-6 animate-fade-up"
    >
      {/* Headline Numbers */}
      <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/40 to-sky-50/50 p-6 sm:p-8 shadow-xl shadow-slate-200/70">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
              <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
              Deterministic Cost Audit
            </span>
            <h2
              id="results-heading"
              className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950"
            >
              {audit.savingsTier === "already_lean"
                ? "Your LLM stack is already lean"
                : `You can save ${formatUsd(audit.totalListSavingsAnnual)}/yr on list prices (${formatUsd(audit.totalWithMeterlineSavingsAnnual)}/yr with Meterline)`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={pdfLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs hover:border-emerald-500 hover:text-emerald-800 transition-colors cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              {pdfLoading ? "Generating PDF..." : "Download PDF"}
            </button>

            {!isPublicView && (
              <>
                {!shareUrl ? (
                  <button
                    type="button"
                    onClick={handleGenerateShareLink}
                    disabled={shareLoading}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs hover:border-emerald-500 hover:text-emerald-800 transition-colors cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    {shareLoading ? "Creating link..." : "Create Shareable URL"}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs shadow-xs">
                    <a
                      href={`/r/${reportId}`}
                      className="text-emerald-700 font-mono font-semibold hover:underline truncate max-w-[220px]"
                    >
                      /r/{reportId}
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-slate-800 hover:bg-slate-200 cursor-pointer"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {shareError && (
          <p className="mb-4 text-xs text-rose-600">{shareError}</p>
        )}

        <div className="perspective-1200 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card3D className="rounded-2xl border border-slate-200 bg-white p-5 shadow-md shadow-slate-200/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current Monthly Spend
            </p>
            <p className="mt-1 text-3xl font-extrabold text-slate-950 tabular-nums">
              {formatUsd(audit.baselineMonthlyCost)}
              <span className="text-sm font-normal text-slate-500">/mo</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Uncached real-time provider list pricing
            </p>
          </Card3D>

          <Card3D className="rounded-2xl border border-slate-200 bg-white p-5 shadow-md shadow-slate-200/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Optimised Monthly Spend
            </p>
            <p className="mt-1 text-3xl font-extrabold text-emerald-600 tabular-nums">
              {formatUsd(audit.optimizedListMonthlyCost)}
              <span className="text-sm font-normal text-slate-500">/mo</span>
            </p>
            <p className="mt-1 text-xs text-emerald-700 font-medium tabular-nums">
              {audit.savingsPctList}% lower at provider list prices ·{" "}
              <span className="text-amber-700 font-semibold">
                {formatUsd(audit.meterlineMonthlyCost)}/mo with Meterline (-20%)
              </span>
            </p>
          </Card3D>

          <Card3D className="rounded-2xl border border-emerald-300 bg-emerald-50/80 p-5 shadow-md shadow-emerald-200/50">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Total Annual Savings
            </p>
            <p className="mt-1 text-3xl font-extrabold text-emerald-950 tabular-nums">
              {formatUsd(audit.totalWithMeterlineSavingsAnnual)}
              <span className="text-sm font-normal text-emerald-700">/yr</span>
            </p>
            <p className="mt-1 text-xs text-emerald-800 tabular-nums">
              {formatUsd(audit.totalListSavingsAnnual)}/yr DIY +{" "}
              {formatUsd(audit.meterlineCommittedSavingsMonthly * 12)}/yr Meterline
            </p>
          </Card3D>
        </div>

        {/* Threshold-aware callout */}
        {audit.savingsTier === "high_meterline" && (
          <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-amber-900 flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-amber-700" aria-hidden="true" />
                High-Savings Workload Detected (&ge;$1,000/mo)
              </p>
              <p className="text-xs text-amber-900/90 mt-1">
                Meterline&apos;s routing gateway + 20% committed capacity unlocks an extra{" "}
                <strong className="tabular-nums">
                  {formatUsd(audit.meterlineCommittedSavingsMonthly)}/mo
                </strong>{" "}
                on top of list-price optimizations — zero multi-provider key juggling.
              </p>
            </div>
            {!isPublicView && (
              <a
                href="#lead-capture-card"
                onClick={() => setIntent("book_meterline_call")}
                className="shrink-0 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors text-center shadow-sm"
              >
                Book Meterline Review
              </a>
            )}
          </div>
        )}

        {audit.savingsTier === "already_lean" && (
          <div className="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-sky-950 flex items-center gap-2">
                <Bell className="h-4 w-4 text-sky-700" aria-hidden="true" />
                Honestly? Don&apos;t spend engineering hours optimizing this yet.
              </p>
              <p className="text-xs text-sky-900/90 mt-1">
                Your estimated list-price savings are under $50/mo. Your model choice is already efficient — sign up for free price-drop alerts when providers cut rates for your stack.
              </p>
            </div>
            {!isPublicView && (
              <a
                href="#lead-capture-card"
                onClick={() => setIntent("price_drop_alert")}
                className="shrink-0 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-500 transition-colors text-center shadow-sm"
              >
                Notify Me on Price Drops
              </a>
            )}
          </div>
        )}
      </div>

      {/* Visual Lever Breakdown Chart */}
      <LeverWaterfallChart audit={audit} />

      {/* Per-Line Breakdown + Top 3 Model Options */}
      <div className="space-y-5">
        <h3 className="text-lg font-bold text-slate-950">
          Per-Workload Breakdown &amp; Top 3 Model Options
        </h3>

        {audit.lines.map((line) => (
          <article
            key={line.lineId}
            className="rounded-3xl border border-slate-200 bg-white/95 p-5 sm:p-6 space-y-5 shadow-lg shadow-slate-200/50"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-bold text-slate-950">
                    {line.label}
                  </h4>
                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {TASK_TYPE_LABELS[line.taskType]}
                  </span>
                  <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    Quality: {line.qualityRequirement}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {line.requestsPerMonth.toLocaleString("en-US")} req/mo ·{" "}
                  {line.avgInputTokens.toLocaleString("en-US")} in /{" "}
                  {line.avgOutputTokens.toLocaleString("en-US")} out tokens
                </p>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-slate-500">
                    Current ({line.currentModel.name})
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatUsd(line.baselineMonthlyCost)}/mo
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-emerald-700">
                    Recommended ({line.recommendedModel.name})
                  </span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatUsd(line.optimizedListMonthlyCost)}/mo{" "}
                    <span className="text-xs font-normal text-slate-500">
                      (save {formatUsd(line.totalListSavingsMonthly)}/mo)
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-700">{line.recommendationReason}</p>

            {/* Lever notes */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="font-bold text-teal-700 block mb-1">
                  Prompt Caching ({formatUsd(line.cachingSavings)}/mo saved)
                </span>
                <p className="text-slate-600">{line.cachingNote}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="font-bold text-sky-700 block mb-1">
                  Batch / Off-Peak ({formatUsd(line.batchSavings)}/mo saved)
                </span>
                <p className="text-slate-600">{line.batchNote}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="font-bold text-indigo-700 block mb-1">
                  Smart Routing ({formatUsd(line.routingSavings)}/mo saved)
                </span>
                <p className="text-slate-600">{line.routingReasoning}</p>
              </div>
            </div>

            {/* Top 3 Model Options Comparison */}
            <div>
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                Top 3 Model Options for {TASK_TYPE_LABELS[line.taskType]}
              </h5>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Model</th>
                      <th className="px-3.5 py-2.5 font-semibold">Quality Tier</th>
                      <th className="px-3.5 py-2.5 font-semibold">Base Monthly Cost</th>
                      <th className="px-3.5 py-2.5 font-semibold">Trade-off</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {line.topThreeOptions.map((opt) => (
                      <tr key={opt.modelId}>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                          {opt.modelName}
                          <span className="block text-[11px] text-slate-500 font-normal">
                            {opt.providerName}
                          </span>
                          {opt.isRecommended && (
                            <span className="mt-1 inline-block rounded bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              RECOMMENDED
                            </span>
                          )}
                          {opt.isCurrent && !opt.isRecommended && (
                            <span className="mt-1 inline-block rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              CURRENT
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${tierBadgeStyle(opt.taskTier)}`}
                          >
                            {opt.taskTier}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                          <span className="font-bold text-slate-900">
                            {formatUsd(opt.monthlyCost)}/mo
                          </span>
                          {opt.monthlySavingsVsCurrent > 0 && (
                            <span className="block text-[11px] font-semibold text-emerald-700">
                              -{formatUsd(opt.monthlySavingsVsCurrent)}/mo
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 min-w-[220px]">
                          {opt.tradeoffNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Post-results Lead Capture & Email Save */}
      {!isPublicView && (
        <div
          id="lead-capture-card"
          className="rounded-3xl border border-slate-200 bg-white/95 p-6 sm:p-7 shadow-xl shadow-slate-200/60"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                <Mail className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                {intent === "price_drop_alert"
                  ? "Get notified when model prices drop for your stack"
                  : intent === "book_meterline_call"
                    ? "Save your report & book a 15-min Meterline capacity review"
                    : "Save & email this cost audit"}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                We&apos;ll send your permanent report link. Public share links automatically strip your email and company name.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              No spam · Unsubscribe anytime
            </span>
          </div>

          {leadStatus ? (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-2">
              <p className="font-semibold">
                Report saved! Your permanent shareable link is ready:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/r/${leadStatus.reportId}`}
                  className="font-mono text-xs font-semibold text-emerald-700 underline break-all"
                >
                  {leadStatus.reportUrl}
                </a>
              </div>
              <p className="text-xs text-emerald-800">
                {leadStatus.emailStatus === "sent"
                  ? "We also emailed a copy to your inbox."
                  : leadStatus.emailStatus === "preview_saved_local"
                    ? `Report saved locally, but no real email was sent because RESEND_API_KEY and SMTP_HOST are blank in .env. Preview saved to ${leadStatus.emailPreviewPath || ".data/emails/"}.`
                    : leadStatus.emailStatus === "failed"
                      ? `Report saved to database, though email delivery failed: ${leadStatus.emailError || "check your Resend or SMTP credentials in .env"}.`
                      : "Report saved to database (email delivery skipped because no RESEND_API_KEY or SMTP_HOST is configured)."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="space-y-4">
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={websiteHoneypot}
                onChange={(e) => setWebsiteHoneypot(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="lead-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Work Email *
                  </label>
                  <input
                    id="lead-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lead-company"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Company (optional)
                  </label>
                  <input
                    id="lead-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme AI"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lead-role"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Role (optional)
                  </label>
                  <input
                    id="lead-role"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="VP Eng / Staff SWE"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lead-spend"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Monthly LLM Spend (optional)
                  </label>
                  <select
                    id="lead-spend"
                    value={monthlySpendBand}
                    onChange={(e) => setMonthlySpendBand(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  >
                    <option value="">Select spend band</option>
                    <option value="under_100">Under $100/mo</option>
                    <option value="100_to_1000">$100 – $1,000/mo</option>
                    <option value="1000_to_5000">$1,000 – $5,000/mo</option>
                    <option value="5000_to_25000">$5,000 – $25,000/mo</option>
                    <option value="over_25000">$25,000+/mo</option>
                  </select>
                </div>
              </div>

              {leadError && (
                <p role="alert" className="text-xs text-rose-600 font-medium">
                  {leadError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={leadLoading}
                  className="btn-3d rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                >
                  {leadLoading
                    ? "Saving report..."
                    : intent === "price_drop_alert"
                      ? "Enable Price-Drop Alerts"
                      : intent === "book_meterline_call"
                        ? "Email Report & Request Meterline Call"
                        : "Email Me This Report"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
