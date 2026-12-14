import { apiInternalURL, type RuntimeBindings } from "./runtime-env";

export interface EditorialIdentity {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export interface WisdomMappingDraft {
  chapter: number;
  verse: number;
  canonicalRevisionId?: number;
  sourceReference?: string;
  mappingRationale: string;
}

export interface WisdomEditorialPayload {
  wisdomTitle?: string;
  wisdomSummary?: string;
  wisdomBody?: string;
  wisdomSafetyNote?: string;
  interpretationType?:
    | "simple_explanation"
    | "contextual_note"
    | "traditional_commentary"
    | "practical_interpretation";
  references?: WisdomMappingDraft[];
}

export interface EditorialSource {
  id: number;
  kind: string;
  name: string;
  url: string;
  citation: string;
  license: string;
  rightsStatus: string;
  rightsEvidence: string;
}

export interface WisdomEditorialContent {
  id: string;
  contentType: "wisdom_category" | "wisdom_topic";
  chapter?: number;
  verse?: number;
  categorySlug?: string;
  topicSlug?: string;
  language: string;
  version: number;
  status: string;
  reviewRound: number;
  sourceId?: number;
  source?: EditorialSource;
  licenseReference?: string;
  authorName?: string;
  editorialAttribution?: string;
  isAiAssisted: boolean;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  publishedAt?: string;
  payload?: WisdomEditorialPayload;
}

export interface EditorialList<T> {
  items: T[];
}

export interface EditorialApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

export async function requestEditorialApi<T>(
  path: string,
  token: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
  bindings?: RuntimeBindings,
): Promise<EditorialApiResult<T>> {
  if (
    !path.startsWith("editorial/") ||
    path.includes("..") ||
    path.startsWith("/")
  ) {
    return { ok: false, status: 400, data: null };
  }

  const origin = apiInternalURL(bindings);
  if (!origin) return { ok: false, status: 503, data: null };

  let target: URL;
  try {
    target = new URL(`/api/v1/${path}`, origin);
  } catch {
    return { ok: false, status: 503, data: null };
  }

  try {
    const response = await fetch(target, {
      method: options.method ?? "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${token}`,
        ...(options.body === undefined
          ? {}
          : { "content-type": "application/json" }),
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    const data: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data: data as T | null };
  } catch {
    return { ok: false, status: 502, data: null };
  }
}

export function editorialErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const error = (data as Record<string, unknown>).error;
    if (error && typeof error === "object" && !Array.isArray(error)) {
      const message = (error as Record<string, unknown>).message;
      if (typeof message === "string" && message.trim()) return message;
    }
  }
  if (status === 401) return "Your editorial session expired. Sign in again.";
  if (status === 403) return "Your role does not permit this editorial action.";
  if (status === 503 || status === 502)
    return "The editorial service is unavailable.";
  return "The editorial request could not be completed.";
}
