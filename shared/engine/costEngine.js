import { MODEL_BY_ID, MODELS, TASK_TYPE_LABELS } from "../catalog/models.js";

/** Flat 20% discount assumed for Meterline committed capacity on top of list-price optimizations */
export const METERLINE_COMMITTED_DISCOUNT = 0.2;

/** Effective cache hit rate across repeated-prefix requests (95% reads, 5% cache write/refresh) */
export const EFFECTIVE_CACHE_HIT_RATE = 0.95;
export const EFFECTIVE_CACHE_WRITE_RATE = 0.05;

/**
 * Assumed share of real-time requests that are "easy" enough for a small model
 * when semantic routing is applied, grounded in task complexity profiles.
 */
export const ROUTING_EASY_SPLIT = {
  classification: {
    share: 0.5,
    rationale:
      "50% of classification/extraction inputs have unambiguous patterns a small model resolves without escalation.",
  },
  chat: {
    share: 0.4,
    rationale:
      "40% of support/chat turns are greetings, FAQ lookups, or short confirmations safe for a small model.",
  },
  rag_qa: {
    share: 0.35,
    rationale:
      "35% of RAG queries are single-fact lookups directly answered in the top retrieved chunk.",
  },
  summarisation: {
    share: 0.3,
    rationale:
      "30% of summarisation jobs are short threads/documents well within a compact model's comprehension.",
  },
  code_generation: {
    share: 0.2,
    rationale:
      "20% of coding requests are boilerplate, formatting, or simple docstrings rather than multi-file logic.",
  },
  agentic: {
    share: 0.15,
    rationale:
      "Only 15% of agentic steps (trivial tool-arg formatting/status checks) should leave a strong model.",
  },
};

const TIER_RANK = {
  frontier: 3,
  capable: 2,
  economy: 1,
  unsuitable: 0,
};

export function meetsQualityRequirement(tier, requirement) {
  if (tier === "unsuitable") return false;
  if (requirement === "frontier") return tier === "frontier";
  if (requirement === "balanced") return tier === "frontier" || tier === "capable";
  return true;
}

export function computeUncachedMonthlyCost(
  model,
  requestsPerMonth,
  avgInputTokens,
  avgOutputTokens
) {
  const inputMTok = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputMTok = (requestsPerMonth * avgOutputTokens) / 1_000_000;
  return inputMTok * model.inputPer1M + outputMTok * model.outputPer1M;
}

export function computeCachingSavingsForModel(
  model,
  requestsPerMonth,
  avgInputTokens,
  repeatedPrefixPct
) {
  const prefixRatio = clamp01(repeatedPrefixPct / 100);
  if (prefixRatio <= 0) {
    return { savings: 0, note: "No repeated prefix specified (0%)." };
  }
  if (model.cachedInputReadPer1M === null) {
    return {
      savings: 0,
      note: `${model.name} does not publish serverless prompt caching discounts.`,
    };
  }
  const prefixTokensPerReq = avgInputTokens * prefixRatio;
  if (prefixTokensPerReq < model.minCacheableTokens) {
    return {
      savings: 0,
      note: `Repeated prefix (~${Math.round(prefixTokensPerReq)} tokens) is below ${model.name}'s ${model.minCacheableTokens}-token cache minimum.`,
    };
  }

  const cachedPrefixMTok =
    (requestsPerMonth * prefixTokensPerReq) / 1_000_000;
  const uncachedPrefixCost = cachedPrefixMTok * model.inputPer1M;
  const effectiveCachedCost =
    cachedPrefixMTok *
    (EFFECTIVE_CACHE_HIT_RATE * model.cachedInputReadPer1M +
      EFFECTIVE_CACHE_WRITE_RATE * model.inputPer1M * model.cacheWriteMultiplier);

  const savings = Math.max(0, uncachedPrefixCost - effectiveCachedCost);
  const discountPct =
    uncachedPrefixCost > 0
      ? Math.round((savings / uncachedPrefixCost) * 100)
      : 0;

  return {
    savings,
    note: `${Math.round(prefixRatio * 100)}% repeated prefix cached on ${model.name} (~${discountPct}% effective prefix discount accounting for 5% cache write/refresh overhead).`,
  };
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function roundCents(value) {
  return Math.round(value * 100) / 100;
}

function formatMoney(value) {
  if (value >= 1000) {
    return `$${Math.round(value).toLocaleString("en-US")}`;
  }
  return `$${value.toFixed(2)}`;
}

function selectViableCandidates(line) {
  return MODELS.filter((m) =>
    meetsQualityRequirement(m.taskTiers[line.taskType], line.qualityRequirement)
  )
    .map((m) => ({
      model: m,
      baseCost: computeUncachedMonthlyCost(
        m,
        line.requestsPerMonth,
        line.avgInputTokens,
        line.avgOutputTokens
      ),
      tier: m.taskTiers[line.taskType],
    }))
    .sort((a, b) => a.baseCost - b.baseCost);
}

/**
 * Deterministic cost audit for one workload line.
 *
 * Strict lever application order (prevents double-counting):
 *   1. Model Downgrade: switch to cheapest model meeting qualityRequirement for taskType.
 *   2. Prompt Caching: evaluated on the post-downgrade recommended model (not the old model).
 *   3. Batch API: evaluated on post-downgrade, post-caching cost for batchEligiblePct.
 *   4. Smart Routing: evaluated ONLY on remaining non-batch real-time cost (1 - batchEligiblePct),
 *      and only if a cheaper viable model exists for the easy split of that taskType.
 *   5. Meterline Committed Capacity: flat 20% off the final post-optimization list cost.
 */
export function calculateLineBreakdown(line) {
  const currentModel = MODEL_BY_ID[line.currentModelId] ?? MODELS[0];
  const requestsPerMonth = Math.max(0, line.requestsPerMonth);
  const avgInputTokens = Math.max(0, line.avgInputTokens);
  const avgOutputTokens = Math.max(0, line.avgOutputTokens);
  const batchShare = clamp01(line.batchEligiblePct / 100);

  const baselineMonthlyCost = computeUncachedMonthlyCost(
    currentModel,
    requestsPerMonth,
    avgInputTokens,
    avgOutputTokens
  );

  // Step 1: Model downgrade
  const viableCandidates = selectViableCandidates({
    ...line,
    requestsPerMonth,
    avgInputTokens,
    avgOutputTokens,
  });

  const cheapestViable = viableCandidates[0]?.model ?? currentModel;
  const cheapestViableCost =
    viableCandidates[0]?.baseCost ?? baselineMonthlyCost;

  const didDowngrade = cheapestViableCost < baselineMonthlyCost - 1e-9;
  const recommendedModel = didDowngrade ? cheapestViable : currentModel;
  const costAfterDowngrade = didDowngrade
    ? cheapestViableCost
    : baselineMonthlyCost;
  const downgradeSavings = Math.max(0, baselineMonthlyCost - costAfterDowngrade);

  // Step 2: Prompt caching (on recommendedModel only)
  const cachingCalc = computeCachingSavingsForModel(
    recommendedModel,
    requestsPerMonth,
    avgInputTokens,
    line.repeatedPrefixPct
  );
  const cachingSavings = Math.min(costAfterDowngrade, cachingCalc.savings);
  const costAfterCaching = Math.max(0, costAfterDowngrade - cachingSavings);

  // Step 3: Batch pricing (on costAfterCaching * batchShare)
  let batchSavings = 0;
  let batchNote = "No batch-eligible traffic specified (0%).";
  if (batchShare > 0) {
    if (recommendedModel.batchDiscount > 0) {
      batchSavings =
        costAfterCaching * batchShare * recommendedModel.batchDiscount;
      batchNote = `${Math.round(batchShare * 100)}% of traffic shifted to ${recommendedModel.providerName} Batch/Off-Peak (${Math.round(recommendedModel.batchDiscount * 100)}% discount on post-cache cost).`;
    } else {
      batchNote = `${recommendedModel.name} does not offer an additional batch discount.`;
    }
  }
  const costAfterBatch = Math.max(0, costAfterCaching - batchSavings);

  // Step 4: Smart routing (on non-batch real-time traffic only)
  const realTimeShare = 1 - batchShare;
  const realTimeCostAfterCaching = costAfterCaching * realTimeShare;
  const splitProfile = ROUTING_EASY_SPLIT[line.taskType];

  const allNonUnsuitableSorted = MODELS.filter(
    (m) => m.taskTiers[line.taskType] !== "unsuitable"
  )
    .map((m) => {
      const base = computeUncachedMonthlyCost(
        m,
        requestsPerMonth,
        avgInputTokens,
        avgOutputTokens
      );
      const cache = computeCachingSavingsForModel(
        m,
        requestsPerMonth,
        avgInputTokens,
        line.repeatedPrefixPct
      ).savings;
      return { model: m, effectiveCost: Math.max(0, base - cache) };
    })
    .sort((a, b) => a.effectiveCost - b.effectiveCost);

  const cheapestRoutingPartner = allNonUnsuitableSorted[0];
  let routerPartnerModel = null;
  let routingSavings = 0;
  let assumedEasySplitShare = 0;
  let routingReasoning =
    "Recommended model is already the lowest-cost viable option for this task.";

  if (
    realTimeShare > 0 &&
    cheapestRoutingPartner &&
    cheapestRoutingPartner.model.id !== recommendedModel.id &&
    cheapestRoutingPartner.effectiveCost < costAfterCaching - 1e-9 &&
    costAfterCaching > 0
  ) {
    routerPartnerModel = cheapestRoutingPartner.model;
    assumedEasySplitShare = splitProfile.share;
    const partnerCostRatio =
      cheapestRoutingPartner.effectiveCost / costAfterCaching;
    routingSavings = Math.max(
      0,
      realTimeCostAfterCaching * assumedEasySplitShare * (1 - partnerCostRatio)
    );
    routingReasoning = `Route ${Math.round(assumedEasySplitShare * 100)}% of real-time requests to ${routerPartnerModel.name}. ${splitProfile.rationale}`;
  } else if (realTimeShare === 0) {
    routingReasoning =
      "100% of traffic is batch-eligible, so real-time routing adds no extra savings.";
  }

  const optimizedListMonthlyCost = Math.max(0, costAfterBatch - routingSavings);
  const totalListSavingsMonthly = Math.max(
    0,
    baselineMonthlyCost - optimizedListMonthlyCost
  );

  // Step 5: Meterline committed capacity (flat 20% off optimized list spend)
  const meterlineCommittedSavingsMonthly =
    optimizedListMonthlyCost * METERLINE_COMMITTED_DISCOUNT;
  const meterlineMonthlyCost =
    optimizedListMonthlyCost * (1 - METERLINE_COMMITTED_DISCOUNT);
  const totalWithMeterlineSavingsMonthly =
    totalListSavingsMonthly + meterlineCommittedSavingsMonthly;

  const taskLabel = TASK_TYPE_LABELS[line.taskType].toLowerCase();
  let recommendationReason;
  if (didDowngrade) {
    recommendationReason = `${recommendedModel.name} meets your "${line.qualityRequirement}" bar for ${taskLabel} at ${Math.round((1 - costAfterDowngrade / Math.max(baselineMonthlyCost, 0.0001)) * 100)}% lower token rates than ${currentModel.name}.`;
  } else if (totalListSavingsMonthly > 1) {
    recommendationReason = `Keep ${currentModel.name} for ${taskLabel}, and capture ${formatMoney(totalListSavingsMonthly)}/mo via caching, batching, and routing.`;
  } else {
    recommendationReason = `${currentModel.name} is already near-optimal for your ${taskLabel} volume and quality bar.`;
  }

  const optionPool = [...viableCandidates];
  if (!optionPool.some((c) => c.model.id === currentModel.id)) {
    optionPool.push({
      model: currentModel,
      baseCost: baselineMonthlyCost,
      tier: currentModel.taskTiers[line.taskType],
    });
  }

  const orderedOptions = [];
  const recItem = optionPool.find((o) => o.model.id === recommendedModel.id);
  if (recItem) orderedOptions.push(recItem);

  const rest = optionPool
    .filter((o) => o.model.id !== recommendedModel.id)
    .sort((a, b) => {
      if (a.model.id === currentModel.id) return -1;
      if (b.model.id === currentModel.id) return 1;
      const tierDiff = TIER_RANK[b.tier] - TIER_RANK[a.tier];
      if (tierDiff !== 0 && a.baseCost !== b.baseCost) {
        return a.baseCost - b.baseCost;
      }
      return a.baseCost - b.baseCost;
    });

  for (const item of rest) {
    if (orderedOptions.length >= 3) break;
    orderedOptions.push(item);
  }

  const topThreeOptions = orderedOptions.map((o) => ({
    modelId: o.model.id,
    modelName: o.model.name,
    providerName: o.model.providerName,
    monthlyCost: roundCents(o.baseCost),
    monthlySavingsVsCurrent: roundCents(baselineMonthlyCost - o.baseCost),
    taskTier: o.tier,
    tradeoffNote: o.model.tradeoffNote,
    isCurrent: o.model.id === currentModel.id,
    isRecommended: o.model.id === recommendedModel.id,
  }));

  return {
    lineId: line.id,
    label: line.label || TASK_TYPE_LABELS[line.taskType],
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    requestsPerMonth,
    avgInputTokens,
    avgOutputTokens,
    currentModel,
    recommendedModel,
    routerPartnerModel,
    assumedEasySplitShare,
    routingReasoning,
    cachingNote: cachingCalc.note,
    batchNote,
    baselineMonthlyCost: roundCents(baselineMonthlyCost),
    downgradeSavings: roundCents(downgradeSavings),
    cachingSavings: roundCents(cachingSavings),
    batchSavings: roundCents(batchSavings),
    routingSavings: roundCents(routingSavings),
    optimizedListMonthlyCost: roundCents(optimizedListMonthlyCost),
    totalListSavingsMonthly: roundCents(totalListSavingsMonthly),
    meterlineCommittedSavingsMonthly: roundCents(
      meterlineCommittedSavingsMonthly
    ),
    meterlineMonthlyCost: roundCents(meterlineMonthlyCost),
    totalWithMeterlineSavingsMonthly: roundCents(
      totalWithMeterlineSavingsMonthly
    ),
    recommendationReason,
    topThreeOptions,
  };
}

export function classifySavingsTier(
  totalListSavingsMonthly,
  totalWithMeterlineSavingsMonthly
) {
  if (
    totalWithMeterlineSavingsMonthly >= 1000 ||
    totalListSavingsMonthly >= 1000
  ) {
    return "high_meterline";
  }
  if (totalListSavingsMonthly < 50) {
    return "already_lean";
  }
  return "moderate";
}

export function runCostAudit(lines) {
  const breakdowns = lines.map(calculateLineBreakdown);

  const baselineMonthlyCost = roundCents(
    breakdowns.reduce((sum, l) => sum + l.baselineMonthlyCost, 0)
  );
  const downgrade = roundCents(
    breakdowns.reduce((sum, l) => sum + l.downgradeSavings, 0)
  );
  const caching = roundCents(
    breakdowns.reduce((sum, l) => sum + l.cachingSavings, 0)
  );
  const batch = roundCents(
    breakdowns.reduce((sum, l) => sum + l.batchSavings, 0)
  );
  const routing = roundCents(
    breakdowns.reduce((sum, l) => sum + l.routingSavings, 0)
  );
  const optimizedListMonthlyCost = roundCents(
    breakdowns.reduce((sum, l) => sum + l.optimizedListMonthlyCost, 0)
  );
  const totalListSavingsMonthly = roundCents(
    Math.max(0, baselineMonthlyCost - optimizedListMonthlyCost)
  );
  const meterlineCommittedSavingsMonthly = roundCents(
    breakdowns.reduce((sum, l) => sum + l.meterlineCommittedSavingsMonthly, 0)
  );
  const meterlineMonthlyCost = roundCents(
    breakdowns.reduce((sum, l) => sum + l.meterlineMonthlyCost, 0)
  );
  const totalWithMeterlineSavingsMonthly = roundCents(
    totalListSavingsMonthly + meterlineCommittedSavingsMonthly
  );

  const savingsPctList =
    baselineMonthlyCost > 0
      ? Math.round((totalListSavingsMonthly / baselineMonthlyCost) * 100)
      : 0;
  const savingsPctWithMeterline =
    baselineMonthlyCost > 0
      ? Math.round(
          (totalWithMeterlineSavingsMonthly / baselineMonthlyCost) * 100
        )
      : 0;

  return {
    lines: breakdowns,
    baselineMonthlyCost,
    optimizedListMonthlyCost,
    totalListSavingsMonthly,
    totalListSavingsAnnual: roundCents(totalListSavingsMonthly * 12),
    meterlineCommittedSavingsMonthly,
    meterlineMonthlyCost,
    totalWithMeterlineSavingsMonthly,
    totalWithMeterlineSavingsAnnual: roundCents(
      totalWithMeterlineSavingsMonthly * 12
    ),
    savingsPctList,
    savingsPctWithMeterline,
    leverTotals: {
      downgrade,
      caching,
      batch,
      routing,
      meterlineCommitted: meterlineCommittedSavingsMonthly,
    },
    savingsTier: classifySavingsTier(
      totalListSavingsMonthly,
      totalWithMeterlineSavingsMonthly
    ),
    generatedAtIso: new Date().toISOString(),
  };
}
