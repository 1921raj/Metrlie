import { describe, expect, it } from "vitest";
import { MODELS } from "../shared/catalog/models.js";
import {
  calculateLineBreakdown,
  runCostAudit,
} from "../shared/engine/costEngine.js";

describe("Deterministic Cost Engine", () => {
  it("calculates exact baseline monthly cost from published per-1M token rates", () => {
    const line = {
      id: "t1",
      label: "Support chat",
      currentModelId: "openai/gpt-4.1", // $2.00 in, $8.00 out
      requestsPerMonth: 100_000,
      avgInputTokens: 1_000, // 100M input tokens -> $200
      avgOutputTokens: 500, // 50M output tokens -> $400
      taskType: "chat",
      qualityRequirement: "balanced",
      repeatedPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const res = calculateLineBreakdown(line);
    expect(res.baselineMonthlyCost).toBeCloseTo(600, 2);
  });

  it("never recommends an unsuitable model for agentic or coding tasks even under 'cheapest'", () => {
    const agenticLine = {
      id: "t2",
      label: "Agentic workflow",
      currentModelId: "anthropic/claude-opus-5.5",
      requestsPerMonth: 50_000,
      avgInputTokens: 3_000,
      avgOutputTokens: 600,
      taskType: "agentic",
      qualityRequirement: "cheapest",
      repeatedPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const res = calculateLineBreakdown(agenticLine);
    expect(res.recommendedModel.taskTiers.agentic).not.toBe("unsuitable");
    // Tiny 3B / nano models marked unsuitable for agentic must never appear
    expect(res.recommendedModel.id).not.toBe("openai/gpt-5-nano");
    expect(res.recommendedModel.id).not.toBe("together/llama-3.2-3b-instruct");
    expect(res.recommendedModel.id).not.toBe("mistral/ministral-3-3b");
  });

  it("respects 'frontier' quality requirement by only selecting frontier-tier models", () => {
    const line = {
      id: "t3",
      label: "Frontier coding",
      currentModelId: "anthropic/claude-opus-5.5",
      requestsPerMonth: 20_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "code_generation",
      qualityRequirement: "frontier",
      repeatedPrefixPct: 0,
      batchEligiblePct: 0,
    };

    const res = calculateLineBreakdown(line);
    expect(res.recommendedModel.taskTiers.code_generation).toBe("frontier");
    for (const opt of res.topThreeOptions) {
      expect(opt.taskTier).toBe("frontier");
    }
  });

  it("does NOT double-count levers: caching/batch/routing apply strictly to post-downgrade cost", () => {
    const line = {
      id: "t4",
      label: "Heavy support bot on Opus",
      currentModelId: "anthropic/claude-opus-5.5", // $4/$20
      requestsPerMonth: 500_000,
      avgInputTokens: 4_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "balanced",
      repeatedPrefixPct: 75, // 3,000 repeated prefix tokens (>1024)
      batchEligiblePct: 40,
    };

    const res = calculateLineBreakdown(line);

    // Must have downgraded away from Opus 5.5
    expect(res.recommendedModel.id).not.toBe("anthropic/claude-opus-5.5");
    expect(res.downgradeSavings).toBeGreaterThan(0);

    // Sum of sequential levers must reconcile cleanly to baseline - optimizedList
    const leverSum =
      res.downgradeSavings +
      res.cachingSavings +
      res.batchSavings +
      res.routingSavings;
    const expectedTotalSaved = res.baselineMonthlyCost - res.optimizedListMonthlyCost;

    expect(Math.abs(leverSum - expectedTotalSaved)).toBeLessThan(0.05);
    expect(res.optimizedListMonthlyCost).toBeGreaterThanOrEqual(0);
    expect(res.totalListSavingsMonthly).toBeLessThanOrEqual(res.baselineMonthlyCost);
  });

  it("sets routingSavings to 0 when 100% of traffic is already batch-eligible", () => {
    const line = {
      id: "t5",
      label: "Overnight batch summarisation",
      currentModelId: "openai/gpt-5.2",
      requestsPerMonth: 100_000,
      avgInputTokens: 3_000,
      avgOutputTokens: 400,
      taskType: "summarisation",
      qualityRequirement: "frontier",
      repeatedPrefixPct: 50,
      batchEligiblePct: 100,
    };

    const res = calculateLineBreakdown(line);
    expect(res.batchSavings).toBeGreaterThan(0);
    expect(res.routingSavings).toBe(0);
  });

  it("enforces minimum cacheable prefix tokens and skips unsupported caching models", () => {
    const shortPromptLine = {
      id: "t6a",
      label: "Short prompt on GPT-5 mini",
      currentModelId: "openai/gpt-5-mini",
      requestsPerMonth: 100_000,
      avgInputTokens: 400, // 50% = 200 tokens < 1024 OpenAI minimum
      avgOutputTokens: 100,
      taskType: "chat",
      qualityRequirement: "balanced",
      repeatedPrefixPct: 50,
      batchEligiblePct: 0,
    };
    const resShort = calculateLineBreakdown(shortPromptLine);
    // If recommended model has minCacheableTokens=1024, caching is 0; if DeepSeek (min=64), caching > 0
    if (resShort.recommendedModel.minCacheableTokens > 200) {
      expect(resShort.cachingSavings).toBe(0);
    }

    const noCacheProviderLine = {
      id: "t6b",
      label: "Together Llama already cheapest",
      currentModelId: "together/llama-3.2-3b-instruct", // cachedInputReadPer1M === null
      requestsPerMonth: 100_000,
      avgInputTokens: 5_000,
      avgOutputTokens: 500,
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixPct: 80,
      batchEligiblePct: 0,
    };
    const resNoCache = calculateLineBreakdown(noCacheProviderLine);
    expect(resNoCache.recommendedModel.id).toBe("together/llama-3.2-3b-instruct");
    expect(resNoCache.cachingSavings).toBe(0);
  });

  it("applies Meterline 20% committed discount on top of optimized list cost and classifies thresholds", () => {
    // Low volume -> already_lean (< $50/mo)
    const leanAudit = runCostAudit([
      {
        id: "lean",
        label: "Small classifier",
        currentModelId: "openai/gpt-5-nano",
        requestsPerMonth: 20_000,
        avgInputTokens: 400,
        avgOutputTokens: 50,
        taskType: "classification",
        qualityRequirement: "cheapest",
        repeatedPrefixPct: 0,
        batchEligiblePct: 50,
      },
    ]);
    expect(leanAudit.savingsTier).toBe("already_lean");
    expect(leanAudit.meterlineCommittedSavingsMonthly).toBeCloseTo(
      leanAudit.optimizedListMonthlyCost * 0.2,
      2
    );

    // High volume -> high_meterline (>= $1,000/mo)
    const highAudit = runCostAudit([
      {
        id: "high",
        label: "High-volume Opus RAG",
        currentModelId: "anthropic/claude-opus-5.5",
        requestsPerMonth: 300_000,
        avgInputTokens: 3_000,
        avgOutputTokens: 400,
        taskType: "rag_qa",
        qualityRequirement: "balanced",
        repeatedPrefixPct: 60,
        batchEligiblePct: 20,
      },
    ]);
    expect(highAudit.savingsTier).toBe("high_meterline");
    expect(highAudit.totalWithMeterlineSavingsAnnual).toBeCloseTo(
      highAudit.totalWithMeterlineSavingsMonthly * 12,
      1
    );
  });

  it("covers all 6+ required providers with flagship, mid, and small models", () => {
    const requiredProviders = [
      "openai",
      "anthropic",
      "google",
      "mistral",
      "deepseek",
      "together",
    ];
    for (const p of requiredProviders) {
      const providerModels = MODELS.filter((m) => m.provider === p);
      expect(providerModels.length).toBeGreaterThanOrEqual(3);
      const tiers = new Set(providerModels.map((m) => m.sizeTier));
      expect(tiers.has("flagship")).toBe(true);
      expect(tiers.has("mid")).toBe(true);
      expect(tiers.has("small")).toBe(true);
    }
  });
});
