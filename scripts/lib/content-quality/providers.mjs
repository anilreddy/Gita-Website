import { createHash } from "node:crypto";
import { QUALITY_LANGUAGES, QUALITY_PROVIDER_NAMES } from "./languages.mjs";

const DEFAULT_BASE_URLS = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  nvidia: "https://integrate.api.nvidia.com/v1",
  "openai-compatible": "https://api.openai.com/v1",
};
const MAX_PROVIDER_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 60_000;

export class ProviderCallError extends Error {
  constructor(
    kind,
    { provider = null, statusCode = null, requestId = null } = {},
  ) {
    super(`Content-quality provider request failed (${kind}).`);
    this.name = "ProviderCallError";
    this.kind = kind;
    this.provider = provider;
    this.statusCode = statusCode;
    this.requestId = sanitizeRequestId(requestId);
  }
}

function sanitizeRequestId(value) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 100);
  return cleaned || null;
}

function parseRetryAfter(value, now = Date.now()) {
  const header = String(value ?? "").trim();
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_DELAY_MS, seconds * 1000);
  }
  const date = Date.parse(header);
  return Number.isFinite(date)
    ? Math.min(MAX_RETRY_DELAY_MS, Math.max(0, date - now))
    : null;
}

function validatedEndpoint(baseUrl) {
  let parsed;
  try {
    parsed = new URL(String(baseUrl ?? "").trim());
  } catch {
    throw new TypeError("Provider base URL is invalid.");
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname.split("/").includes("..")
  ) {
    throw new TypeError(
      "Provider base URL must be an HTTPS endpoint without credentials, query, or fragment.",
    );
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  parsed.pathname = normalizedPath.endsWith("/chat/completions")
    ? normalizedPath
    : `${normalizedPath}/chat/completions`;
  return parsed.toString();
}

async function readBoundedResponse(response) {
  const contentLength = Number(response.headers?.get?.("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_PROVIDER_RESPONSE_BYTES
  ) {
    await response.body?.cancel?.();
    throw new ProviderCallError("invalid_response");
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).length > MAX_PROVIDER_RESPONSE_BYTES) {
      throw new ProviderCallError("invalid_response");
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PROVIDER_RESPONSE_BYTES) {
        await reader.cancel();
        throw new ProviderCallError("invalid_response");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock?.();
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(merged);
}

function parseProviderText(body) {
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const text = content
      .filter((part) => part && typeof part.text === "string")
      .map((part) => part.text)
      .join("");
    if (text) return text;
  }
  throw new ProviderCallError("invalid_response");
}

function providerErrorKind(status) {
  if (status === 429) return "rate_limited";
  if (status === 408 || status === 425 || status >= 500) return "unavailable";
  if (status >= 400) return "rejected";
  return "invalid_response";
}

class RateGate {
  #queue = Promise.resolve();
  #nextRequestAt = 0;

  constructor({
    minIntervalMs = 1000,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = {}) {
    this.minIntervalMs = minIntervalMs;
    this.sleep = sleep;
  }

  async wait() {
    let release;
    const previous = this.#queue;
    this.#queue = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      const delay = Math.max(0, this.#nextRequestAt - Date.now());
      if (delay > 0) await this.sleep(delay);
      this.#nextRequestAt = Date.now() + this.minIntervalMs;
    } finally {
      release();
    }
  }
}

export class OpenAICompatibleProvider {
  #apiKey;

  constructor({
    name,
    baseUrl,
    apiKey,
    timeoutMs = 45_000,
    minIntervalMs = 1000,
    maxAttempts = MAX_ATTEMPTS,
    fetchImpl = fetch,
    sleep,
    retryBaseMs = 1000,
  }) {
    if (!QUALITY_PROVIDER_NAMES.includes(name)) {
      throw new TypeError(`Unsupported provider name: ${String(name)}.`);
    }
    const key = String(apiKey ?? "").trim();
    if (!key || key.length > 4096 || /[\r\n]/.test(key)) {
      throw new TypeError("Provider API key is missing or invalid.");
    }
    if (
      !Number.isInteger(timeoutMs) ||
      timeoutMs < 1000 ||
      timeoutMs > 180_000
    ) {
      throw new TypeError("Provider timeout must be 1000–180000 milliseconds.");
    }
    if (
      !Number.isInteger(minIntervalMs) ||
      minIntervalMs < 0 ||
      minIntervalMs > 120_000
    ) {
      throw new TypeError(
        "Provider rate interval must be 0–120000 milliseconds.",
      );
    }
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) {
      throw new TypeError("Provider maxAttempts must be between 1 and 5.");
    }
    this.name = name;
    this.endpoint = validatedEndpoint(baseUrl);
    this.#apiKey = key;
    this.timeoutMs = timeoutMs;
    this.maxAttempts = maxAttempts;
    this.fetchImpl = fetchImpl;
    this.retryBaseMs = Math.max(0, Math.min(30_000, retryBaseMs));
    this.rateGate = new RateGate({ minIntervalMs, sleep });
  }

  async complete({
    model,
    messages,
    maxTokens = 1800,
    temperature = 0.1,
    responseFormat = null,
    signal: parentSignal,
  }) {
    const selectedModel = String(model ?? "").trim();
    if (
      !selectedModel ||
      selectedModel.length > 256 ||
      /[\r\n]/.test(selectedModel)
    ) {
      throw new ProviderCallError("invalid_request", { provider: this.name });
    }
    if (
      !Number.isInteger(maxTokens) ||
      maxTokens < 1 ||
      maxTokens > 16_000 ||
      !Number.isFinite(temperature) ||
      temperature < 0 ||
      temperature > 2 ||
      !Array.isArray(messages) ||
      messages.length < 1 ||
      messages.length > 8 ||
      messages.some(
        (message) =>
          !message ||
          !["system", "user", "assistant"].includes(message.role) ||
          typeof message.content !== "string",
      )
    ) {
      throw new ProviderCallError("invalid_request", { provider: this.name });
    }
    const request = {
      model: selectedModel,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: false,
    };
    if (responseFormat && typeof responseFormat === "object") {
      request.response_format = responseFormat;
    }
    const body = JSON.stringify(request);
    if (Buffer.byteLength(body, "utf8") > 256_000) {
      throw new ProviderCallError("invalid_request", { provider: this.name });
    }
    let lastError = null;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      await this.rateGate.wait();
      const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
      const signal = parentSignal
        ? AbortSignal.any([parentSignal, timeoutSignal])
        : timeoutSignal;
      let response;
      try {
        response = await this.fetchImpl(this.endpoint, {
          method: "POST",
          headers: {
            authorization: `Bearer ${this.#apiKey}`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body,
          signal,
        });
      } catch {
        const kind = signal.aborted
          ? parentSignal?.aborted
            ? "cancelled"
            : "timeout"
          : "unavailable";
        lastError = new ProviderCallError(kind, { provider: this.name });
        if (attempt < this.maxAttempts && kind !== "cancelled") {
          await this.#backoff(attempt);
          continue;
        }
        throw lastError;
      }

      let raw;
      try {
        raw = await readBoundedResponse(response);
      } catch (error) {
        if (error instanceof ProviderCallError) {
          lastError = new ProviderCallError(error.kind, {
            provider: this.name,
            statusCode: response.status,
            requestId:
              response.headers?.get?.("x-request-id") ??
              response.headers?.get?.("request-id"),
          });
        } else {
          lastError = new ProviderCallError("invalid_response", {
            provider: this.name,
            statusCode: response.status,
          });
        }
        if (attempt < this.maxAttempts) {
          await this.#backoff(attempt);
          continue;
        }
        throw lastError;
      }

      if (!response.ok) {
        const kind = providerErrorKind(response.status);
        const requestId =
          response.headers?.get?.("x-request-id") ??
          response.headers?.get?.("request-id") ??
          response.headers?.get?.("x-goog-request-id");
        lastError = new ProviderCallError(kind, {
          provider: this.name,
          statusCode: response.status,
          requestId,
        });
        if (
          attempt < this.maxAttempts &&
          ["rate_limited", "unavailable"].includes(kind)
        ) {
          const retryAfter = parseRetryAfter(
            response.headers?.get?.("retry-after"),
          );
          await this.#backoff(attempt, retryAfter);
          continue;
        }
        throw lastError;
      }

      let decoded;
      try {
        decoded = JSON.parse(raw);
      } catch {
        throw new ProviderCallError("invalid_response", {
          provider: this.name,
          statusCode: response.status,
        });
      }
      let text;
      try {
        text = parseProviderText(decoded);
      } catch {
        throw new ProviderCallError("invalid_response", {
          provider: this.name,
          statusCode: response.status,
        });
      }
      if (!text.trim() || text.length > 64_000) {
        throw new ProviderCallError("invalid_response", {
          provider: this.name,
          statusCode: response.status,
        });
      }
      return {
        text: text.trim(),
        provider: this.name,
        model: selectedModel,
        usage: {
          inputTokens: Number(decoded?.usage?.prompt_tokens) || null,
          outputTokens: Number(decoded?.usage?.completion_tokens) || null,
          totalTokens: Number(decoded?.usage?.total_tokens) || null,
        },
        attempts: attempt,
        requestId: sanitizeRequestId(
          response.headers?.get?.("x-request-id") ??
            response.headers?.get?.("request-id") ??
            response.headers?.get?.("x-goog-request-id"),
        ),
      };
    }
    throw (
      lastError ?? new ProviderCallError("unavailable", { provider: this.name })
    );
  }

  async #backoff(attempt, requestedDelay = null) {
    const fallback = Math.min(
      MAX_RETRY_DELAY_MS,
      this.retryBaseMs * 2 ** Math.max(0, attempt - 1),
    );
    const delay = Math.min(
      MAX_RETRY_DELAY_MS,
      requestedDelay == null ? fallback : Math.max(fallback, requestedDelay),
    );
    if (delay > 0) await this.rateGate.sleep(delay);
  }
}

function envValue(env, names) {
  for (const name of names) {
    const value = String(env[name] ?? "").trim();
    if (value) return value;
  }
  return "";
}

function modelEnvironmentNames(provider, language) {
  const suffix = language.modelEnvSuffix;
  if (provider === "gemini") {
    return [
      `CONTENT_QUALITY_GEMINI_MODEL_${suffix}`,
      "CONTENT_QUALITY_GEMINI_MODEL",
      "GEMINI_MODEL",
      "GITA_TRANSLATION_MODEL",
    ];
  }
  if (provider === "nvidia") {
    return [
      `CONTENT_QUALITY_NVIDIA_MODEL_${suffix}`,
      "CONTENT_QUALITY_NVIDIA_MODEL",
      "NVIDIA_MODEL",
    ];
  }
  return [
    `CONTENT_QUALITY_OPENAI_MODEL_${suffix}`,
    "CONTENT_QUALITY_OPENAI_MODEL",
    "AI_MODEL",
    "OPENAI_MODEL",
  ];
}

function providerEnvironment(provider, env) {
  if (provider === "gemini") {
    return {
      baseUrl:
        envValue(env, ["CONTENT_QUALITY_GEMINI_BASE_URL"]) ||
        DEFAULT_BASE_URLS.gemini,
      apiKey: envValue(env, [
        "CONTENT_QUALITY_GEMINI_API_KEY",
        "GEMINI_API_KEY",
        "OPENAI_API_KEY",
      ]),
    };
  }
  if (provider === "nvidia") {
    return {
      baseUrl:
        envValue(env, ["CONTENT_QUALITY_NVIDIA_BASE_URL"]) ||
        DEFAULT_BASE_URLS.nvidia,
      apiKey: envValue(env, [
        "CONTENT_QUALITY_NVIDIA_API_KEY",
        "NVIDIA_API_KEY",
        "NVIDIA_NIM_API_KEY",
      ]),
    };
  }
  return {
    baseUrl:
      envValue(env, [
        "CONTENT_QUALITY_OPENAI_BASE_URL",
        "AI_BASE_URL",
        "OPENAI_BASE_URL",
      ]) || DEFAULT_BASE_URLS["openai-compatible"],
    apiKey: envValue(env, [
      "CONTENT_QUALITY_OPENAI_API_KEY",
      "AI_API_KEY",
      "OPENAI_API_KEY",
    ]),
  };
}

function parseOrder(value, fallback) {
  const values = String(value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (!values.length) return fallback;
  const unique = [...new Set(values)];
  if (unique.some((name) => !QUALITY_PROVIDER_NAMES.includes(name))) {
    throw new TypeError(
      "Provider order contains an unsupported provider name.",
    );
  }
  return unique;
}

export class ProviderPool {
  #secrets;

  constructor({
    providers = new Map(),
    order = [],
    agentOrders = {},
    secretValues = [],
  } = {}) {
    this.providers = providers;
    this.order = order;
    this.agentOrders = agentOrders;
    this.#secrets = secretValues.filter(Boolean);
  }

  static fromEnvironment(env = process.env, options = {}) {
    const configuredOrder = parseOrder(env.CONTENT_QUALITY_PROVIDER_ORDER, [
      ...QUALITY_PROVIDER_NAMES,
    ]);
    const minIntervalMs = Number(env.CONTENT_QUALITY_MIN_INTERVAL_MS ?? 1000);
    const timeoutMs = Number(env.CONTENT_QUALITY_TIMEOUT_MS ?? 45_000);
    const maxAttempts = Number(
      env.CONTENT_QUALITY_MAX_ATTEMPTS ?? MAX_ATTEMPTS,
    );
    const providers = new Map();
    const secretValues = [];
    for (const name of QUALITY_PROVIDER_NAMES) {
      const config = providerEnvironment(name, env);
      if (!config.apiKey) continue;
      const hasModel = QUALITY_LANGUAGES.some((language) =>
        envValue(env, modelEnvironmentNames(name, language)),
      );
      if (!hasModel) continue;
      try {
        providers.set(name, {
          adapter: new OpenAICompatibleProvider({
            ...options,
            name,
            ...config,
            timeoutMs,
            minIntervalMs,
            maxAttempts,
          }),
          env,
        });
        secretValues.push(config.apiKey);
      } catch {
        // Invalid provider configuration is surfaced as unavailable to agents;
        // error text is intentionally not forwarded because config may contain secrets.
      }
    }
    const agentOrders = {};
    const agentNames = [
      "translation_quality",
      "native_language_quality",
      "independent_semantic",
      "adversarial_review",
    ];
    for (const [index, agent] of agentNames.entries()) {
      const envName = `CONTENT_QUALITY_${agent.toUpperCase()}_PROVIDER_ORDER`;
      const fallback = configuredOrder.length
        ? configuredOrder.map(
            (_, orderIndex) =>
              configuredOrder[(orderIndex + index) % configuredOrder.length],
          )
        : [];
      agentOrders[agent] = parseOrder(env[envName], fallback);
    }
    return new ProviderPool({
      providers,
      order: configuredOrder,
      agentOrders,
      secretValues,
    });
  }

  modelFor(providerName, languageCode) {
    const entry = this.providers.get(providerName);
    if (!entry) return null;
    const language = QUALITY_LANGUAGES.find(
      (candidate) => candidate.code === languageCode,
    );
    if (!language) return null;
    return (
      envValue(entry.env, modelEnvironmentNames(providerName, language)) || null
    );
  }

  async complete(agentName, languageCode, request) {
    const order = this.agentOrders[agentName] ?? this.order;
    const failures = [];
    for (const providerName of order) {
      const entry = this.providers.get(providerName);
      if (!entry) continue;
      const model = this.modelFor(providerName, languageCode);
      if (!model) continue;
      try {
        const completion = await entry.adapter.complete({ ...request, model });
        return { ...completion, fallbackFailures: failures };
      } catch (error) {
        const kind =
          error instanceof ProviderCallError ? error.kind : "unavailable";
        const statusCode =
          error instanceof ProviderCallError ? error.statusCode : null;
        failures.push({ provider: providerName, kind, statusCode });
        if (["cancelled", "invalid_request"].includes(kind)) throw error;
      }
    }
    throw new ProviderCallError(
      this.providers.size ? "all_providers_failed" : "not_configured",
      { provider: null },
    );
  }

  configuredProviders(agentName = null, languageCode = null) {
    const order = agentName
      ? (this.agentOrders[agentName] ?? this.order)
      : this.order;
    return order.filter((name) => {
      if (!this.providers.has(name)) return false;
      return languageCode == null || Boolean(this.modelFor(name, languageCode));
    });
  }

  describeAgent(agentName, languageCode) {
    const order = this.agentOrders[agentName] ?? this.order;
    return order.flatMap((name) => {
      if (!this.providers.has(name)) return [];
      const model = this.modelFor(name, languageCode);
      if (!model) return [];
      const endpoint = this.providers.get(name).adapter.endpoint;
      const endpointFingerprint = createHash("sha256")
        .update(typeof endpoint === "string" ? endpoint : "unknown-endpoint")
        .digest("hex");
      return [{ provider: name, model, endpointFingerprint }];
    });
  }

  redact(value) {
    const patterns = [
      /\bsk-[A-Za-z0-9_-]{16,}\b/g,
      /\bnvapi-[A-Za-z0-9_-]{16,}\b/g,
      /\bAIza[A-Za-z0-9_-]{30,}\b/g,
    ];
    const redactText = (text) => {
      let result = text;
      for (const secret of this.#secrets) {
        result = result.replaceAll(secret, "[REDACTED]");
      }
      return patterns.reduce(
        (redacted, pattern) => redacted.replace(pattern, "[REDACTED]"),
        result,
      );
    };
    if (typeof value === "string") return redactText(value);
    if (Array.isArray(value)) return value.map((item) => this.redact(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, this.redact(item)]),
      );
    }
    return value;
  }
}
