import express from "express";
import fs from "fs/promises";
import path from "path";
import { loadLocalEnv } from "./lib/env.js";
import { createIntakeRouter } from "./routes/intake.js";
import { createLeadsRouter } from "./routes/leads.js";
import { createOgRouter } from "./routes/og.js";
import { createReportsRouter } from "./routes/reports.js";
import {
  getPublicReport,
  getRetentionDays,
  purgeExpiredContent,
} from "./lib/db.js";
import { resolveActiveIntakeProvider } from "./lib/intakeLlm.js";
import { WORKLOAD_PRESETS } from "../shared/catalog/presets.js";

loadLocalEnv();

const PORT = Number(process.env.PORT || 3001);
const CLIENT_DIST_DIR = path.resolve(process.cwd(), "dist", "client");

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildMetaTags({ title, description, imageUrl, pageUrl }) {
  const t = escapeHtmlAttr(title);
  const d = escapeHtmlAttr(description);
  const img = escapeHtmlAttr(imageUrl);
  const url = escapeHtmlAttr(pageUrl);
  return `
    <title>${t}</title>
    <meta name="description" content="${d}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:url" content="${url}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${img}" />`;
}

export async function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "64kb" }));

  // Optional CORS for split frontend hosting (e.g., Vercel frontend -> Render/Docker backend)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedRaw = process.env.CORS_ALLOWED_ORIGINS?.trim();
    if (origin && allowedRaw) {
      const allowedList = allowedRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const isAllowed =
        allowedList.includes("*") ||
        allowedList.includes(origin) ||
        (allowedList.includes("*.vercel.app") &&
          /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin));
      if (isAllowed) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      }
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    const activeProvider = resolveActiveIntakeProvider();
    res.status(200).json({
      ok: true,
      service: "tokencut-api",
      aiEnabled: Boolean(activeProvider),
      intakeProvider: activeProvider,
      databaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
      dataRetentionDays: getRetentionDays(),
    });
  });

  app.get("/api/presets", (_req, res) => {
    res.status(200).json({
      ok: true,
      presets: WORKLOAD_PRESETS,
    });
  });

  app.use("/api/intake", createIntakeRouter());
  app.use("/api/reports", createReportsRouter());
  app.use("/api/leads", createLeadsRouter());
  app.use("/api/og", createOgRouter());

  let distExists = false;
  try {
    await fs.access(path.join(CLIENT_DIST_DIR, "index.html"));
    distExists = true;
  } catch {
    distExists = false;
  }

  if (distExists) {
    app.use(
      express.static(CLIENT_DIST_DIR, {
        index: false,
        maxAge: "1h",
      })
    );

    app.get("/r/:id", async (req, res) => {
      const indexHtml = await fs.readFile(
        path.join(CLIENT_DIST_DIR, "index.html"),
        "utf8"
      );
      const baseUrl =
        process.env.APP_BASE_URL?.replace(/\/$/, "") ||
        `${req.protocol}://${req.get("host")}`;
      const report = await getPublicReport(req.params.id);

      const title = report
        ? report.audit.savingsTier === "already_lean"
          ? "TokenCut Audit: Stack Already Lean"
          : `TokenCut Audit: Save $${Math.round(report.audit.totalWithMeterlineSavingsMonthly).toLocaleString("en-US")}/mo ($${Math.round(report.audit.totalWithMeterlineSavingsAnnual).toLocaleString("en-US")}/yr)`
        : "TokenCut by Meterline — LLM Cost Audit";

      const description = report
        ? `Current spend $${Math.round(report.audit.baselineMonthlyCost).toLocaleString("en-US")}/mo -> Optimised $${Math.round(report.audit.meterlineMonthlyCost).toLocaleString("en-US")}/mo across ${report.audit.lines.length} workload(s).`
        : "See where your LLM API budget is leaking across models, caching, batching, and routing.";

      const meta = buildMetaTags({
        title,
        description,
        imageUrl: `${baseUrl}/api/og/${encodeURIComponent(req.params.id)}.png`,
        pageUrl: `${baseUrl}/r/${encodeURIComponent(req.params.id)}`,
      });

      const hydrated = indexHtml
        .replace(/<meta\s+name="description"[^>]*>/i, "")
        .replace(/<title>[\s\S]*?<\/title>/i, meta);
      res.status(200).type("html").send(hydrated);
    });

    app.get("/{*splat}", async (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST_DIR, "index.html"));
    });
  }

  return app;
}

const RETENTION_SWEEP_MS = 6 * 60 * 60 * 1000;

export function startRetentionScheduler() {
  const runSweep = async () => {
    try {
      const summary = await purgeExpiredContent();
      const totalDeleted =
        summary.deletedReports +
        summary.deletedLeads +
        summary.deletedDailyUsage +
        summary.deletedEmailPreviews;
      if (totalDeleted > 0) {
        console.log(
          `[retention] Purged expired content (> ${summary.retentionDays}d): ${JSON.stringify(summary)}`
        );
      }
    } catch (err) {
      console.error(
        `[retention] Purge failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  void runSweep();
  const timer = setInterval(runSweep, RETENTION_SWEEP_MS);
  timer.unref?.();
  return timer;
}

if (process.env.NODE_ENV !== "test") {
  createApp().then((app) => {
    const server = app.listen(PORT, () => {
      console.log(
        `TokenCut Node.js server listening on http://localhost:${PORT} (data retention: ${getRetentionDays()}d)`
      );
      startRetentionScheduler();
    });
    server.requestTimeout = 135000;
  });
}
