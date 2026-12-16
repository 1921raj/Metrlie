import { useEffect, useState } from "react";
import { Lock, Loader2 } from "lucide-react";
import { fetchPublicReport } from "../lib/api.js";
import { ResultsView } from "./ResultsView.jsx";

export function PublicReportPage({ reportId, onNewAudit }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicReport(reportId)
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load report."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportId]);

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-600 gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
        <p className="text-sm font-medium">Loading shared cost audit...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-950">Report not found</h1>
        <p className="text-sm text-slate-600">
          {error || "This report link may have expired or does not exist."}
        </p>
        <button
          type="button"
          onClick={onNewAudit}
          className="btn-3d rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
        >
          Run a New LLM Cost Audit
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 text-xs text-slate-700 shadow-xs">
        <span className="inline-flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Public shareable report (<span className="font-mono font-semibold">{report.id}</span>) — email and company name are stripped.
        </span>
        <span className="text-slate-500">
          Audited {new Date(report.createdAtIso).toLocaleDateString()}
        </span>
      </div>

      <ResultsView
        audit={report.audit}
        workloadLines={report.workloadLines}
        existingReportId={report.id}
        isPublicView={true}
      />
    </div>
  );
}
