import fs from "fs/promises";
import net from "net";
import os from "os";
import path from "path";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCostAudit } from "../shared/engine/costEngine.js";
import { getPublicReport } from "../server/lib/db.js";
import {
  buildReportEmailContent,
  escapeHtml,
  resolveFromEmail,
  sendReportEmail,
} from "../server/lib/email.js";
import { createLeadsRouter, resolveAppBaseUrl } from "../server/routes/leads.js";

const SAMPLE_WORKLOAD_LINES = [
  {
    id: "line_email_test",
    label: "Customer Support Bot",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 40000,
    avgInputTokens: 2800,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "balanced",
    repeatedPrefixPct: 60,
    batchEligiblePct: 10,
  },
];

const SAMPLE_AUDIT = runCostAudit(SAMPLE_WORKLOAD_LINES);

const ENV_KEYS = [
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "BREVO_API_KEY",
  "BREVO_FROM_EMAIL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_STARTTLS",
  "SMTP_USER",
  "SMTP_PASS",
  "SMTP_FROM_EMAIL",
  "EMAIL_PROVIDER",
  "EMAIL_PREVIEW_DIR",
  "EMAIL_LOCAL_PREVIEW",
  "APP_BASE_URL",
  "PORT",
  "DATABASE_URL",
];

let savedEnv = {};
let tempDirs = [];

function clearEmailEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

async function makeTempDir(prefix) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function startMockSmtpServer({ rejectAuth = false } = {}) {
  const received = [];
  const server = net.createServer((socket) => {
    let buffer = "";
    let inData = false;
    let dataLines = [];
    const session = { commands: [], mailFrom: "", rcptTo: "", rawData: "" };

    socket.write("220 mock.smtp.local ESMTP MockSMTP\r\n");

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let idx;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).replace(/\r$/, "");
        buffer = buffer.slice(idx + 1);

        if (inData) {
          if (line === ".") {
            inData = false;
            session.rawData = dataLines.join("\r\n");
            received.push(session);
            socket.write("250 2.0.0 OK queued\r\n");
          } else {
            dataLines.push(line.startsWith("..") ? line.slice(1) : line);
          }
          continue;
        }

        session.commands.push(line);
        const upper = line.toUpperCase();

        if (upper.startsWith("EHLO")) {
          socket.write("250-mock.smtp.local\r\n250 AUTH PLAIN LOGIN\r\n");
        } else if (upper.startsWith("AUTH PLAIN")) {
          if (rejectAuth) {
            socket.write("535 5.7.8 Authentication credentials invalid\r\n");
          } else {
            socket.write("235 2.7.0 Authentication successful\r\n");
          }
        } else if (upper.startsWith("MAIL FROM:")) {
          session.mailFrom = line.slice("MAIL FROM:".length).trim();
          socket.write("250 2.1.0 OK\r\n");
        } else if (upper.startsWith("RCPT TO:")) {
          session.rcptTo = line.slice("RCPT TO:".length).trim();
          socket.write("250 2.1.5 OK\r\n");
        } else if (upper === "DATA") {
          inData = true;
          dataLines = [];
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (upper === "QUIT") {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        port: addr.port,
        received,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
  clearEmailEnv();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearEmailEnv();
  for (const [key, val] of Object.entries(savedEnv)) {
    if (val !== undefined) process.env[key] = val;
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("Email Settings & Sender Resolution", () => {
  it("falls back to onboarding@resend.dev when RESEND_FROM_EMAIL is missing, blank, or invalid", () => {
    expect(resolveFromEmail()).toBe(
      "TokenCut by Meterline <onboarding@resend.dev>"
    );

    process.env.RESEND_FROM_EMAIL = "   ";
    expect(resolveFromEmail()).toBe(
      "TokenCut by Meterline <onboarding@resend.dev>"
    );

    process.env.RESEND_FROM_EMAIL = "invalid-sender-without-at";
    expect(resolveFromEmail()).toBe(
      "TokenCut by Meterline <onboarding@resend.dev>"
    );
  });

  it("strips header-injection newlines and uses valid custom from addresses", () => {
    process.env.RESEND_FROM_EMAIL =
      "TokenCut <reports@updates.meterline.dev>\r\nBcc: attacker@evil.com";
    expect(resolveFromEmail()).toBe(
      "TokenCut <reports@updates.meterline.dev> Bcc: attacker@evil.com"
    );

    process.env.RESEND_FROM_EMAIL =
      "TokenCut Team <reports@updates.meterline.dev>";
    process.env.SMTP_FROM_EMAIL = "SMTP Relay <relay@tokencut.local>";
    expect(resolveFromEmail(false)).toBe(
      "TokenCut Team <reports@updates.meterline.dev>"
    );
    expect(resolveFromEmail(true)).toBe("SMTP Relay <relay@tokencut.local>");
  });
});

describe("Email Content Rendering & HTML Escaping", () => {
  it("renders distinct subject and body sections for all 3 intents", () => {
    const saveContent = buildReportEmailContent({
      toEmail: "dev@acme.ai",
      reportUrl: "http://localhost:5173/r/rpt_abc123",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });
    expect(saveContent.subject).toContain("Your TokenCut LLM Cost Audit: Save");
    expect(saveContent.html).toContain("Your LLM Cost Audit is Ready");
    expect(saveContent.html).not.toContain("within 1 business day");
    expect(saveContent.html).not.toContain("Price-drop alerts are enabled");

    const callContent = buildReportEmailContent({
      toEmail: "vp@acme.ai",
      reportUrl: "http://localhost:5173/r/rpt_abc123",
      audit: SAMPLE_AUDIT,
      intent: "book_meterline_call",
    });
    expect(callContent.subject).toContain("TokenCut Audit & Meterline Review");
    expect(callContent.html).toContain("Meterline Review");
    expect(callContent.html).toContain("within 1 business day");

    const alertContent = buildReportEmailContent({
      toEmail: "ops@acme.ai",
      reportUrl: "http://localhost:5173/r/rpt_abc123",
      audit: SAMPLE_AUDIT,
      intent: "price_drop_alert",
    });
    expect(alertContent.subject).toBe(
      "TokenCut: Price-drop alerts enabled for your LLM stack"
    );
    expect(alertContent.html).toContain("Price-Drop Alerts Active");
    expect(alertContent.html).toContain("Price-drop alerts are enabled");
  });

  it("escapes HTML/attribute characters in reportUrl and user inputs, and neutralizes javascript: URLs", () => {
    expect(escapeHtml(`"<script>alert(1)</script>'&`)).toBe(
      "&quot;&lt;script&gt;alert(1)&lt;/script&gt;&#39;&amp;"
    );

    const injectedUrl =
      'https://tokencut.dev/r/rpt_123?q="><script>alert(1)</script>&x=1';
    const content = buildReportEmailContent({
      toEmail: 'user+"<script>alert(1)</script>"@acme.ai',
      reportUrl: injectedUrl,
      audit: SAMPLE_AUDIT,
      intent: "price_drop_alert",
    });

    expect(content.html).not.toContain("<script>");
    expect(content.html).not.toContain('?q=">');
    expect(content.html).toContain("%22%3E%3Cscript%3Ealert(1)%3C/script%3E");
    expect(content.html).toContain("&amp;x=1");
    expect(content.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    const jsProtocol = buildReportEmailContent({
      toEmail: "user@acme.ai",
      reportUrl: "javascript:alert(document.cookie)",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });
    expect(jsProtocol.safeUrl).toBe("#");
    expect(jsProtocol.html).not.toContain("javascript:");
    expect(jsProtocol.html).toContain('href="#"');
  });
});

describe("Resend Delivery & Error Handling", () => {
  it("sends via Resend API on 200 OK and returns providerId", async () => {
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.RESEND_FROM_EMAIL = "TokenCut <onboarding@resend.dev>";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_resend_001" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await sendReportEmail({
      toEmail: "founder@startup.dev",
      reportUrl: "https://tokencut.dev/r/rpt_xyz",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });

    expect(res).toEqual({
      sent: true,
      status: "sent",
      provider: "resend",
      providerId: "email_resend_001",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test_123");
    const body = JSON.parse(init.body);
    expect(body.from).toBe("TokenCut <onboarding@resend.dev>");
    expect(body.to).toEqual(["founder@startup.dev"]);
    expect(body.html).toContain("https://tokencut.dev/r/rpt_xyz");
    expect(body.text).toContain("https://tokencut.dev/r/rpt_xyz");
  });

  it("handles Resend 422 and 500 HTTP errors gracefully without throwing", async () => {
    process.env.RESEND_API_KEY = "re_test_123";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        text: async () => '{"message":"Domain not verified"}',
      })
    );
    const res422 = await sendReportEmail({
      toEmail: "founder@startup.dev",
      reportUrl: "https://tokencut.dev/r/rpt_xyz",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });
    expect(res422.sent).toBe(false);
    expect(res422.status).toBe("failed");
    expect(res422.provider).toBe("resend");
    expect(res422.error).toContain("Resend HTTP 422");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Internal Server Error",
      })
    );
    const res500 = await sendReportEmail({
      toEmail: "founder@startup.dev",
      reportUrl: "https://tokencut.dev/r/rpt_xyz",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });
    expect(res500.sent).toBe(false);
    expect(res500.status).toBe("failed");
    expect(res500.error).toContain("Resend HTTP 500");
  });

  it("sends via Brevo REST API on 201 OK when BREVO_API_KEY is configured", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-123";
    process.env.BREVO_FROM_EMAIL = "TokenCut <sender@example.com>";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ messageId: "<brevo-msg-1@brevo.com>" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await sendReportEmail({
      toEmail: "founder@example.com",
      reportUrl: "http://localhost:5173/r/rpt_brevo",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });

    expect(res.sent).toBe(true);
    expect(res.status).toBe("sent");
    expect(res.provider).toBe("brevo");
    expect(res.providerId).toBe("<brevo-msg-1@brevo.com>");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.brevo.com/v3/smtp/email",
      expect.objectContaining({ method: "POST" })
    );
    const [, brevoInit] = fetchMock.mock.calls[0];
    const brevoBody = JSON.parse(brevoInit.body);
    expect(brevoBody.attachment).toHaveLength(1);
    expect(brevoBody.attachment[0].name).toBe("tokencut-report-audit.pdf");
    expect(
      Buffer.from(brevoBody.attachment[0].content, "base64")
        .subarray(0, 5)
        .toString("ascii")
    ).toBe("%PDF-");
  });
});

describe("Local Preview Outbox & Optional SMTP", () => {
  it("saves clean HTML and JSON previews locally when RESEND_API_KEY and SMTP_HOST are blank", async () => {
    const previewDir = await makeTempDir("tokencut-email-preview-");
    process.env.EMAIL_PREVIEW_DIR = previewDir;

    const res = await sendReportEmail({
      toEmail: "local@dev.test",
      reportUrl: "http://localhost:5173/r/rpt_local1",
      audit: SAMPLE_AUDIT,
      intent: "book_meterline_call",
    });

    expect(res.sent).toBe(false);
    expect(res.status).toBe("preview_saved_local");
    expect(res.provider).toBe("local_preview");
    expect(res.previewPath).toContain(previewDir);
    expect(res.previewPath.endsWith(".html")).toBe(true);

    const html = await fs.readFile(res.previewPath, "utf8");
    expect(html).toContain("http://localhost:5173/r/rpt_local1");
    expect(html).toContain("within 1 business day");

    const meta = JSON.parse(await fs.readFile(res.previewJsonPath, "utf8"));
    expect(meta.to).toBe("local@dev.test");
    expect(meta.intent).toBe("book_meterline_call");
    expect(meta.reportUrl).toBe("http://localhost:5173/r/rpt_local1");
  });

  it("returns skipped_missing_api_key when EMAIL_LOCAL_PREVIEW=false", async () => {
    process.env.EMAIL_LOCAL_PREVIEW = "false";

    const res = await sendReportEmail({
      toEmail: "local@dev.test",
      reportUrl: "http://localhost:5173/r/rpt_local1",
      audit: SAMPLE_AUDIT,
      intent: "save_report",
    });

    expect(res).toEqual({
      sent: false,
      status: "skipped_missing_api_key",
    });
  });

  it("sends email over optional SMTP when SMTP_HOST is configured", async () => {
    const smtp = await startMockSmtpServer();
    try {
      process.env.SMTP_HOST = "127.0.0.1";
      process.env.SMTP_PORT = String(smtp.port);
      process.env.SMTP_SECURE = "false";
      process.env.SMTP_STARTTLS = "false";
      process.env.SMTP_USER = "smtp-user";
      process.env.SMTP_PASS = "smtp-pass";
      process.env.SMTP_FROM_EMAIL = "TokenCut <mailer@tokencut.local>";

      const res = await sendReportEmail({
        toEmail: "cto@company.io",
        reportUrl: "https://tokencut.dev/r/rpt_smtp1",
        audit: SAMPLE_AUDIT,
        intent: "price_drop_alert",
      });

      expect(res.sent).toBe(true);
      expect(res.status).toBe("sent");
      expect(res.provider).toBe("smtp");
      expect(smtp.received).toHaveLength(1);
      expect(smtp.received[0].mailFrom).toBe("<mailer@tokencut.local>");
      expect(smtp.received[0].rcptTo).toBe("<cto@company.io>");
      expect(smtp.received[0].rawData).toContain(
        "Subject: TokenCut: Price-drop alerts enabled for your LLM stack"
      );
      expect(smtp.received[0].rawData).toContain(
        "https://tokencut.dev/r/rpt_smtp1"
      );
    } finally {
      await smtp.close();
    }
  });

  it("returns failed status on SMTP auth failure without throwing", async () => {
    const smtp = await startMockSmtpServer({ rejectAuth: true });
    try {
      process.env.SMTP_HOST = "127.0.0.1";
      process.env.SMTP_PORT = String(smtp.port);
      process.env.SMTP_USER = "bad-user";
      process.env.SMTP_PASS = "bad-pass";

      const res = await sendReportEmail({
        toEmail: "cto@company.io",
        reportUrl: "https://tokencut.dev/r/rpt_smtp2",
        audit: SAMPLE_AUDIT,
        intent: "save_report",
      });

      expect(res.sent).toBe(false);
      expect(res.status).toBe("failed");
      expect(res.provider).toBe("smtp");
      expect(res.error).toContain("535");
    } finally {
      await smtp.close();
    }
  });
});

describe("Leads Base URL Resolution & POST /api/leads E2E", () => {
  it("prefers Vite dev origin over default local APP_BASE_URL, while respecting custom APP_BASE_URL and rejecting untrusted origins", () => {
    process.env.PORT = "3001";
    process.env.APP_BASE_URL = "http://localhost:3001";

    const viteReq = {
      protocol: "http",
      headers: { origin: "http://localhost:5173" },
      get: () => "localhost:3001",
    };
    expect(resolveAppBaseUrl(viteReq)).toBe("http://localhost:5173");

    const forwardedViteReq = {
      protocol: "http",
      headers: { "x-forwarded-host": "localhost:5173" },
      get: () => "localhost:3001",
    };
    expect(resolveAppBaseUrl(forwardedViteReq)).toBe("http://localhost:5173");

    const spoofedOriginReq = {
      protocol: "http",
      headers: { origin: "https://evil.example.com" },
      get: () => "localhost:3001",
    };
    expect(resolveAppBaseUrl(spoofedOriginReq)).toBe("http://localhost:3001");

    process.env.APP_BASE_URL = "https://tokencut.meterline.dev/";
    expect(resolveAppBaseUrl(viteReq)).toBe("https://tokencut.meterline.dev");
  });

  it("saves report, stores lead, writes local email preview, and never leaks PII in getPublicReport", async () => {
    const tempDbDir = await makeTempDir("tokencut-leads-db-");
    process.env.TOKENCUT_LOCAL_DB_PATH = path.join(tempDbDir, "db.json");

    const previewDir = await makeTempDir("tokencut-leads-e2e-");
    process.env.EMAIL_PREVIEW_DIR = previewDir;
    process.env.APP_BASE_URL = "http://localhost:3001";

    const app = express();
    app.use(express.json());
    app.use("/api/leads", createLeadsRouter());

    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
      const { port } = server.address();
      const response = await fetch(`http://127.0.0.1:${port}/api/leads`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({
          workloadLines: SAMPLE_WORKLOAD_LINES,
          email: "secret.lead@privatecorp.com",
          companyName: "Secret Private Corp",
          role: "VP Engineering",
          monthlySpendBand: "5000_to_25000",
          intent: "book_meterline_call",
        }),
      });

      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.reportId).toMatch(/^rpt_/);
      expect(body.reportUrl).toBe(`http://localhost:5173/r/${body.reportId}`);
      expect(body.emailStatus).toBe("preview_saved_local");
      expect(body.emailPreviewPath).toContain(previewDir);

      const previewHtml = await fs.readFile(body.emailPreviewPath, "utf8");
      expect(previewHtml).toContain(
        `http://localhost:5173/r/${body.reportId}`
      );

      const publicReport = await getPublicReport(body.reportId);
      expect(publicReport).not.toBeNull();
      expect(publicReport.id).toBe(body.reportId);
      const serializedPublic = JSON.stringify(publicReport);
      expect(serializedPublic).not.toContain("secret.lead@privatecorp.com");
      expect(serializedPublic).not.toContain("Secret Private Corp");
      expect(serializedPublic).not.toContain("VP Engineering");
    } finally {
      delete process.env.TOKENCUT_LOCAL_DB_PATH;
      await new Promise((done) => server.close(done));
    }
  });
});
