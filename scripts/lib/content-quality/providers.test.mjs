import assert from "node:assert/strict";
import test from "node:test";
import {
  OpenAICompatibleProvider,
  ProviderCallError,
  ProviderPool,
} from "./providers.mjs";

const completion = (content = '{"findings":[]}') =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        "x-request-id": "req-0123",
      },
    },
  );

const requestArgs = {
  model: "test-model",
  messages: [{ role: "user", content: "review this record" }],
  maxTokens: 50,
  temperature: 0,
};

test("OpenAI-compatible adapter targets chat completions and keeps keys out of results", async () => {
  const key = "test-secret-key-that-must-not-be-in-results";
  let request;
  const provider = new OpenAICompatibleProvider({
    name: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    apiKey: key,
    minIntervalMs: 0,
    maxAttempts: 1,
    fetchImpl: async (url, init) => {
      request = { url: String(url), init, body: JSON.parse(init.body) };
      return completion();
    },
  });
  const result = await provider.complete(requestArgs);
  assert.equal(
    request.url,
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  );
  assert.equal(request.init.headers.authorization, `Bearer ${key}`);
  assert.equal(request.body.model, "test-model");
  assert.equal(request.body.messages[0].content, "review this record");
  assert.equal("response_format" in request.body, false);
  assert.equal(result.provider, "gemini");
  assert.equal(result.text, '{"findings":[]}');
  assert.equal(result.usage.totalTokens, 15);
  assert.equal(JSON.stringify(result).includes(key), false);
  assert.equal(provider.endpoint.endsWith("/chat/completions"), true);
});

test("provider adapter validates HTTPS endpoints and request bounds without echoing secrets", async () => {
  assert.throws(
    () =>
      new OpenAICompatibleProvider({
        name: "nvidia",
        baseUrl: "http://example.test/v1",
        apiKey: "secret",
      }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      new OpenAICompatibleProvider({
        name: "openai-compatible",
        baseUrl: "https://example.test/v1?key=hidden",
        apiKey: "secret",
      }),
    /HTTPS endpoint/,
  );
  assert.throws(
    () =>
      new OpenAICompatibleProvider({
        name: "unknown",
        baseUrl: "https://example.test/v1",
        apiKey: "secret",
      }),
    /Unsupported provider/,
  );
  const provider = new OpenAICompatibleProvider({
    name: "openai-compatible",
    baseUrl: "https://example.test/v1",
    apiKey: "secret",
    minIntervalMs: 0,
    maxAttempts: 1,
    fetchImpl: async () => completion(),
  });
  await assert.rejects(
    provider.complete({ ...requestArgs, maxTokens: 0 }),
    (error) =>
      error instanceof ProviderCallError && error.kind === "invalid_request",
  );
});

test("429 responses honor bounded Retry-After and retry before succeeding", async () => {
  const delays = [];
  let requests = 0;
  const provider = new OpenAICompatibleProvider({
    name: "nvidia",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    apiKey: "secret",
    minIntervalMs: 0,
    maxAttempts: 2,
    retryBaseMs: 0,
    sleep: async (milliseconds) => delays.push(milliseconds),
    fetchImpl: async () => {
      requests += 1;
      if (requests === 1) {
        return new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "0.25" },
        });
      }
      return completion("ok");
    },
  });
  const result = await provider.complete(requestArgs);
  assert.equal(requests, 2);
  assert.deepEqual(delays, [250]);
  assert.equal(result.attempts, 2);
});

test("per-provider rate gates pace concurrent calls", async () => {
  const started = [];
  const provider = new OpenAICompatibleProvider({
    name: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: "secret",
    minIntervalMs: 25,
    maxAttempts: 1,
    fetchImpl: async () => {
      started.push(Date.now());
      return completion();
    },
  });
  await Promise.all([
    provider.complete(requestArgs),
    provider.complete(requestArgs),
  ]);
  assert.equal(started.length, 2);
  assert.ok(started[1] - started[0] >= 15);
});

test("request timeouts and caller cancellation are classified without leaking transport errors", async () => {
  const provider = new OpenAICompatibleProvider({
    name: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    apiKey: "secret",
    timeoutMs: 1000,
    minIntervalMs: 0,
    maxAttempts: 1,
    fetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        const fail = () => reject(new Error("private transport details"));
        if (init.signal.aborted) fail();
        else init.signal.addEventListener("abort", fail, { once: true });
      }),
  });
  const keepAlive = setTimeout(() => {}, 1100);
  try {
    await assert.rejects(
      provider.complete(requestArgs),
      (error) =>
        error.kind === "timeout" &&
        !error.message.includes("private transport details"),
    );
  } finally {
    clearTimeout(keepAlive);
  }
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    provider.complete({ ...requestArgs, signal: controller.signal }),
    (error) => error.kind === "cancelled",
  );
});

test("hard provider errors are not retried and provider response bodies are never exposed", async () => {
  let requests = 0;
  const provider = new OpenAICompatibleProvider({
    name: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: "secret",
    minIntervalMs: 0,
    maxAttempts: 4,
    retryBaseMs: 0,
    fetchImpl: async () => {
      requests += 1;
      return new Response("do not expose provider details", { status: 400 });
    },
  });
  await assert.rejects(provider.complete(requestArgs), (error) => {
    assert.equal(error.kind, "rejected");
    assert.equal(error.statusCode, 400);
    assert.equal(error.message.includes("provider details"), false);
    return true;
  });
  assert.equal(requests, 1);
});

test("malformed provider JSON and unexpected chat response shapes become safe errors", async () => {
  for (const fetchImpl of [
    async () => new Response("not json", { status: 200 }),
    async () => new Response(JSON.stringify({ choices: [] }), { status: 200 }),
  ]) {
    const provider = new OpenAICompatibleProvider({
      name: "openai-compatible",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "secret",
      minIntervalMs: 0,
      maxAttempts: 1,
      fetchImpl,
    });
    await assert.rejects(
      provider.complete(requestArgs),
      (error) =>
        error instanceof ProviderCallError && error.kind === "invalid_response",
    );
  }
});

test("provider fallback is ordered, model selection is per language, and errors redact credentials", async () => {
  const calls = [];
  const geminiError = new ProviderCallError("rate_limited", {
    provider: "gemini",
  });
  const pool = new ProviderPool({
    providers: new Map([
      [
        "gemini",
        {
          env: {
            CONTENT_QUALITY_GEMINI_MODEL_EN: "gemini-english",
            CONTENT_QUALITY_GEMINI_MODEL_TE: "gemini-telugu",
          },
          adapter: {
            complete: async () => {
              calls.push("gemini");
              throw geminiError;
            },
          },
        },
      ],
      [
        "nvidia",
        {
          env: {
            CONTENT_QUALITY_NVIDIA_MODEL_EN: "nemotron-english",
            CONTENT_QUALITY_NVIDIA_MODEL_TE: "nemotron-telugu",
          },
          adapter: {
            complete: async (request) => {
              calls.push(`nvidia:${request.model}`);
              return {
                text: "ok",
                provider: "nvidia",
                model: request.model,
                attempts: 1,
                fallbackFailures: [],
              };
            },
          },
        },
      ],
    ]),
    order: ["gemini", "nvidia"],
    agentOrders: { translation_quality: ["gemini", "nvidia"] },
    secretValues: ["private-key-token-value"],
  });
  const result = await pool.complete("translation_quality", "te", {
    messages: [],
  });
  assert.deepEqual(calls, ["gemini", "nvidia:nemotron-telugu"]);
  assert.equal(result.provider, "nvidia");
  assert.equal(result.model, "nemotron-telugu");
  assert.equal(result.fallbackFailures[0].kind, "rate_limited");
  assert.deepEqual(
    pool.describeAgent("translation_quality", "te").map(({ model }) => model),
    ["gemini-telugu", "nemotron-telugu"],
  );
  assert.deepEqual(pool.configuredProviders("translation_quality", "te"), [
    "gemini",
    "nvidia",
  ]);
  assert.equal(
    pool.redact({ nested: "private-key-token-value" }).nested,
    "[REDACTED]",
  );
  assert.equal(
    JSON.stringify(result).includes("private-key-token-value"),
    false,
  );
});

test("environment configuration supports Gemini, NVIDIA, and generic OpenAI-compatible models without printing keys", () => {
  const pool = ProviderPool.fromEnvironment(
    {
      CONTENT_QUALITY_PROVIDER_ORDER: "nvidia,gemini,openai-compatible",
      CONTENT_QUALITY_NVIDIA_API_KEY: "nvidia-key-value-secret",
      CONTENT_QUALITY_NVIDIA_MODEL_EN: "nvidia/example-model",
      CONTENT_QUALITY_GEMINI_API_KEY: "gemini-key-value-secret",
      CONTENT_QUALITY_GEMINI_MODEL_TE: "gemini-telugu-model",
      CONTENT_QUALITY_OPENAI_API_KEY: "openai-key-value-secret",
      CONTENT_QUALITY_OPENAI_MODEL_HI: "compatible-hindi-model",
      CONTENT_QUALITY_OPENAI_BASE_URL: "https://compatible.example/v1",
      CONTENT_QUALITY_MIN_INTERVAL_MS: "0",
      CONTENT_QUALITY_TIMEOUT_MS: "5000",
      CONTENT_QUALITY_MAX_ATTEMPTS: "2",
    },
    { fetchImpl: async () => completion(), minIntervalMs: 0 },
  );
  assert.deepEqual(pool.configuredProviders(), [
    "nvidia",
    "gemini",
    "openai-compatible",
  ]);
  assert.equal(pool.modelFor("gemini", "te"), "gemini-telugu-model");
  assert.equal(
    pool.modelFor("openai-compatible", "hi"),
    "compatible-hindi-model",
  );
  assert.equal(pool.modelFor("nvidia", "te"), null);
  assert.equal(
    JSON.stringify(pool.configuredProviders()).includes("secret"),
    false,
  );
});
