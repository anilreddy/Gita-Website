import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantApiError, assistantApi } from "./assistant";

afterEach(() => vi.restoreAllMocks());

describe("assistantApi", () => {
  it("fetches status as a same-origin, non-cacheable request", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        enabled: true,
        supportedLocales: ["en", "te"],
        requiresApprovedSources: true,
        conversationStoredOnServer: false,
      }),
    );

    const status = await assistantApi.status(fetcher as typeof fetch);

    expect(status.enabled).toBe(true);
    expect(status.conversationStoredOnServer).toBe(false);
    expect(fetcher).toHaveBeenCalledWith(
      "/api/v1/assistant/status",
      expect.objectContaining({
        credentials: "same-origin",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      }),
    );
  });

  it("encodes suggestion locales and sends only the anonymous session header with chat", async () => {
    const fetcher = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({ answer: "Grounded [S1]." }),
    );
    await assistantApi.suggestions("te", fetcher as typeof fetch);
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      "/api/v1/assistant/suggestions?locale=te",
      expect.any(Object),
    );

    const payload = {
      locale: "en" as const,
      question: "How does this published passage discuss action?",
      history: [{ role: "user" as const, content: "A prior question" }],
      reference: { chapter: 2, verse: 47 },
    };
    await assistantApi.chat(
      payload,
      "0123456789abcdef0123456789abcdef",
      fetcher as typeof fetch,
    );
    const chatCall = fetcher.mock.calls[1];
    const options = chatCall?.[1];
    expect(chatCall?.[0]).toBe("/api/v1/assistant/chat");
    expect(options).toBeDefined();
    const headers = new Headers(options?.headers);
    expect(headers.get("x-assistant-session")).toBe(
      "0123456789abcdef0123456789abcdef",
    );
    expect(headers.get("content-type")).toBe("application/json");
    expect(options?.method).toBe("POST");
    expect(JSON.parse(String(options?.body))).toEqual(payload);
  });

  it("maps sanitized server errors and hides fetch exceptions", async () => {
    const limited = vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "assistant_rate_limit_exceeded",
            message: "Too many requests.",
          },
        },
        { status: 429 },
      ),
    );
    await expect(
      assistantApi.chat(
        { locale: "en", question: "karma", history: [] },
        "",
        limited as typeof fetch,
      ),
    ).rejects.toMatchObject<Partial<AssistantApiError>>({
      status: 429,
      code: "assistant_rate_limit_exceeded",
      message: "Too many requests.",
    });

    const unreachable = vi.fn(async () => {
      throw new Error("secret backend address");
    });
    await expect(
      assistantApi.status(unreachable as typeof fetch),
    ).rejects.toMatchObject<Partial<AssistantApiError>>({
      status: 0,
      code: "network_error",
      message: "The assistant service is not reachable.",
    });
  });
});
