import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  DailySpendGuard,
  SlidingWindowRateLimiter,
  createInMemorySpendStore,
} from "../server/lib/abuse.js";
import {
  generateReportId,
  getPublicReport,
  saveLead,
  saveReport,
} from "../server/lib/db.js";
import {
  mapValidatedToWorkloadLines,
  parseLlmIntakeJson,
  resolveActiveIntakeProvider,
} from "../server/lib/intakeLlm.js";
import { runCostAudit } from "../shared/engine/costEngine.js";

describe("LLM Intake Schema Validation", () => {
  it("accepts valid structured JSON and preserves inferredFields", () => {
    const raw = JSON.stringify({
      lines: [
        {
          label: "Support bot",
          currentModelId: "openai/gpt-4.1",
          requestsPerMonth: 40000,
          avgInputTokens: 2800,
          avgOutputTokens: 350,
          taskType: "chat",
          qualityRequirement: "balanced",
          repeatedPrefixPct: 60,
          batchEligiblePct: 10,
          inferredFields: ["avgInputTokens", "avgOutputTokens", "qualityRequirement"],
        },
      ],
    });

    const parsed = parseLlmIntakeJson(raw);
    expect(parsed.ok).toBe(true);
    const mapped = mapValidatedToWorkloadLines(parsed.data);
    expect(mapped).toHaveLength(1);
    expect(mapped[0].currentModelId).toBe("openai/gpt-4.1");
    expect(mapped[0].inferredFields).toContain("avgInputTokens");
  });

  it("strips markdown code fences if the LLM wraps JSON", () => {
    const raw = `\`\`\`json
    {
      "lines": [
        {
          "label": "Ticket tagger",
          "currentModelId": "openai/gpt-5-mini",
          "requestsPerMonth": 200000,
          "avgInputTokens": 500,
          "avgOutputTokens": 80,
          "taskType": "classification",
          "qualityRequirement": "cheapest",
          "repeatedPrefixPct": 10,
          "batchEligiblePct": 90,
          "inferredFields": ["avgInputTokens"]
        }
      ]
    }
    \`\`\``;

    const parsed = parseLlmIntakeJson(raw);
    expect(parsed.ok).toBe(true);
  });

  it("strips Qwen3 <think> reasoning tags before parsing JSON", () => {
    const raw = `<think>Let me parse this workload carefully...</think>
    {
      "lines": [
        {
          "label": "Support bot",
          "currentModelId": "openai/gpt-4.1",
          "requestsPerMonth": 40000,
          "avgInputTokens": 2800,
          "avgOutputTokens": 350,
          "taskType": "chat",
          "qualityRequirement": "balanced",
          "repeatedPrefixPct": 60,
          "batchEligiblePct": 10,
          "inferredFields": ["avgInputTokens", "avgOutputTokens"]
        }
      ]
    }`;

    const parsed = parseLlmIntakeJson(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.lines[0].currentModelId).toBe("openai/gpt-4.1");
  });

  it("resolves online API providers and local Ollama cleanly", () => {
    const prev = {
      LLM_PROVIDER: process.env.LLM_PROVIDER,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OLLAMA_MODEL: process.env.OLLAMA_MODEL,
      DISABLE_AI_INTAKE: process.env.DISABLE_AI_INTAKE,
    };

    try {
      process.env.DISABLE_AI_INTAKE = "false";
      process.env.LLM_PROVIDER = "auto";
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENAI_API_KEY;
      process.env.OLLAMA_MODEL = "qwen3:4b";
      expect(resolveActiveIntakeProvider()).toBe("ollama");

      process.env.GEMINI_API_KEY = "test-gem";
      expect(resolveActiveIntakeProvider()).toBe("gemini");

      process.env.LLM_PROVIDER = "ollama";
      expect(resolveActiveIntakeProvider()).toBe("ollama");
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("rejects hallucinated model IDs not present in the catalog", () => {
    const raw = JSON.stringify({
      lines: [
        {
          label: "Hallucinated workload",
          currentModelId: "openai/gpt-99-ultra",
          requestsPerMonth: 10000,
          avgInputTokens: 1000,
          avgOutputTokens: 200,
          taskType: "chat",
          qualityRequirement: "balanced",
          repeatedPrefixPct: 20,
          batchEligiblePct: 0,
          inferredFields: [],
        },
      ],
    });

    const parsed = parseLlmIntakeJson(raw);
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toContain("currentModelId");
  });

  it("rejects malformed JSON and out-of-range numeric fields", () => {
    const badJson = parseLlmIntakeJson("{not valid json");
    expect(badJson.ok).toBe(false);

    const outOfRange = parseLlmIntakeJson(
      JSON.stringify({
        lines: [
          {
            label: "Bad range",
            currentModelId: "openai/gpt-5.2",
            requestsPerMonth: -50,
            avgInputTokens: 1000,
            avgOutputTokens: 200,
            taskType: "chat",
            qualityRequirement: "balanced",
            repeatedPrefixPct: 140,
            batchEligiblePct: 0,
          },
        ],
      })
    );
    expect(outOfRange.ok).toBe(false);
  });
});

describe("Abuse Protection & Report Privacy", () => {
  it("enforces per-IP sliding-window rate limits", () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const now = 1_700_000_000_000;

    expect(limiter.check("203.0.113.10", now).allowed).toBe(true);
    expect(limiter.check("203.0.113.10", now + 100).allowed).toBe(true);
    expect(limiter.check("203.0.113.10", now + 200).allowed).toBe(true);

    const blocked = limiter.check("203.0.113.10", now + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Separate IP remains unaffected
    expect(limiter.check("203.0.113.11", now + 300).allowed).toBe(true);
  });

  it("enforces hard daily $5/day LLM spend cap", async () => {
    const store = createInMemorySpendStore();
    const guard = new DailySpendGuard(0.01, 0.005, store);
    const dateKey = "2026-12-16";

    const first = await guard.tryReserve(dateKey);
    const second = await guard.tryReserve(dateKey);
    const third = await guard.tryReserve(dateKey);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
  });

  it("strips email, companyName, and role from public reports", async () => {
    const tempDbDir = await fs.mkdtemp(path.join(os.tmpdir(), "tokencut-priv-db-"));
    const prevDbPath = process.env.TOKENCUT_LOCAL_DB_PATH;
    process.env.TOKENCUT_LOCAL_DB_PATH = path.join(tempDbDir, "db.json");
    try {
      const lines = [
        {
          id: "privacy_1",
          label: "Private test workload",
          currentModelId: "openai/gpt-5.2",
          requestsPerMonth: 10_000,
          avgInputTokens: 1_500,
          avgOutputTokens: 300,
          taskType: "chat",
          qualityRequirement: "balanced",
          repeatedPrefixPct: 50,
          batchEligiblePct: 0,
        },
      ];
      const audit = runCostAudit(lines);
      const reportId = generateReportId();

      await saveReport(lines, audit, reportId);
      await saveLead({
        reportId,
        email: "secret-founder@stealthcorp.io",
        companyName: "StealthCorp Inc",
        role: "CTO",
        monthlySpendBand: "1000_to_5000",
        intent: "save_report",
        estimatedMonthlySavings: audit.totalWithMeterlineSavingsMonthly,
      });

      const publicReport = await getPublicReport(reportId);
      expect(publicReport).not.toBeNull();
      const serialized = JSON.stringify(publicReport);
      expect(serialized).not.toContain("secret-founder@stealthcorp.io");
      expect(serialized).not.toContain("StealthCorp Inc");
      expect(publicReport.audit.baselineMonthlyCost).toBeGreaterThan(0);
    } finally {
      if (prevDbPath === undefined) delete process.env.TOKENCUT_LOCAL_DB_PATH;
      else process.env.TOKENCUT_LOCAL_DB_PATH = prevDbPath;
      await fs.rm(tempDbDir, { recursive: true, force: true });
    }
  });
});
