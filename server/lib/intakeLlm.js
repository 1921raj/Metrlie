import { MODELS, TASK_TYPE_LABELS } from "../../shared/catalog/models.js";
import { LlmIntakeResponseSchema } from "../../shared/validation/schemas.js";

const CATALOG_IDS = MODELS.map((m) => m.id).join(", ");

export function buildIntakeSystemPrompt() {
  return `Convert the user's LLM workload description into JSON: {"lines":[...]}.
If multiple jobs are mentioned (e.g. bot + nightly job + summariser), output a SEPARATE object in "lines" for each job.

Allowed "currentModelId" values: ${CATALOG_IDS}
Hints: GPT-4/GPT-4o/GPT-4-class->"openai/gpt-4.1"; GPT-5->"openai/gpt-5.2"; GPT-5-mini->"openai/gpt-5-mini"; Claude/Sonnet->"anthropic/claude-sonnet-5.5"; Opus->"anthropic/claude-opus-5.5"; Haiku->"anthropic/claude-haiku-5.5"; Gemini Pro->"google/gemini-3-pro"; Gemini Flash->"google/gemini-3-flash"; Llama 70B->"together/llama-3.3-70b-turbo".

"taskType": "chat"|"classification"|"summarisation"|"code_generation"|"rag_qa"|"agentic"
"qualityRequirement": "frontier"|"balanced"|"cheapest" (default "balanced"; "cheapest" for bulk tagging)
Defaults when omitted (include every defaulted key in "inferredFields"):
- avgInputTokens: chat=1800(2800 long prompt), classification=500, summarisation=3000, code_generation=2500, rag_qa=3500, agentic=4000
- avgOutputTokens: chat=350, classification=80, summarisation=400, code_generation=600, rag_qa=300, agentic=700
- repeatedPrefixPct: 60 if system prompt/shared context mentioned, else 25(chat/rag/agentic) or 10
- batchEligiblePct: 90 if nightly/offline/batch/async, else 10

Valid "inferredFields": ["currentModelId","requestsPerMonth","avgInputTokens","avgOutputTokens","taskType","qualityRequirement","repeatedPrefixPct","batchEligiblePct"]
Output JSON example:
{"lines":[{"label":"Support bot","currentModelId":"openai/gpt-4.1","requestsPerMonth":40000,"avgInputTokens":2800,"avgOutputTokens":350,"taskType":"chat","qualityRequirement":"balanced","repeatedPrefixPct":60,"batchEligiblePct":10,"inferredFields":["avgInputTokens","avgOutputTokens","qualityRequirement"]}]}`;
}

/**
 * Extracts and validates LLM JSON output against LlmIntakeResponseSchema.
 * Strips optional <think>...</think> reasoning blocks (e.g., Qwen3) and markdown fences.
 */
export function parseLlmIntakeJson(rawText) {
  let cleaned = String(rawText || "").trim();
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/i, "")
      .trim();
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: "LLM output was not valid JSON." };
  }

  const result = LlmIntakeResponseSchema.safeParse(parsedJson);
  if (!result.success) {
    return {
      ok: false,
      error: result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    };
  }

  return { ok: true, data: result.data };
}

export function mapValidatedToWorkloadLines(validated) {
  return validated.lines.map((line, idx) => ({
    id: `line_${idx + 1}_${Date.now()}`,
    label: line.label || TASK_TYPE_LABELS[line.taskType] || `Workload ${idx + 1}`,
    currentModelId: line.currentModelId,
    requestsPerMonth: Math.round(line.requestsPerMonth),
    avgInputTokens: Math.round(line.avgInputTokens),
    avgOutputTokens: Math.round(line.avgOutputTokens),
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    repeatedPrefixPct: Math.round(line.repeatedPrefixPct),
    batchEligiblePct: Math.round(line.batchEligiblePct),
    inferredFields: line.inferredFields,
  }));
}

async function callGeminiIntake(description, apiKey) {
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildIntakeSystemPrompt() }] },
      contents: [{ role: "user", parts: [{ text: description }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1200,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(8500),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const json = await response.json();
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const inTok = json.usageMetadata?.promptTokenCount ?? 600;
  const outTok = json.usageMetadata?.candidatesTokenCount ?? 300;
  const estimatedCostUsd = (inTok * 0.25 + outTok * 1.5) / 1_000_000;

  return { rawText, estimatedCostUsd, providerUsed: `gemini:${model}` };
}

async function callOpenAiIntake(description, apiKey) {
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-5-nano";
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: buildIntakeSystemPrompt() },
        { role: "user", content: description },
      ],
    }),
    signal: AbortSignal.timeout(8500),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const json = await response.json();
  const rawText = json.choices?.[0]?.message?.content ?? "";
  const inTok = json.usage?.prompt_tokens ?? 600;
  const outTok = json.usage?.completion_tokens ?? 300;
  const estimatedCostUsd = (inTok * 0.25 + outTok * 2.0) / 1_000_000;

  return { rawText, estimatedCostUsd, providerUsed: `openai:${model}` };
}

async function callOllamaIntake(description) {
  const baseUrl = (
    process.env.OLLAMA_BASE_URL?.trim() || "http://localhost:11434"
  ).replace(/\/$/, "");
  const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:1.5b";
  const body = {
    model,
    stream: false,
    format: "json",
    keep_alive: "10m",
    options: {
      temperature: 0.1,
      num_ctx: 2048,
      num_predict: 850,
    },
    messages: [
      { role: "system", content: buildIntakeSystemPrompt() },
      { role: "user", content: description },
    ],
  };
  if (model.toLowerCase().startsWith("qwen3")) {
    body.think = false;
  }

  const timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS || 120000);
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(
      Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 120000
    ),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Ollama HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const json = await response.json();
  const rawText = json.message?.content ?? "";
  return {
    rawText,
    estimatedCostUsd: 0,
    providerUsed: `ollama:${model}`,
  };
}

export function resolveActiveIntakeProvider() {
  if (process.env.DISABLE_AI_INTAKE === "true") {
    return null;
  }

  const preferred = (process.env.LLM_PROVIDER || "auto").trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const ollamaConfigured = Boolean(
    process.env.OLLAMA_MODEL?.trim() || process.env.OLLAMA_BASE_URL?.trim()
  );

  if (preferred === "ollama") return "ollama";
  if (preferred === "gemini" && geminiKey) return "gemini";
  if (preferred === "openai" && openaiKey) return "openai";

  if (geminiKey) return "gemini";
  if (openaiKey) return "openai";
  if (ollamaConfigured) return "ollama";
  return null;
}

export async function extractWorkloadWithLlm(description) {
  if (process.env.DISABLE_AI_INTAKE === "true") {
    return {
      ok: false,
      failureReason: "disabled",
      message:
        "AI intake is currently turned off. Please enter or edit your workload lines manually below.",
    };
  }

  const provider = resolveActiveIntakeProvider();
  if (!provider) {
    return {
      ok: false,
      failureReason: "missing_api_key",
      message:
        "No LLM provider is configured (set GEMINI_API_KEY, OPENAI_API_KEY, or OLLAMA_MODEL). Use the manual workload builder below.",
    };
  }

  try {
    let result;
    if (provider === "gemini") {
      result = await callGeminiIntake(
        description,
        process.env.GEMINI_API_KEY.trim()
      );
    } else if (provider === "openai") {
      result = await callOpenAiIntake(
        description,
        process.env.OPENAI_API_KEY.trim()
      );
    } else {
      result = await callOllamaIntake(description);
    }

    const parsed = parseLlmIntakeJson(result.rawText);
    if (!parsed.ok) {
      return {
        ok: false,
        estimatedCostUsd: result.estimatedCostUsd,
        providerUsed: result.providerUsed,
        failureReason: "invalid_llm_output",
        message:
          "The AI response did not pass schema validation. Please adjust or fill your workload manually.",
      };
    }

    return {
      ok: true,
      lines: mapValidatedToWorkloadLines(parsed.data),
      providerUsed: result.providerUsed,
      estimatedCostUsd: result.estimatedCostUsd,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.warn(`[intakeLlm] Provider "${provider}" failed: ${errMsg}`);
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      failureReason: isTimeout ? "timeout" : "provider_error",
      message: isTimeout
        ? "AI intake timed out. Switched cleanly to the manual workload editor."
        : "AI intake encountered a temporary upstream error. Please use the manual workload editor.",
    };
  }
}
