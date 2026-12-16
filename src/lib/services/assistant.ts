import type { Locale } from "$lib/types/locale";

export interface AssistantCitationReference {
  chapter: number;
  verse: number;
  reference: string;
  href: string;
}

export interface AssistantCitation {
  id: string;
  recordId: string;
  kind: string;
  title: string;
  language: string;
  reference?: string;
  href: string;
  sourceName: string;
  sourceCitation?: string;
  sourceUrl?: string;
  publisher?: string;
  authors?: string[];
  license: string;
  licenseUrl?: string;
  attribution: string;
  isAiAssisted?: boolean;
  published: boolean;
  verified: boolean;
  rightsCleared: boolean;
  relatedReferences?: AssistantCitationReference[];
}

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
  citations?: AssistantCitation[];
}

export interface AssistantStatus {
  enabled: boolean;
  supportedLocales: Locale[];
  requiresApprovedSources: boolean;
  conversationStoredOnServer: boolean;
}

export interface AssistantSuggestion {
  id: string;
  text: string;
}

export interface AssistantChatRequest {
  locale: Locale;
  question: string;
  history: Array<Pick<AssistantTurn, "role" | "content">>;
  reference?: { chapter: number; verse: number };
}

export interface AssistantChatResponse {
  answer: string;
  locale: Locale;
  aiGenerated: boolean;
  citations: AssistantCitation[];
}

export class AssistantApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AssistantApiError";
  }
}

async function request<T>(
  path: string,
  fetcher: typeof fetch,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  const headers = new Headers({ accept: "application/json" });
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));
  try {
    response = await fetcher(`/api/v1/assistant/${path}`, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new AssistantApiError(
      "The assistant service is not reachable.",
      0,
      "network_error",
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = body as {
      error?: { code?: string; message?: string };
    } | null;
    throw new AssistantApiError(
      payload?.error?.message ??
        "The assistant request could not be completed.",
      response.status,
      payload?.error?.code ?? "request_failed",
    );
  }
  return body as T;
}

export const assistantApi = {
  status: (fetcher: typeof fetch = fetch) =>
    request<AssistantStatus>("status", fetcher),
  suggestions: (locale: Locale, fetcher: typeof fetch = fetch) =>
    request<{ locale: Locale; items: AssistantSuggestion[] }>(
      `suggestions?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  chat: (
    payload: AssistantChatRequest,
    sessionId: string,
    fetcher: typeof fetch = fetch,
  ) =>
    request<AssistantChatResponse>("chat", fetcher, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-assistant-session": sessionId,
      },
      body: JSON.stringify(payload),
    }),
};
