// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GEMINI_MODEL,
  GeminiScanError,
  requestGeminiIdentification,
} from "@/lib/appliance-scan-gemini";

const image = `data:image/png;base64,${Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64")}`;
const validResult = {
  category: "Refrigerator",
  manufacturer: "Example",
  model: "X1",
  ratedPowerW: 120,
  annualEnergyKwh: null,
  voltageV: 120,
  confidence: "high",
  evidence: "120 W, 120 V",
};
function ok(text: string) {
  return new Response(
    JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] }),
    { status: 200 },
  );
}

describe("direct Gemini appliance scan", () => {
  it("uses Gemini Developer API, API key header, image input, schema, and default model", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(ok(JSON.stringify(validResult)));
    await requestGeminiIdentification(image, { apiKey: "server-only-test-key", fetcher });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toContain(`/models/${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect(init?.headers).toMatchObject({ "x-goog-api-key": "server-only-test-key" });
    const body = JSON.parse(String(init?.body));
    expect(body.contents[0].parts[1].inline_data.mime_type).toBe("image/png");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe("low");
    expect(body.generationConfig.responseSchema.required).toContain("ratedPowerW");
  });

  it("uses GEMINI_MODEL selection and completes consecutive scans", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok(JSON.stringify(validResult)))
      .mockResolvedValueOnce(ok(JSON.stringify({ ...validResult, model: "X2" })));
    const first = await requestGeminiIdentification(image, {
      apiKey: "k",
      model: "gemini-test",
      fetcher,
    });
    const second = await requestGeminiIdentification(image, {
      apiKey: "k",
      model: "gemini-test",
      fetcher,
    });
    expect(first.model).toBe("X1");
    expect(second.model).toBe("X2");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]![0]).toContain("/models/gemini-test:generateContent");
  });

  it("retries a transient failure and succeeds without changing the selected image", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(ok(JSON.stringify(validResult)));
    await expect(
      requestGeminiIdentification(image, { apiKey: "k", fetcher, sleep: async () => undefined }),
    ).resolves.toMatchObject({ model: "X1" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("retries an attempt timeout when the overall deadline has time remaining", async () => {
    let calls = 0;
    const fetcher = vi.fn<typeof fetch>().mockImplementation((_input, init) => {
      calls += 1;
      if (calls > 1) return Promise.resolve(ok(JSON.stringify(validResult)));
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      });
    });
    await expect(
      requestGeminiIdentification(image, {
        apiKey: "k",
        fetcher,
        timeoutMs: 5,
        deadlineMs: 1000,
        sleep: async () => undefined,
      }),
    ).resolves.toMatchObject({ model: "X1" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("stops after the overall deadline is exhausted", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    await expect(
      requestGeminiIdentification(image, {
        apiKey: "k",
        fetcher,
        timeoutMs: 100,
        deadlineMs: 5,
        retries: 2,
      }),
    ).rejects.toMatchObject({ category: "timeout" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("stops retries immediately when the client cancels", async () => {
    const client = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
          setTimeout(() => client.abort(), 2);
        }),
    );
    await expect(
      requestGeminiIdentification(image, {
        apiKey: "k",
        fetcher,
        signal: client.signal,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ category: "cancelled" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("keeps response body parsing inside the timeout", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation((_input, init) =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: () =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
          }),
      } as Response),
    );
    await expect(
      requestGeminiIdentification(image, {
        apiKey: "k",
        fetcher,
        timeoutMs: 5,
        deadlineMs: 100,
        retries: 0,
      }),
    ).rejects.toMatchObject({ category: "timeout" });
  });

  it("honors Retry-After on transient 503 responses", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503, headers: { "Retry-After": "2" } }))
      .mockResolvedValueOnce(ok(JSON.stringify(validResult)));
    const sleep = vi.fn(async () => undefined);
    await requestGeminiIdentification(image, { apiKey: "k", fetcher, sleep });
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("uses at most two additional attempts when 503 remains unavailable", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("unavailable", { status: 503 }));
    await expect(
      requestGeminiIdentification(image, { apiKey: "k", fetcher, sleep: async () => undefined }),
    ).rejects.toMatchObject({ category: "service_error", status: 503 });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("reports missing and invalid credentials without retries", async () => {
    await expect(requestGeminiIdentification(image, { apiKey: undefined })).rejects.toMatchObject({
      category: "missing_credentials",
    });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("denied", { status: 401 }));
    await expect(
      requestGeminiIdentification(image, { apiKey: "bad", fetcher }),
    ).rejects.toMatchObject({ category: "invalid_credentials", status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("classifies missing models and invalid requests without retrying", async () => {
    const notFound = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("not found", { status: 404 }));
    await expect(
      requestGeminiIdentification(image, { apiKey: "k", fetcher: notFound }),
    ).rejects.toMatchObject({ category: "model_unavailable", status: 404 });
    const badRequest = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("bad request", { status: 400 }));
    await expect(
      requestGeminiIdentification(image, { apiKey: "k", fetcher: badRequest }),
    ).rejects.toMatchObject({ category: "invalid_request", status: 400 });
    expect(notFound).toHaveBeenCalledTimes(1);
    expect(badRequest).toHaveBeenCalledTimes(1);
  });

  it("handles rate limits and request timeout distinctly", async () => {
    const limited = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("slow down", { status: 429 }));
    await expect(
      requestGeminiIdentification(image, { apiKey: "k", fetcher: limited }),
    ).rejects.toMatchObject({ category: "rate_limited", status: 429 });
    const timeout = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    await expect(
      requestGeminiIdentification(image, {
        apiKey: "k",
        fetcher: timeout,
        timeoutMs: 5,
        retries: 0,
      }),
    ).rejects.toMatchObject({ category: "timeout" });
  });

  it("rejects invalid, empty, truncated, and blocked model responses", async () => {
    for (const [response, category] of [
      [ok("{"), "invalid_response"],
      [ok(""), "empty_response"],
      [
        new Response(
          JSON.stringify({
            candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{" }] } }],
          }),
          { status: 200 },
        ),
        "truncated",
      ],
      [
        new Response(
          JSON.stringify({ candidates: [{ finishReason: "SAFETY", content: { parts: [] } }] }),
          { status: 200 },
        ),
        "blocked",
      ],
    ] as const) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
      await expect(
        requestGeminiIdentification(image, { apiKey: "k", fetcher }),
      ).rejects.toMatchObject({ category });
    }
  });

  it("does not make a request for an invalid image or missing key", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      requestGeminiIdentification("data:image/gif;base64,AA==", { apiKey: "k", fetcher }),
    ).rejects.toBeInstanceOf(GeminiScanError);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
