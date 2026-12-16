import crypto from "crypto";
import fs from "fs/promises";
import net from "net";
import path from "path";
import tls from "tls";
import { generateAuditPdfBuffer } from "./reportPdf.js";

const DEFAULT_FROM_EMAIL = "TokenCut by Meterline <onboarding@resend.dev>";

function formatUsd(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `$${Math.round(safe).toLocaleString("en-US")}`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderValue(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

export function sanitizeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl ?? "").trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "#";
    }
    return parsed.toString();
  } catch {
    return "#";
  }
}

export function extractEmailAddress(headerValue) {
  const cleaned = sanitizeHeaderValue(headerValue);
  const angleMatch = cleaned.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1];
  const bareMatch = cleaned.match(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/);
  if (bareMatch) return bareMatch[0];
  return null;
}

export function resolveFromEmail(preferSmtp = false) {
  const candidates = preferSmtp
    ? [process.env.SMTP_FROM_EMAIL, process.env.RESEND_FROM_EMAIL]
    : [process.env.RESEND_FROM_EMAIL, process.env.SMTP_FROM_EMAIL];

  for (const raw of candidates) {
    const cleaned = sanitizeHeaderValue(raw);
    if (cleaned && extractEmailAddress(cleaned)) {
      return cleaned;
    }
  }
  return DEFAULT_FROM_EMAIL;
}

export function buildReportEmailContent({ toEmail, reportUrl, audit, intent }) {
  const safeAudit = audit ?? {};
  const listMonthly = formatUsd(safeAudit.totalListSavingsMonthly);
  const annualWithMeterline = formatUsd(
    safeAudit.totalWithMeterlineSavingsAnnual
  );
  const currentMonthly = formatUsd(safeAudit.baselineMonthlyCost);
  const optimizedMonthly = formatUsd(safeAudit.optimizedListMonthlyCost);
  const safeUrl = sanitizeHttpUrl(reportUrl);
  const escapedUrl = escapeHtml(safeUrl);
  const escapedToEmail = escapeHtml(sanitizeHeaderValue(toEmail));
  const lineCount = Array.isArray(safeAudit.lines)
    ? safeAudit.lines.length
    : 0;

  let subject;
  let heading;
  let intentCalloutHtml = "";
  let intentCalloutText = "";

  if (intent === "price_drop_alert") {
    subject = "TokenCut: Price-drop alerts enabled for your LLM stack";
    heading = "Price-Drop Alerts Active for Your Stack";
    intentCalloutHtml = `<p style="margin: 20px 0 0; padding: 12px; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; color: #0c4a6e; font-size: 14px;">
      Price-drop alerts are enabled for ${escapedToEmail || "your inbox"}. We&apos;ll notify you when providers lower list rates for the models in your stack.
    </p>`;
    intentCalloutText =
      "\nPrice-drop alerts are enabled. We will notify you when providers lower list rates for the models in your stack.\n";
  } else if (intent === "book_meterline_call") {
    subject = `TokenCut Audit & Meterline Review: Save ${listMonthly}/mo (${annualWithMeterline}/yr with Meterline)`;
    heading = "Your LLM Cost Audit & Meterline Review";
    intentCalloutHtml = `<p style="margin: 20px 0 0; padding: 12px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; color: #065f46; font-size: 14px;">
      Our routing &amp; committed-capacity team received your request and will reach out within 1 business day.
    </p>`;
    intentCalloutText =
      "\nOur routing & committed-capacity team received your request and will reach out within 1 business day.\n";
  } else {
    subject = `Your TokenCut LLM Cost Audit: Save ${listMonthly}/mo (${annualWithMeterline}/yr with Meterline)`;
    heading = "Your LLM Cost Audit is Ready";
  }

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; line-height: 1.5;">
      <div style="padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #059669; margin: 0 0 8px;">
          TokenCut by Meterline
        </p>
        <h1 style="font-size: 22px; margin: 0 0 12px;">${escapeHtml(heading)}</h1>
        <p style="margin: 0 0 16px; color: #334155;">
          Workload lines audited: <strong>${lineCount}</strong><br/>
          Current monthly spend: <strong>${escapeHtml(currentMonthly)}/mo</strong><br/>
          Optimised list-price spend: <strong>${escapeHtml(optimizedMonthly)}/mo</strong> (save <strong>${escapeHtml(listMonthly)}/mo</strong>)<br/>
          With Meterline 20% committed capacity: <strong>${escapeHtml(annualWithMeterline)}/yr</strong> total savings
        </p>
        <a href="${escapedUrl}" style="display: inline-block; padding: 12px 20px; background: #0f172a; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600;">
          View &amp; Share Your Report
        </a>
        ${intentCalloutHtml}
        <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
          Public link (email &amp; company stripped): <a href="${escapedUrl}">${escapedUrl}</a>
        </p>
      </div>
    </div>
  `.trim();

  const text = [
    "TokenCut by Meterline",
    heading,
    "",
    `Workload lines audited: ${lineCount}`,
    `Current monthly spend: ${currentMonthly}/mo`,
    `Optimised list-price spend: ${optimizedMonthly}/mo (save ${listMonthly}/mo)`,
    `With Meterline 20% committed capacity: ${annualWithMeterline}/yr total savings`,
    intentCalloutText.trim(),
    "",
    `View & share your report (email & company stripped): ${safeUrl}`,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n");

  return {
    subject: sanitizeHeaderValue(subject),
    html,
    text,
    safeUrl,
  };
}

function encodeHeaderWord(value) {
  const cleaned = sanitizeHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(cleaned)) {
    return cleaned;
  }
  return `=?UTF-8?B?${Buffer.from(cleaned, "utf8").toString("base64")}?=`;
}

function dotStuffSmtpBody(raw) {
  return raw
    .replace(/\r?\n/g, "\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

function createSmtpLineReader(socket) {
  let buffer = "";
  let closed = false;
  let failure = null;
  const waiters = [];
  const responses = [];

  function flushWaiters() {
    while (waiters.length > 0 && (responses.length > 0 || failure || closed)) {
      const waiter = waiters.shift();
      if (responses.length > 0) {
        waiter.resolve(responses.shift());
      } else if (failure) {
        waiter.reject(failure);
      } else {
        waiter.reject(new Error("SMTP connection closed unexpectedly"));
      }
    }
  }

  let pendingLines = [];

  function onData(chunk) {
    buffer += chunk.toString("utf8");
    let newlineIdx;
    while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newlineIdx).replace(/\r$/, "");
      buffer = buffer.slice(newlineIdx + 1);
      if (line.length === 0) continue;
      pendingLines.push(line);
      // Multiline SMTP reply continues when 4th char is '-'
      if (/^\d{3} /.test(line) || !/^\d{3}-/.test(line)) {
        const code = Number.parseInt(line.slice(0, 3), 10);
        responses.push({ code, lines: pendingLines });
        pendingLines = [];
        flushWaiters();
      }
    }
  }

  function onError(err) {
    failure = err instanceof Error ? err : new Error(String(err));
    flushWaiters();
  }

  function onClose() {
    closed = true;
    flushWaiters();
  }

  socket.on("data", onData);
  socket.on("error", onError);
  socket.on("close", onClose);

  return {
    nextReply() {
      if (responses.length > 0) {
        return Promise.resolve(responses.shift());
      }
      if (failure) return Promise.reject(failure);
      if (closed) {
        return Promise.reject(new Error("SMTP connection closed unexpectedly"));
      }
      return new Promise((resolve, reject) => {
        waiters.push({ resolve, reject });
      });
    },
    detach() {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    },
  };
}

async function sendViaSmtp({
  fromEmail,
  toEmail,
  subject,
  html,
  text,
  pdfBuffer,
  pdfFilename,
}) {
  const host = process.env.SMTP_HOST?.trim();
  const secure = process.env.SMTP_SECURE?.trim().toLowerCase() === "true";
  const port = Number(process.env.SMTP_PORT?.trim() || (secure ? 465 : 587));
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = process.env.SMTP_PASS ?? "";
  const allowStartTls =
    process.env.SMTP_STARTTLS?.trim().toLowerCase() !== "false";

  const fromAddress = extractEmailAddress(fromEmail);
  const toAddress = extractEmailAddress(toEmail);
  if (!fromAddress || !toAddress) {
    return {
      sent: false,
      status: "failed",
      provider: "smtp",
      error: "Invalid sender or recipient email address.",
    };
  }

  const altBoundary = `tokencut_alt_${crypto.randomBytes(10).toString("hex")}`;
  const mixBoundary = `tokencut_mix_${crypto.randomBytes(10).toString("hex")}`;
  const messageId = `<${crypto.randomUUID()}@${host}>`;
  const hasPdf = Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 0;
  const headers = [
    `From: ${encodeHeaderWord(fromEmail)}`,
    `To: ${sanitizeHeaderValue(toAddress)}`,
    `Subject: ${encodeHeaderWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `MIME-Version: 1.0`,
    hasPdf
      ? `Content-Type: multipart/mixed; boundary="${mixBoundary}"`
      : `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
  ];

  const altParts = [
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="utf-8"`,
    `Content-Transfer-Encoding: 8bit`,
    "",
    text,
    "",
    `--${altBoundary}`,
    `Content-Type: text/html; charset="utf-8"`,
    `Content-Transfer-Encoding: 8bit`,
    "",
    html,
    "",
    `--${altBoundary}--`,
  ];

  const mimeLines = hasPdf
    ? [
        ...headers,
        "",
        `--${mixBoundary}`,
        `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
        "",
        ...altParts,
        "",
        `--${mixBoundary}`,
        `Content-Type: application/pdf; name="${sanitizeHeaderValue(pdfFilename || "tokencut-report.pdf")}"`,
        `Content-Disposition: attachment; filename="${sanitizeHeaderValue(pdfFilename || "tokencut-report.pdf")}"`,
        `Content-Transfer-Encoding: base64`,
        "",
        ...(pdfBuffer.toString("base64").match(/.{1,76}/g) || []),
        "",
        `--${mixBoundary}--`,
        "",
      ]
    : [...headers, "", ...altParts, ""];

  const mimeBody = mimeLines.join("\r\n");

  let socket;
  try {
    socket = await new Promise((resolve, reject) => {
      const sock = secure
        ? tls.connect({ host, port, servername: host })
        : net.createConnection({ host, port });

      const onErr = (err) => {
        sock.destroy();
        reject(err);
      };

      sock.setTimeout(10000, () => {
        sock.destroy(new Error("SMTP connection timed out"));
      });
      sock.once("error", onErr);
      sock.once(secure ? "secureConnect" : "connect", () => {
        sock.off("error", onErr);
        resolve(sock);
      });
    });

    let reader = createSmtpLineReader(socket);

    async function command(line, expectedCodes) {
      socket.write(`${line}\r\n`);
      const reply = await reader.nextReply();
      if (!expectedCodes.includes(reply.code)) {
        throw new Error(
          `SMTP error (${reply.code}): ${reply.lines.join(" | ")}`
        );
      }
      return reply;
    }

    const greeting = await reader.nextReply();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting rejected: ${greeting.lines.join(" ")}`);
    }

    let ehlo = await command("EHLO tokencut.local", [250]);
    let ehloText = ehlo.lines.join("\n").toUpperCase();

    if (!secure && allowStartTls && ehloText.includes("STARTTLS")) {
      await command("STARTTLS", [220]);
      reader.detach();
      socket = await new Promise((resolve, reject) => {
        const tlsSock = tls.connect({
          socket,
          servername: host,
        });
        tlsSock.setTimeout(10000, () => {
          tlsSock.destroy(new Error("SMTP STARTTLS timed out"));
        });
        tlsSock.once("error", reject);
        tlsSock.once("secureConnect", () => {
          tlsSock.off("error", reject);
          resolve(tlsSock);
        });
      });
      reader = createSmtpLineReader(socket);
      ehlo = await command("EHLO tokencut.local", [250]);
      ehloText = ehlo.lines.join("\n").toUpperCase();
    }

    if (user) {
      if (ehloText.includes("PLAIN")) {
        const token = Buffer.from(`\0${user}\0${pass}`, "utf8").toString(
          "base64"
        );
        await command(`AUTH PLAIN ${token}`, [235]);
      } else {
        await command("AUTH LOGIN", [334]);
        await command(Buffer.from(user, "utf8").toString("base64"), [334]);
        await command(Buffer.from(pass, "utf8").toString("base64"), [235]);
      }
    }

    await command(`MAIL FROM:<${fromAddress}>`, [250]);
    await command(`RCPT TO:<${toAddress}>`, [250, 251]);
    await command("DATA", [354]);
    await command(`${dotStuffSmtpBody(mimeBody)}\r\n.`, [250]);
    await command("QUIT", [221, 250]).catch(() => {});

    socket.end();
    return {
      sent: true,
      status: "sent",
      provider: "smtp",
      providerId: messageId,
    };
  } catch (err) {
    socket?.destroy();
    return {
      sent: false,
      status: "failed",
      provider: "smtp",
      error: err instanceof Error ? err.message : "Unknown SMTP error",
    };
  }
}

async function saveLocalEmailPreview({
  fromEmail,
  toEmail,
  subject,
  html,
  text,
  reportUrl,
  intent,
  pdfBuffer,
}) {
  const previewDir =
    process.env.EMAIL_PREVIEW_DIR?.trim() ||
    path.resolve(process.cwd(), ".data", "emails");
  await fs.mkdir(previewDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const suffix = crypto.randomBytes(4).toString("hex");
  const baseName = `${stamp}-${suffix}`;
  const previewPath = path.join(previewDir, `${baseName}.html`);
  const previewJsonPath = path.join(previewDir, `${baseName}.json`);
  const previewPdfPath = path.join(previewDir, `${baseName}.pdf`);

  await fs.writeFile(previewPath, html, "utf8");
  if (Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 0) {
    await fs.writeFile(previewPdfPath, pdfBuffer);
  }
  await fs.writeFile(
    previewJsonPath,
    JSON.stringify(
      {
        createdAtIso: new Date().toISOString(),
        from: fromEmail,
        to: sanitizeHeaderValue(toEmail),
        subject,
        intent: intent || "save_report",
        reportUrl,
        text,
        htmlFile: previewPath,
        pdfFile: Buffer.isBuffer(pdfBuffer) ? previewPdfPath : null,
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    sent: false,
    status: "preview_saved_local",
    provider: "local_preview",
    previewPath,
    previewJsonPath,
    previewPdfPath: Buffer.isBuffer(pdfBuffer) ? previewPdfPath : undefined,
  };
}

export async function sendReportEmail({
  toEmail,
  reportUrl,
  report,
  audit,
  intent,
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const preferredProvider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();

  const useSmtp =
    Boolean(smtpHost) &&
    (preferredProvider === "smtp" || (!apiKey && !brevoApiKey));
  const useResend =
    Boolean(apiKey) && preferredProvider !== "brevo" && !useSmtp;
  const useBrevo = Boolean(brevoApiKey) && !useResend && !useSmtp;

  const fromEmail = resolveFromEmail(useSmtp);
  const { subject, html, text, safeUrl } = buildReportEmailContent({
    toEmail,
    reportUrl,
    audit,
    intent,
  });

  const pdfFilename = `tokencut-report-${report?.id || "audit"}.pdf`;
  const pdfBuffer = await generateAuditPdfBuffer(
    report || { id: "audit", audit }
  );
  const pdfBase64 = pdfBuffer.toString("base64");

  if (useResend) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [sanitizeHeaderValue(toEmail)],
          subject,
          html,
          text,
          attachments: [
            {
              filename: pdfFilename,
              content: pdfBase64,
            },
          ],
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const bodyText = await response.text();
        return {
          sent: false,
          status: "failed",
          provider: "resend",
          error: `Resend HTTP ${response.status}: ${bodyText.slice(0, 200)}`,
        };
      }

      const data = await response.json();
      return {
        sent: true,
        status: "sent",
        provider: "resend",
        providerId: data.id,
      };
    } catch (err) {
      return {
        sent: false,
        status: "failed",
        provider: "resend",
        error: err instanceof Error ? err.message : "Unknown email error",
      };
    }
  }

  if (useBrevo) {
    const senderEmail =
      extractEmailAddress(process.env.BREVO_FROM_EMAIL) ||
      extractEmailAddress(fromEmail);
    const senderName =
      sanitizeHeaderValue(
        (process.env.BREVO_FROM_EMAIL || fromEmail).replace(/<[^>]*>/g, "")
      ) || "TokenCut by Meterline";

    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: sanitizeHeaderValue(toEmail) }],
          subject,
          htmlContent: html,
          textContent: text,
          attachment: [
            {
              name: pdfFilename,
              content: pdfBase64,
            },
          ],
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const bodyText = await response.text();
        return {
          sent: false,
          status: "failed",
          provider: "brevo",
          error: `Brevo HTTP ${response.status}: ${bodyText.slice(0, 200)}`,
        };
      }

      const data = await response.json();
      return {
        sent: true,
        status: "sent",
        provider: "brevo",
        providerId: data.messageId,
      };
    } catch (err) {
      return {
        sent: false,
        status: "failed",
        provider: "brevo",
        error: err instanceof Error ? err.message : "Unknown Brevo email error",
      };
    }
  }

  if (useSmtp) {
    return sendViaSmtp({
      fromEmail,
      toEmail,
      subject,
      html,
      text,
      pdfBuffer,
      pdfFilename,
    });
  }

  if (process.env.EMAIL_LOCAL_PREVIEW?.trim().toLowerCase() === "false") {
    return {
      sent: false,
      status: "skipped_missing_api_key",
    };
  }

  return saveLocalEmailPreview({
    fromEmail,
    toEmail,
    subject,
    html,
    text,
    reportUrl: safeUrl,
    intent,
    pdfBuffer,
  });
}
