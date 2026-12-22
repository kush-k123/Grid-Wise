import { identificationSchema, type ApplianceIdentification } from "./appliance-scan-validation";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
export const applianceResponseSchema = {
  type: "OBJECT",
  properties: {
    category: { type: "STRING", nullable: true },
    manufacturer: { type: "STRING", nullable: true },
    model: { type: "STRING", nullable: true },
    ratedPowerW: { type: "NUMBER", nullable: true },
    annualEnergyKwh: { type: "NUMBER", nullable: true },
    voltageV: { type: "NUMBER", nullable: true },
    confidence: { type: "STRING", enum: ["high", "medium", "low"] },
    evidence: { type: "STRING", nullable: true },
  },
  required: [
    "category",
    "manufacturer",
    "model",
    "ratedPowerW",
    "annualEnergyKwh",
    "voltageV",
    "confidence",
    "evidence",
  ],
};

export class GeminiScanError extends Error {
  constructor(
    readonly category:
      | "missing_credentials"
      | "invalid_credentials"
      | "model_unavailable"
      | "rate_limited"
      | "timeout"
      | "cancelled"
      | "service_error"
      | "network_error"
      | "invalid_request"
      | "blocked"
      | "truncated"
      | "empty_response"
      | "invalid_response",
    message: string = category,
    readonly status?: number,
    readonly providerCode?: string,
    readonly providerMessage?: string,
  ) {
    super(message);
    this.name = "GeminiScanError";
  }
}

type GeminiPart = { text?: string; inline_data?: { mime_type: string; data: string } };
type GeminiResponse = {
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

function extractText(data: GeminiResponse): ApplianceIdentification {
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS") throw new GeminiScanError("truncated");
  if (
    ["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "IMAGE_SAFETY"].includes(
      candidate?.finishReason ?? "",
    )
  ) {
    throw new GeminiScanError("blocked");
  }
  const text =
    candidate?.content?.parts
      ?.flatMap((part) => (typeof part.text === "string" ? [part.text] : []))
      .join("") ?? "";
  if (!text.trim()) throw new GeminiScanError("empty_response");
  try {
    return identificationSchema.parse(JSON.parse(text));
  } catch {
    throw new GeminiScanError("invalid_response");
  }
}

function classifyStatus(
  status: number,
  providerCode?: string,
  providerMessage?: string,
): GeminiScanError {
  if (status === 401 || status === 403)
    return new GeminiScanError(
      "invalid_credentials",
      "Invalid Gemini API credentials.",
      status,
      providerCode,
      providerMessage,
    );
  if (status === 404)
    return new GeminiScanError(
      "model_unavailable",
      "The configured Gemini model was not found or is unavailable.",
      status,
      providerCode,
      providerMessage,
    );
  if (status === 429)
    return new GeminiScanError(
      "rate_limited",
      "Gemini is rate limiting requests.",
      status,
      providerCode,
      providerMessage,
    );
  if (status === 400)
    return new GeminiScanError(
      "invalid_request",
      "Gemini rejected the scan request.",
      status,
      providerCode,
      providerMessage,
    );
  return new GeminiScanError(
    "service_error",
    "Gemini API request failed.",
    status,
    providerCode,
    providerMessage,
  );
}

function safeProviderDetail(value: unknown, apiKey: string): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  return value
    .replaceAll(apiKey, "[redacted]")
    .replace(/AIza[\w-]{20,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 240);
}

function retryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function timing(model: string, stage: string, startedAt: number, attempt: number, status?: number) {
  console.info("Appliance scan timing", {
    provider: "google-gemini-developer-api",
    model,
    stage,
    attempt,
    elapsedMs: Math.round(performance.now() - startedAt),
    ...(status === undefined ? {} : { status }),
  });
}

export async function requestGeminiIdentification(
  imageDataUrl: string,
  options: {
    apiKey: string | undefined;
    model?: string;
    fetcher?: typeof fetch;
    timeoutMs?: number;
    deadlineMs?: number;
    signal?: AbortSignal;
    retries?: number;
    random?: () => number;
    sleep?: (milliseconds: number) => Promise<void>;
  },
): Promise<ApplianceIdentification> {
  if (!options.apiKey) throw new GeminiScanError("missing_credentials");
  const apiKey = options.apiKey;
  const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) throw new GeminiScanError("invalid_response", "Invalid image format.");
  const parts: GeminiPart[] = [
    {
      text: "Read this appliance information label. Extract only clearly readable details. Return null for every unreadable value. Never infer or invent specifications; wattage, voltage, and annual energy must be printed on the label. If the image is not an appliance label, set all details to null and confidence to low.",
    },
    { inline_data: { mime_type: match[1]!, data: match[2]! } },
  ];
  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      maxOutputTokens: 2048,
      thinkingConfig: { thinkingLevel: "low" },
      responseMimeType: "application/json",
      responseSchema: applianceResponseSchema,
    },
  };
  const fetcher = options.fetcher ?? fetch;
  const retries = Math.max(0, Math.min(options.retries ?? 2, 2));
  const sleep = options.sleep ?? wait;
  const startedAt = performance.now();
  const deadlineAt = startedAt + (options.deadlineMs ?? 25_000);
  timing(model, "request_start", startedAt, 1);
  const clientSignal = options.signal;
  const throwIfCancelled = () => {
    if (clientSignal?.aborted) throw new GeminiScanError("cancelled");
    if (performance.now() >= deadlineAt) throw new GeminiScanError("timeout");
  };
  for (let attempt = 0; ; attempt += 1) {
    throwIfCancelled();
    timing(model, "attempt_started", startedAt, attempt + 1);
    const remainingMs = deadlineAt - performance.now();
    const requestTimeoutMs = Math.max(1, Math.min(options.timeoutMs ?? 7_000, remainingMs));
    const controller = new AbortController();
    let abortCause: "client" | "attempt_timeout" | "deadline" | null = null;
    const abortFromClient = () => {
      abortCause = "client";
      controller.abort(clientSignal?.reason);
    };
    clientSignal?.addEventListener("abort", abortFromClient, { once: true });
    const attemptTimer = setTimeout(() => {
      abortCause = performance.now() >= deadlineAt ? "deadline" : "attempt_timeout";
      controller.abort();
    }, requestTimeoutMs);
    const delayBeforeRetry = async (suggestedDelay: number) => {
      const remaining = deadlineAt - performance.now();
      if (clientSignal?.aborted) throw new GeminiScanError("cancelled");
      if (remaining <= suggestedDelay + 500) return false;
      let abortListener: (() => void) | undefined;
      const cancelled = new Promise<false>((resolve) => {
        abortListener = () => resolve(false);
        clientSignal?.addEventListener("abort", abortListener, { once: true });
      });
      const slept = sleep(suggestedDelay).then(() => true as const);
      const completed = await Promise.race([slept, cancelled]);
      if (abortListener) clientSignal?.removeEventListener("abort", abortListener);
      if (!completed || clientSignal?.aborted) throw new GeminiScanError("cancelled");
      return performance.now() < deadlineAt;
    };
    let phase: "before_headers" | "reading_response" | "parsing_response" = "before_headers";
    try {
      const response = await fetcher(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );
      timing(model, "response_headers", startedAt, attempt + 1, response.status);
      if (!response.ok) {
        phase = "reading_response";
        const payload = (await response.json().catch(() => null)) as {
          error?: { status?: unknown; message?: unknown };
        } | null;
        const providerCode = safeProviderDetail(payload?.error?.status, apiKey);
        const providerMessage = safeProviderDetail(payload?.error?.message, apiKey);
        timing(model, "provider_error", startedAt, attempt + 1, response.status);
        const error = classifyStatus(response.status, providerCode, providerMessage);
        if (attempt < retries && [429, 500, 502, 503, 504].includes(response.status)) {
          const delay =
            retryAfterMs(response.headers.get("retry-after")) ??
            250 * 2 ** attempt + Math.floor((options.random ?? Math.random)() * 250);
          await response.body?.cancel().catch(() => undefined);
          if (await delayBeforeRetry(delay)) continue;
        }
        throw error;
      }
      phase = "reading_response";
      timing(model, "response_parse_started", startedAt, attempt + 1, response.status);
      const rawResponse = await response.text();
      phase = "parsing_response";
      let responseData: GeminiResponse;
      try {
        responseData = JSON.parse(rawResponse) as GeminiResponse;
      } catch {
        timing(model, "failure_parsing_response", startedAt, attempt + 1, response.status);
        throw new GeminiScanError("invalid_response");
      }
      timing(model, "response_parsed", startedAt, attempt + 1, response.status);
      const result = extractText(responseData);
      timing(model, "complete", startedAt, attempt + 1, response.status);
      return result;
    } catch (error) {
      if (abortCause === "client" || clientSignal?.aborted) {
        timing(model, "cancelled", startedAt, attempt + 1);
        throw new GeminiScanError("cancelled");
      }
      const timedOut = abortCause === "attempt_timeout" || abortCause === "deadline";
      const failure =
        error instanceof GeminiScanError
          ? error
          : timedOut
            ? new GeminiScanError("timeout")
            : new GeminiScanError("network_error");
      if (timedOut)
        timing(
          model,
          abortCause === "deadline" ? "deadline_exceeded" : "attempt_timeout",
          startedAt,
          attempt + 1,
        );
      timing(model, `failure_${phase}`, startedAt, attempt + 1, failure.status);
      const retryable = failure.category === "timeout" || failure.category === "network_error";
      timing(model, "attempt_failed", startedAt, attempt + 1, failure.status);
      if (retryable && attempt < retries) {
        const delay = 250 * 2 ** attempt + Math.floor((options.random ?? Math.random)() * 250);
        if (await delayBeforeRetry(delay)) continue;
      }
      if (failure.category === "timeout" && performance.now() >= deadlineAt) {
        throw new GeminiScanError("timeout");
      }
      throw failure;
    } finally {
      clearTimeout(attemptTimer);
      clientSignal?.removeEventListener("abort", abortFromClient);
    }
  }
}
