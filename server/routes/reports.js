import { Router } from "express";
import { runCostAudit } from "../../shared/engine/costEngine.js";
import { CreateReportSchema } from "../../shared/validation/schemas.js";
import { extractClientIp, leadRateLimiter } from "../lib/abuse.js";
import { getPublicReport, saveReport } from "../lib/db.js";
import { generateAuditPdfBuffer } from "../lib/reportPdf.js";

export function createReportsRouter() {
  const router = Router();

  router.post("/", async (req, res) => {
    const ip = extractClientIp(req.headers, req.ip);
    const rate = leadRateLimiter.check(`rpt:${ip}`);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        message: `Rate limit exceeded. Try again in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const parsed = CreateReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid workload payload.",
      });
      return;
    }

    const audit = runCostAudit(parsed.data.workloadLines);
    const saved = await saveReport(parsed.data.workloadLines, audit);

    res.status(201).json({
      ok: true,
      report: saved,
    });
  });

  router.get("/:id", async (req, res) => {
    const report = await getPublicReport(req.params.id);
    if (!report) {
      res.status(404).json({ ok: false, message: "Report not found." });
      return;
    }

    res.status(200).json({
      ok: true,
      report,
    });
  });

  router.get("/:id/pdf", async (req, res) => {
    const report = await getPublicReport(req.params.id);
    if (!report) {
      res.status(404).json({ ok: false, message: "Report not found." });
      return;
    }

    const pdfBuffer = await generateAuditPdfBuffer(report);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="tokencut-report-${report.id}.pdf"`
    );
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.status(200).send(pdfBuffer);
  });

  return router;
}
