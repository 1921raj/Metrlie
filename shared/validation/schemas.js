import { z } from "zod";
import { MODEL_BY_ID } from "../catalog/models.js";

export const MAX_INTAKE_CHARS = 2500;
export const MAX_WORKLOAD_LINES = 10;

export const TaskTypeSchema = z.enum([
  "chat",
  "classification",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic",
]);

export const QualityRequirementSchema = z.enum([
  "frontier",
  "balanced",
  "cheapest",
]);

export const WorkloadLineSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  currentModelId: z
    .string()
    .refine((id) => Boolean(MODEL_BY_ID[id]), "Unknown model ID"),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(2_000_000),
  avgOutputTokens: z.number().finite().min(1).max(500_000),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPct: z.number().finite().min(0).max(100),
  batchEligiblePct: z.number().finite().min(0).max(100),
  inferredFields: z.array(z.string()).optional(),
});

export const WorkloadListSchema = z
  .array(WorkloadLineSchema)
  .min(1)
  .max(MAX_WORKLOAD_LINES);

export const IntakeRequestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, "Please enter at least 10 characters describing your workload.")
    .max(
      MAX_INTAKE_CHARS,
      `Description must be ${MAX_INTAKE_CHARS} characters or fewer.`
    ),
});

export const INFERRED_FIELD_NAMES = [
  "currentModelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixPct",
  "batchEligiblePct",
];

/** Strict schema for validating raw JSON returned by the LLM intake model */
export const LlmIntakeLineSchema = z.object({
  label: z.string().trim().min(1).max(100).optional(),
  currentModelId: z.string().refine((id) => Boolean(MODEL_BY_ID[id]), {
    message: "currentModelId must match a supported catalog model ID",
  }),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(1_000_000),
  avgOutputTokens: z.number().finite().min(1).max(200_000),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPct: z.number().finite().min(0).max(100),
  batchEligiblePct: z.number().finite().min(0).max(100),
  inferredFields: z.array(z.enum(INFERRED_FIELD_NAMES)).default([]),
});

export const LlmIntakeResponseSchema = z.object({
  lines: z.array(LlmIntakeLineSchema).min(1).max(MAX_WORKLOAD_LINES),
});

export const LeadCaptureSchema = z.object({
  reportId: z.string().min(4).max(64).optional(),
  workloadLines: WorkloadListSchema,
  email: z.string().trim().email("Please enter a valid work email address."),
  companyName: z.string().trim().max(120).optional().default(""),
  role: z.string().trim().max(80).optional().default(""),
  monthlySpendBand: z
    .enum([
      "under_100",
      "100_to_1000",
      "1000_to_5000",
      "5000_to_25000",
      "over_25000",
      "",
    ])
    .optional()
    .default(""),
  intent: z
    .enum(["save_report", "book_meterline_call", "price_drop_alert"])
    .optional()
    .default("save_report"),
  website: z.string().max(200).optional().default(""),
});

export const CreateReportSchema = z.object({
  workloadLines: WorkloadListSchema,
});
