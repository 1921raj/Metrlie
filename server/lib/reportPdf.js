import PDFDocument from "pdfkit";
import { TASK_TYPE_LABELS } from "../../shared/catalog/models.js";

function formatUsd(val) {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  if (safe >= 1000) return `$${Math.round(safe).toLocaleString("en-US")}`;
  return `$${safe.toFixed(2)}`;
}

/**
 * Generates a formatted PDF buffer for an audit report.
 * Contains zero PII (only models, volumes, costs, and optimization levers).
 */
export function generateAuditPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 48,
      info: {
        Title: `TokenCut Cost Audit ${report.id || ""}`.trim(),
        Author: "TokenCut by Meterline",
        Subject: "Deterministic LLM API Cost Audit",
      },
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const audit = report.audit || {};
    const leverTotals = audit.leverTotals || {};
    const lines = Array.isArray(audit.lines) ? audit.lines : [];

    // Header
    doc
      .fillColor("#059669")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("TOKENCUT BY METERLINE");
    doc
      .moveDown(0.2)
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(22)
      .text("LLM API Cost Audit Report");

    doc
      .moveDown(0.2)
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(10)
      .text(
        `Report ID: ${report.id || "draft"}   |   Generated: ${
          report.createdAtIso
            ? new Date(report.createdAtIso).toUTCString()
            : new Date().toUTCString()
        }`
      );

    doc.moveDown(1);

    // Summary Box
    const boxY = doc.y;
    doc
      .save()
      .roundedRect(48, boxY, 516, 86, 8)
      .fillAndStroke("#ecfdf5", "#a7f3d0")
      .restore();

    doc
      .fillColor("#065f46")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("CURRENT MONTHLY SPEND", 66, boxY + 14)
      .text("OPTIMISED LIST SPEND", 236, boxY + 14)
      .text("TOTAL ANNUAL SAVINGS", 406, boxY + 14);

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(18)
      .text(`${formatUsd(audit.baselineMonthlyCost)}/mo`, 66, boxY + 32)
      .fillColor("#059669")
      .text(`${formatUsd(audit.optimizedListMonthlyCost)}/mo`, 236, boxY + 32)
      .fillColor("#064e3b")
      .text(
        `${formatUsd(audit.totalWithMeterlineSavingsAnnual)}/yr`,
        406,
        boxY + 32
      );

    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(9)
      .text("Uncached list prices", 66, boxY + 58)
      .text(
        `${audit.savingsPctList || 0}% saved (${formatUsd(audit.meterlineMonthlyCost)}/mo w/ Meterline)`,
        236,
        boxY + 58
      )
      .text(
        `${formatUsd(audit.totalListSavingsAnnual)}/yr DIY + Meterline -20%`,
        406,
        boxY + 58
      );

    doc.y = boxY + 104;

    // Sequential Lever Breakdown
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text("Sequential Savings Breakdown by Lever (Zero Double-Counting)", 48);
    doc.moveDown(0.4);

    const levers = [
      ["1. Model Downgrade", leverTotals.downgrade],
      ["2. Prompt Caching", leverTotals.caching],
      ["3. Batch / Off-Peak Pricing", leverTotals.batch],
      ["4. Smart Routing", leverTotals.routing],
      ["5. Meterline Committed Capacity (-20%)", leverTotals.meterlineCommitted],
    ];

    for (const [label, amount] of levers) {
      doc
        .fillColor("#334155")
        .font("Helvetica")
        .fontSize(10)
        .text(`${label}: `, { continued: true })
        .font("Helvetica-Bold")
        .fillColor("#0f172a")
        .text(`${formatUsd(amount)}/mo`);
    }

    doc.moveDown(1);

    // Per-Workload Breakdown
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text("Per-Workload Breakdown");
    doc.moveDown(0.5);

    for (const line of lines) {
      if (doc.y > 640) {
        doc.addPage();
      }
      const taskLabel = TASK_TYPE_LABELS[line.taskType] || line.taskType;
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(`${line.label} (${taskLabel} · ${line.qualityRequirement})`);

      doc
        .fillColor("#475569")
        .font("Helvetica")
        .fontSize(9.5)
        .text(
          `${Number(line.requestsPerMonth || 0).toLocaleString("en-US")} req/mo · ${line.avgInputTokens} in / ${line.avgOutputTokens} out tokens`
        );

      doc
        .fillColor("#059669")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(
          `${line.currentModel?.name || "Current"} (${formatUsd(line.baselineMonthlyCost)}/mo)  ->  ${line.recommendedModel?.name || "Recommended"} (${formatUsd(line.optimizedListMonthlyCost)}/mo)  |  Save ${formatUsd(line.totalListSavingsMonthly)}/mo`
        );

      if (line.recommendationReason) {
        doc
          .fillColor("#334155")
          .font("Helvetica")
          .fontSize(9.5)
          .text(line.recommendationReason);
      }

      if (Array.isArray(line.topThreeOptions) && line.topThreeOptions.length > 0) {
        doc
          .moveDown(0.25)
          .fillColor("#64748b")
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text("Top Model Options:");
        for (const opt of line.topThreeOptions) {
          const tag = opt.isRecommended
            ? " [RECOMMENDED]"
            : opt.isCurrent
              ? " [CURRENT]"
              : "";
          doc
            .fillColor("#334155")
            .font("Helvetica")
            .fontSize(8.5)
            .text(
              `  - ${opt.modelName} (${opt.providerName}) | Tier: ${opt.taskTier} | ${formatUsd(opt.monthlyCost)}/mo${tag}`
            );
        }
      }

      doc.moveDown(0.8);
    }

    // Footer
    doc
      .moveDown(0.5)
      .fillColor("#94a3b8")
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        "Generated by TokenCut by Meterline. All pricing rates trace to official provider documentation; public reports strip email and company details."
      );

    doc.end();
  });
}
