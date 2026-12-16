/**
 * Automated end-to-end CLI pipeline:
 *   1. Calls /api/intake (Ollama/Gemini/OpenAI) with a plain-English workload description
 *      (falls back cleanly to default structured workload lines if AI intake fails/is disabled).
 *   2. Calls /api/reports to compute deterministic savings and persist a shareable public report.
 *   3. Calls /api/leads to send the audit email via the configured provider (Brevo / Resend / SMTP).
 *   4. Verifies GET /api/reports/:id (PII stripped) and GET /api/og/:id.png.
 */

const BASE_URL = (process.env.APP_CLI_BASE_URL || "http://localhost:5173").replace(/\/$/, "");

function parseArgs(argv) {
  const args = {
    to: "",
    description:
      "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.",
    intent: "save_report",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if ((token === "--to" || token === "-t") && argv[i + 1]) {
      args.to = argv[++i];
    } else if ((token === "--description" || token === "-d") && argv[i + 1]) {
      args.description = argv[++i];
    } else if ((token === "--intent" || token === "-i") && argv[i + 1]) {
      args.intent = argv[++i];
    }
  }

  return args;
}

const FALLBACK_WORKLOAD_LINES = [
  {
    id: "auto_line_1",
    label: "Support Bot (GPT-4-class)",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 40000,
    avgInputTokens: 2800,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "balanced",
    repeatedPrefixPct: 60,
    batchEligiblePct: 10,
  },
  {
    id: "auto_line_2",
    label: "Nightly Ticket Tagging",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 200000,
    avgInputTokens: 500,
    avgOutputTokens: 80,
    taskType: "classification",
    qualityRequirement: "cheapest",
    repeatedPrefixPct: 10,
    batchEligiblePct: 90,
  },
];

async function main() {
  const { to, description, intent } = parseArgs(process.argv.slice(2));
  if (!to || !to.includes("@")) {
    console.error("Usage: node scripts/run-audit-and-email.js --to <email@example.com>");
    process.exit(1);
  }

  console.log(`[1/4] Checking server health at ${BASE_URL}/api/health...`);
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const health = await healthRes.json();
  console.log("Health:", JSON.stringify(health));

  console.log("[2/4] Extracting workload via /api/intake...");
  let workloadLines = FALLBACK_WORKLOAD_LINES;
  try {
    const intakeRes = await fetch(`${BASE_URL}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description }),
    });
    const intake = await intakeRes.json();
    if (intake.ok && Array.isArray(intake.lines) && intake.lines.length > 0) {
      workloadLines = intake.lines;
      console.log(
        `AI intake succeeded (${intake.providerUsed}): extracted ${workloadLines.length} line(s).`
      );
    } else {
      console.log(
        `AI intake fallback (${intake.failureReason || intakeRes.status}): using default workload lines.`
      );
    }
  } catch (err) {
    console.log(
      `AI intake unreachable (${err instanceof Error ? err.message : err}): using default workload lines.`
    );
  }

  console.log("[3/4] Creating deterministic report via /api/reports...");
  const reportRes = await fetch(`${BASE_URL}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workloadLines }),
  });
  const reportData = await reportRes.json();
  if (!reportRes.ok || !reportData.ok) {
    throw new Error(`Report creation failed: ${JSON.stringify(reportData)}`);
  }

  const report = reportData.report;
  console.log(
    `Report ${report.id} created: baseline=$${report.audit.baselineMonthlyCost}/mo -> optimizedList=$${report.audit.optimizedListMonthlyCost}/mo, totalWithMeterlineSavings=$${report.audit.totalWithMeterlineSavingsMonthly}/mo ($${report.audit.totalWithMeterlineSavingsAnnual}/yr)`
  );

  console.log(`[4/4] Sending audit email to ${to} via /api/leads...`);
  const leadRes = await fetch(`${BASE_URL}/api/leads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: BASE_URL,
    },
    body: JSON.stringify({
      reportId: report.id,
      workloadLines,
      email: to,
      companyName: "Automated Audit Run",
      role: "Engineering",
      intent,
    }),
  });
  const leadData = await leadRes.json();
  if (!leadRes.ok || !leadData.ok) {
    throw new Error(`Lead/email send failed: ${JSON.stringify(leadData)}`);
  }

  // Verify public report & OG image
  const ogRes = await fetch(`${BASE_URL}/api/og/${report.id}.png`);
  const ogBytes = new Uint8Array(await ogRes.arrayBuffer());
  const publicRes = await fetch(`${BASE_URL}/api/reports/${report.id}`);
  const publicJson = await publicRes.json();
  const leakedEmail = JSON.stringify(publicJson).includes(to);

  console.log("Result:", JSON.stringify({
    ...leadData,
    ogStatus: ogRes.status,
    ogBytes: ogBytes.length,
    piiStrippedOnPublicReport: !leakedEmail,
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
