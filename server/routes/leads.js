import { Router } from "express";
import { runCostAudit } from "../../shared/engine/costEngine.js";
import { LeadCaptureSchema } from "../../shared/validation/schemas.js";
import { extractClientIp, leadRateLimiter } from "../lib/abuse.js";
import { getPublicReport, saveLead, saveReport } from "../lib/db.js";
import { sendReportEmail } from "../lib/email.js";

const REPORT_ID_PATTERN = /^rpt_[A-Za-z0-9_-]{4,32}$/;
const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function isLocalDefaultBaseUrl(url) {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    const port = process.env.PORT?.trim() || "3001";
    return (
      LOCAL_DEV_HOSTS.has(parsed.hostname) &&
      (parsed.port === "" || parsed.port === port)
    );
  } catch {
    return false;
  }
}

function extractLocalDevOrigin(req) {
  const originHeader = req.headers.origin;
  if (typeof originHeader === "string" && originHeader.trim()) {
    try {
      const parsed = new URL(originHeader.trim());
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        LOCAL_DEV_HOSTS.has(parsed.hostname)
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed Origin header
    }
  }

  const forwardedHost = req.headers["x-forwarded-host"];
  if (typeof forwardedHost === "string" && forwardedHost.trim()) {
    const firstHost = forwardedHost.split(",")[0].trim();
    const rawProto =
      typeof req.headers["x-forwarded-proto"] === "string"
        ? req.headers["x-forwarded-proto"].split(",")[0].trim().toLowerCase()
        : req.protocol;
    const proto = rawProto === "https" ? "https" : "http";
    try {
      const parsed = new URL(`${proto}://${firstHost}`);
      if (LOCAL_DEV_HOSTS.has(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed X-Forwarded-Host header
    }
  }

  return null;
}

export function resolveAppBaseUrl(req) {
  const configured = process.env.APP_BASE_URL?.trim().replace(/\/$/, "") || "";
  const localDevOrigin = extractLocalDevOrigin(req);

  if (localDevOrigin && isLocalDefaultBaseUrl(configured)) {
    return localDevOrigin;
  }

  if (configured) {
    return configured;
  }

  const host = req.get("host");
  if (host) {
    return `${req.protocol}://${host}`;
  }

  return `http://localhost:${process.env.PORT?.trim() || "3001"}`;
}

export function createLeadsRouter() {
  const router = Router();

  router.post("/", async (req, res) => {
    const ip = extractClientIp(req.headers, req.ip);
    const rate = leadRateLimiter.check(`lead:${ip}`);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        message: `Too many requests. Please wait ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const parsed = LeadCaptureSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid lead submission.",
      });
      return;
    }

    const data = parsed.data;

    if (data.website && data.website.trim().length > 0) {
      res.status(200).json({ ok: true, reportId: data.reportId ?? "rpt_ok" });
      return;
    }

    const validReportId =
      data.reportId && REPORT_ID_PATTERN.test(data.reportId)
        ? data.reportId
        : undefined;

    let report = validReportId ? await getPublicReport(validReportId) : null;
    if (!report) {
      const audit = runCostAudit(data.workloadLines);
      report = await saveReport(data.workloadLines, audit, validReportId);
    }

    await saveLead({
      reportId: report.id,
      email: data.email,
      companyName: data.companyName,
      role: data.role,
      monthlySpendBand: data.monthlySpendBand,
      intent: data.intent,
      estimatedMonthlySavings: report.audit.totalWithMeterlineSavingsMonthly,
    });

    const baseUrl = resolveAppBaseUrl(req);
    const reportUrl = `${baseUrl}/r/${report.id}`;

    const emailResult = await sendReportEmail({
      toEmail: data.email,
      reportUrl,
      report,
      audit: report.audit,
      intent: data.intent,
    });

    if (emailResult.status === "failed" && emailResult.error) {
      console.warn(
        `[leads] Email delivery failed via ${emailResult.provider ?? "unknown"}: ${emailResult.error}`
      );
    }

    res.status(201).json({
      ok: true,
      reportId: report.id,
      reportUrl,
      emailStatus: emailResult.status,
      ...(emailResult.provider ? { emailProvider: emailResult.provider } : {}),
      ...(emailResult.providerId ? { emailMessageId: emailResult.providerId } : {}),
      ...(emailResult.previewPath
        ? { emailPreviewPath: emailResult.previewPath }
        : {}),
      ...(emailResult.error ? { emailError: emailResult.error } : {}),
    });
  });

  return router;
}
