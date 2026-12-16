/**
 * Sliding-window per-IP rate limiter.
 * Keeps bounded in-memory request timestamps per key with automatic pruning.
 */
export class SlidingWindowRateLimiter {
  constructor(maxRequests, windowMs) {
    this.hits = new Map();
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key, nowMs = Date.now()) {
    const cutoff = nowMs - this.windowMs;
    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestInWindow + this.windowMs - nowMs) / 1000)
      );
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    recent.push(nowMs);
    this.hits.set(key, recent);

    if (this.hits.size > 5000) {
      for (const [k, timestamps] of this.hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  reset() {
    this.hits.clear();
  }
}

export const intakeRateLimiter = new SlidingWindowRateLimiter(15, 10 * 60 * 1000);
export const leadRateLimiter = new SlidingWindowRateLimiter(20, 10 * 60 * 1000);

/**
 * Hard daily USD spend guard for the server LLM key.
 * Reserves an upper-bound estimate before dispatching an LLM call so concurrent
 * requests cannot exceed the configured $5/day cap.
 */
export class DailySpendGuard {
  constructor(
    capUsd = Number(process.env.DAILY_LLM_SPEND_CAP_USD || 5.0),
    reservedCostUsd = 0.005,
    store = createInMemorySpendStore()
  ) {
    this.capUsd = Number.isFinite(capUsd) && capUsd > 0 ? capUsd : 5.0;
    this.reservedCostUsd = reservedCostUsd;
    this.store = store;
  }

  static utcDateKey(date = new Date()) {
    return date.toISOString().slice(0, 10);
  }

  async tryReserve(utcDate = DailySpendGuard.utcDateKey()) {
    const current = await this.store.getSpend(utcDate);
    if (current + this.reservedCostUsd > this.capUsd) {
      return { allowed: false, currentSpendUsd: current, capUsd: this.capUsd };
    }
    const updated = await this.store.addSpend(utcDate, this.reservedCostUsd);
    return { allowed: true, currentSpendUsd: updated, capUsd: this.capUsd };
  }

  async reconcileActualSpend(actualUsd, utcDate = DailySpendGuard.utcDateKey()) {
    const delta = actualUsd - this.reservedCostUsd;
    if (Math.abs(delta) < 1e-9) {
      return this.store.getSpend(utcDate);
    }
    return this.store.addSpend(utcDate, delta);
  }
}

export function createInMemorySpendStore() {
  const spendByDate = new Map();
  return {
    async getSpend(utcDate) {
      return spendByDate.get(utcDate) ?? 0;
    },
    async addSpend(utcDate, amountUsd) {
      const next = Math.max(0, (spendByDate.get(utcDate) ?? 0) + amountUsd);
      spendByDate.set(utcDate, next);
      return next;
    },
  };
}

export function extractClientIp(headers, fallbackIp) {
  const forwarded = headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return fallbackIp || "127.0.0.1";
}
