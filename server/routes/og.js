import fs from "fs";
import { Router } from "express";
import { Resvg } from "@resvg/resvg-js";
import { getPublicReport } from "../lib/db.js";

const OG_FONT_CANDIDATES = [
  "C:/Windows/Fonts/arial.ttf",
  "C:/Windows/Fonts/arialbd.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
].filter((p) => fs.existsSync(p));

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatMoneyCompact(val) {
  if (val >= 1000) return `$${Math.round(val).toLocaleString("en-US")}`;
  return `$${val.toFixed(0)}`;
}

export function buildOgSvg({
  monthlySavings,
  annualSavings,
  baselineMonthly,
  optimizedMonthly,
  savingsPct,
  lineCount,
  isAlreadyLean,
}) {
  const headline = isAlreadyLean
    ? "Stack Audited: Already Lean"
    : `Save ${formatMoneyCompact(monthlySavings)}/mo`;
  const subline = isAlreadyLean
    ? "Less than $50/mo in list-price waste found"
    : `${formatMoneyCompact(annualSavings)}/yr potential savings (${savingsPct}% reduction)`;

  const currentStr = formatMoneyCompact(baselineMonthly);
  const optStr = formatMoneyCompact(optimizedMonthly);

  return `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090d16"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="534" rx="28" fill="#111827" stroke="#1e293b" stroke-width="2"/>

  <rect x="88" y="92" width="276" height="40" rx="20" fill="#064e3b" stroke="#059669" stroke-width="1.5"/>
  <text x="226" y="118" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="#6ee7b7" text-anchor="middle">
    TOKENCUT BY METERLINE
  </text>

  <text x="88" y="232" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="76" font-weight="800" fill="url(#accent)">
    ${escapeXml(headline)}
  </text>

  <text x="88" y="294" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="30" font-weight="500" fill="#cbd5e1">
    ${escapeXml(subline)}
  </text>

  <rect x="88" y="352" width="320" height="132" rx="18" fill="#0f172a" stroke="#1e293b" stroke-width="1.5"/>
  <text x="116" y="396" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="600" fill="#94a3b8">
    CURRENT SPEND
  </text>
  <text x="116" y="452" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="44" font-weight="700" fill="#f8fafc">
    ${escapeXml(currentStr)}/mo
  </text>

  <rect x="440" y="352" width="340" height="132" rx="18" fill="#052e2b" stroke="#0d9488" stroke-width="1.5"/>
  <text x="468" y="396" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="600" fill="#5eead4">
    OPTIMISED (+METERLINE)
  </text>
  <text x="468" y="452" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="44" font-weight="700" fill="#34d399">
    ${escapeXml(optStr)}/mo
  </text>

  <rect x="812" y="352" width="300" height="132" rx="18" fill="#0f172a" stroke="#1e293b" stroke-width="1.5"/>
  <text x="840" y="396" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="18" font-weight="600" fill="#94a3b8">
    WORKLOADS AUDITED
  </text>
  <text x="840" y="452" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="44" font-weight="700" fill="#f8fafc">
    ${lineCount} ${lineCount === 1 ? "line" : "lines"}
  </text>

  <text x="88" y="544" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="500" fill="#64748b">
    Deterministic LLM Cost Audit • Downgrade • Caching • Batch • Routing
  </text>
</svg>`.trim();
}

export function createOgRouter() {
  const router = Router();

  router.get("/:id", async (req, res) => {
    const rawId = req.params.id.replace(/\.png$/i, "");
    const report = await getPublicReport(rawId);

    const svg = report
      ? buildOgSvg({
          monthlySavings: report.audit.totalWithMeterlineSavingsMonthly,
          annualSavings: report.audit.totalWithMeterlineSavingsAnnual,
          baselineMonthly: report.audit.baselineMonthlyCost,
          optimizedMonthly: report.audit.meterlineMonthlyCost,
          savingsPct: report.audit.savingsPctWithMeterline,
          lineCount: report.audit.lines.length,
          isAlreadyLean: report.audit.savingsTier === "already_lean",
        })
      : buildOgSvg({
          monthlySavings: 1840,
          annualSavings: 22080,
          baselineMonthly: 2950,
          optimizedMonthly: 1110,
          savingsPct: 62,
          lineCount: 2,
          isAlreadyLean: false,
        });

    try {
      const fontOpts =
        OG_FONT_CANDIDATES.length > 0
          ? {
              loadSystemFonts: false,
              fontFiles: OG_FONT_CANDIDATES,
              defaultFontFamily: "Arial",
            }
          : { loadSystemFonts: true };
      const resvg = new Resvg(svg, {
        fitTo: { mode: "width", value: 1200 },
        font: fontOpts,
      });
      const pngBuffer = resvg.render().asPng();
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.status(200).send(pngBuffer);
    } catch {
      res.setHeader("Content-Type", "image/svg+xml");
      res.status(200).send(svg);
    }
  });

  return router;
}
