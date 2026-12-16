import { Router } from "express";
import { IntakeRequestSchema } from "../../shared/validation/schemas.js";
import {
  DailySpendGuard,
  extractClientIp,
  intakeRateLimiter,
} from "../lib/abuse.js";
import { createPersistentSpendStore } from "../lib/db.js";
import { extractWorkloadWithLlm } from "../lib/intakeLlm.js";

export function createIntakeRouter() {
  const router = Router();
  const spendGuard = new DailySpendGuard(
    Number(process.env.DAILY_LLM_SPEND_CAP_USD || 5.0),
    0.005,
    createPersistentSpendStore()
  );

  router.post("/", async (req, res) => {
    const ip = extractClientIp(req.headers, req.ip);
    const rate = intakeRateLimiter.check(ip);

    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        failureReason: "rate_limited",
        message: `Too many AI parse requests from your IP. Wait ${rate.retryAfterSeconds}s or use the manual workload editor below.`,
      });
      return;
    }

    const parsedBody = IntakeRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        ok: false,
        failureReason: "validation_error",
        message:
          parsedBody.error.issues[0]?.message ?? "Invalid description input.",
      });
      return;
    }

    const reservation = await spendGuard.tryReserve();
    if (!reservation.allowed) {
      res.status(429).json({
        ok: false,
        failureReason: "budget_exceeded",
        message:
          "Daily AI intake budget cap ($5/day) has been reached. Please enter your workload manually below — all cost calculations still work 100%.",
      });
      return;
    }

    const outcome = await extractWorkloadWithLlm(parsedBody.data.description);
    if (outcome.estimatedCostUsd !== undefined) {
      await spendGuard.reconcileActualSpend(outcome.estimatedCostUsd);
    } else if (
      outcome.failureReason === "disabled" ||
      outcome.failureReason === "missing_api_key"
    ) {
      await spendGuard.reconcileActualSpend(0);
    }

    if (!outcome.ok) {
      res.status(200).json({
        ok: false,
        failureReason: outcome.failureReason,
        message: outcome.message,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      lines: outcome.lines,
      providerUsed: outcome.providerUsed,
    });
  });

  return router;
}
