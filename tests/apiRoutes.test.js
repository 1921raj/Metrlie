import fs from "fs/promises";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { intakeRateLimiter, leadRateLimiter } from "../server/lib/abuse.js";
import { createApp } from "../server/index.js";

const SAMPLE_WORKLOAD_LINES = [
  {
    id: "api_test_line_1",
    label: "Customer Support Bot",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 40_000,
    avgInputTokens: 2_800,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "balanced",
    repeatedPrefixPct: 60,
    batchEligiblePct: 10,
    inferredFields: ["avgInputTokens", "avgOutputTokens"],
  },
  {
    id: "api_test_line_2",
    label: "Nightly Ticket Tagging",
    currentModelId: "openai/gpt-4.1",
    requestsPerMonth: 200_000,
    avgInputTokens: 500,
    avgOutputTokens: 80,
    taskType: "classification",
    qualityRequirement: "cheapest",
    repeatedPrefixPct: 10,
    batchEligiblePct: 90,
    inferredFields: ["avgInputTokens", "avgOutputTokens"],
  },
];

describe("Express API & SSR Routes (ephemeral port)", () => {
  let server;
  let baseUrl;
  const savedEnv = {};
  const defaultDbPath = path.resolve(process.cwd(), ".data", "db.json");
  const isolatedDbPath = path.resolve(
    process.cwd(),
    ".data",
    `db.apiRoutes.${process.pid}.json`
  );
  let readFileSpy;
  let writeFileSpy;

  beforeAll(async () => {
    const origReadFile = fs.readFile.bind(fs);
    const origWriteFile = fs.writeFile.bind(fs);
    readFileSpy = vi
      .spyOn(fs, "readFile")
      .mockImplementation((filePath, ...rest) => {
        const target =
          path.resolve(String(filePath)) === defaultDbPath
            ? isolatedDbPath
            : filePath;
        return origReadFile(target, ...rest);
      });
    writeFileSpy = vi
      .spyOn(fs, "writeFile")
      .mockImplementation((filePath, ...rest) => {
        const target =
          path.resolve(String(filePath)) === defaultDbPath
            ? isolatedDbPath
            : filePath;
        return origWriteFile(target, ...rest);
      });

    for (const key of [
      "LLM_PROVIDER",
      "OLLAMA_MODEL",
      "OLLAMA_BASE_URL",
      "DISABLE_AI_INTAKE",
      "GEMINI_API_KEY",
      "OPENAI_API_KEY",
      "APP_BASE_URL",
    ]) {
      savedEnv[key] = process.env[key];
    }

    process.env.DISABLE_AI_INTAKE = "false";
    process.env.LLM_PROVIDER = "ollama";
    process.env.OLLAMA_MODEL = "qwen2.5:1.5b";
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.APP_BASE_URL;

    const app = await createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(() => {
    intakeRateLimiter.reset();
    leadRateLimiter.reset();
    process.env.DISABLE_AI_INTAKE = "false";
    process.env.LLM_PROVIDER = "ollama";
  });

  afterAll(async () => {
    readFileSpy?.mockRestore();
    writeFileSpy?.mockRestore();
    vi.restoreAllMocks();
    await fs.rm(isolatedDbPath, { force: true }).catch(() => {});
    for (const [key, val] of Object.entries(savedEnv)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("GET /api/health returns service status and active provider", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      ok: true,
      service: "tokencut-api",
      aiEnabled: true,
      intakeProvider: "ollama",
    });
    expect(typeof body.databaseConfigured).toBe("boolean");
  });

  it("POST /api/intake rejects descriptions under 10 chars and over 2500 chars", async () => {
    const tooShort = await fetch(`${baseUrl}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "too short" }),
    });
    expect(tooShort.status).toBe(400);
    const shortJson = await tooShort.json();
    expect(shortJson.ok).toBe(false);
    expect(shortJson.failureReason).toBe("validation_error");

    const tooLong = await fetch(`${baseUrl}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "x".repeat(2501) }),
    });
    expect(tooLong.status).toBe(400);
    const longJson = await tooLong.json();
    expect(longJson.ok).toBe(false);
    expect(longJson.failureReason).toBe("validation_error");
  });

  it("POST /api/intake extracts 2 workload lines on valid multi-line prompt", async () => {
    const realFetch = globalThis.fetch;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = typeof input === "string" ? input : input.url;
        if (url.startsWith("http://localhost:11434/api/chat")) {
          return new Response(
            JSON.stringify({
              message: {
                content: JSON.stringify({
                  lines: [
                    {
                      label: "Support Bot",
                      currentModelId: "openai/gpt-4.1",
                      requestsPerMonth: 40000,
                      avgInputTokens: 2800,
                      avgOutputTokens: 350,
                      taskType: "chat",
                      qualityRequirement: "balanced",
                      repeatedPrefixPct: 60,
                      batchEligiblePct: 10,
                      inferredFields: ["avgOutputTokens", "qualityRequirement"],
                    },
                    {
                      label: "Nightly Ticket Tagging",
                      currentModelId: "openai/gpt-4.1",
                      requestsPerMonth: 200000,
                      avgInputTokens: 500,
                      avgOutputTokens: 80,
                      taskType: "classification",
                      qualityRequirement: "cheapest",
                      repeatedPrefixPct: 10,
                      batchEligiblePct: 90,
                      inferredFields: ["avgInputTokens", "avgOutputTokens"],
                    },
                  ],
                }),
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return realFetch(input, init);
      });

    try {
      const res = await fetch(`${baseUrl}/api/intake`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description:
            "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.",
        }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.providerUsed).toBe("ollama:qwen2.5:1.5b");
      expect(body.lines).toHaveLength(2);
      expect(body.lines[0].taskType).toBe("chat");
      expect(body.lines[1].taskType).toBe("classification");
      expect(body.lines[1].batchEligiblePct).toBe(90);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("POST /api/intake degrades gracefully when DISABLE_AI_INTAKE=true", async () => {
    process.env.DISABLE_AI_INTAKE = "true";
    const res = await fetch(`${baseUrl}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: "Support bot running on GPT-4 with 40k chats per month.",
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.failureReason).toBe("disabled");
  });

  it("POST /api/reports creates a report and GET /api/reports/:id retrieves it (404 on invalid ID)", async () => {
    const invalidRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workloadLines: [] }),
    });
    expect(invalidRes.status).toBe(400);

    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workloadLines: SAMPLE_WORKLOAD_LINES }),
    });
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.ok).toBe(true);
    expect(createdJson.report.id).toMatch(/^rpt_[A-Za-z0-9_-]+$/);
    expect(createdJson.report.audit.lines).toHaveLength(2);
    expect(createdJson.report.audit.totalWithMeterlineSavingsMonthly).toBeGreaterThan(0);

    const createdReportId = createdJson.report.id;

    const getRes = await fetch(`${baseUrl}/api/reports/${createdReportId}`);
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.ok).toBe(true);
    expect(getJson.report.id).toBe(createdReportId);
    expect(getJson.report.audit.baselineMonthlyCost).toBe(
      createdJson.report.audit.baselineMonthlyCost
    );

    const badFormatRes = await fetch(`${baseUrl}/api/reports/not-a-valid-id`);
    expect(badFormatRes.status).toBe(404);

    const missingRes = await fetch(`${baseUrl}/api/reports/rpt_DoesNotExist99`);
    expect(missingRes.status).toBe(404);
  });

  it("GET /api/reports/:id/pdf returns application/pdf with %PDF- header", async () => {
    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workloadLines: SAMPLE_WORKLOAD_LINES }),
    });
    expect(createRes.status).toBe(201);
    const { report } = await createRes.json();

    const pdfRes = await fetch(`${baseUrl}/api/reports/${report.id}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toContain("application/pdf");
    expect(pdfRes.headers.get("content-disposition")).toContain(
      `tokencut-report-${report.id}.pdf`
    );
    const bytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(800);
    // %PDF- magic bytes: 25 50 44 46 2D
    expect(Array.from(bytes.slice(0, 5))).toEqual([0x25, 0x50, 0x44, 0x46, 0x2d]);
  });

  it("GET /api/og/:id.png returns image/png with valid PNG magic bytes", async () => {
    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workloadLines: SAMPLE_WORKLOAD_LINES }),
    });
    expect(createRes.status).toBe(201);
    const { report } = await createRes.json();

    const res = await fetch(`${baseUrl}/api/og/${report.id}.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(1000);
    // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    expect(Array.from(bytes.slice(0, 8))).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  });

  it("GET /r/:id injects og:image and twitter:card meta tags into dist/client/index.html", async () => {
    const distHtmlPath = path.resolve(process.cwd(), "dist", "client", "index.html");
    const hasDist = await fs
      .access(distHtmlPath)
      .then(() => true)
      .catch(() => false);
    expect(hasDist).toBe(true);

    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workloadLines: SAMPLE_WORKLOAD_LINES }),
    });
    expect(createRes.status).toBe(201);
    const { report } = await createRes.json();

    const res = await fetch(`${baseUrl}/r/${report.id}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");

    const html = await res.text();
    expect(html).toContain('<meta property="og:image"');
    expect(html).toContain(`/api/og/${report.id}.png`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain("TokenCut Audit:");
  });
});
