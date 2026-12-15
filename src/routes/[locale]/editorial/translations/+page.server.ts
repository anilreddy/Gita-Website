import { serverBindings } from "$lib/server/runtime-env";
import { fail, redirect, type Actions, type Cookies } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import {
  editorialErrorMessage,
  requestEditorialApi,
  type EditorialIdentity,
} from "$lib/server/editorial-api";
import {
  EDITORIAL_SESSION_COOKIE,
  EDITORIAL_SESSION_MAX_AGE,
  editorialSessionEnabled,
  openEditorialToken,
  sealEditorialToken,
} from "$lib/server/editorial-session";

type IntakeItem = {
  id: number;
  batchId: number;
  chapter: number;
  verse: number;
  language: string;
  text: string;
  sourceReference: string;
  sourceSanskrit: string;
  sourceIast: string;
  generationModel: string;
  promptVersion: string;
  generatedAt: string;
  contentOrigin: string;
  workflowStatus: string;
  reviewStatus: string;
  isAiAssisted: boolean;
  reviewer: string | null;
  reviewedAt: string | null;
  sourceRightsStatus: string;
};

type IntakeQueue = { items: IntakeItem[]; total: number };

const sessionPath = (locale: string) => `/${locale}/editorial`;
const pagePath = (locale: string) => `/${locale}/editorial/translations`;

function isIdentity(value: unknown): value is EditorialIdentity {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.email === "string" &&
    typeof item.displayName === "string" && Array.isArray(item.roles) &&
    item.roles.every((role) => typeof role === "string");
}

function isQueue(value: unknown): value is IntakeQueue {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Array.isArray(item.items) && typeof item.total === "number";
}

function removeSession(cookies: Cookies, locale: string) {
  cookies.delete(EDITORIAL_SESSION_COOKIE, { path: sessionPath(locale) });
}

export const load: PageServerLoad = async ({ cookies, params, platform, url }) => {
  const locale = params.locale ?? "en";
  const bindings = serverBindings(platform);
  const sessionConfigured = editorialSessionEnabled(bindings);
  if (!sessionConfigured) return { locale, sessionConfigured, authenticated: false, identity: null, queue: null, loadError: null };
  const token = await openEditorialToken(cookies.get(EDITORIAL_SESSION_COOKIE), bindings);
  if (!token) {
    if (cookies.get(EDITORIAL_SESSION_COOKIE)) removeSession(cookies, locale);
    return { locale, sessionConfigured, authenticated: false, identity: null, queue: null, loadError: null };
  }
  const identity = await requestEditorialApi<unknown>("editorial/me", token, {}, bindings);
  if (!identity.ok || !isIdentity(identity.data)) {
    removeSession(cookies, locale);
    return { locale, sessionConfigured, authenticated: false, identity: null, queue: null, loadError: identity.status === 401 ? "Your editorial session expired. Sign in again." : "Editorial identity could not be verified." };
  }
  const language = url.searchParams.get("language") ?? "";
  const chapter = url.searchParams.get("chapter") ?? "";
  const query = new URLSearchParams({ limit: "100" });
  if (language) query.set("language", language);
  if (chapter) query.set("chapter", chapter);
  const response = await requestEditorialApi<unknown>(`editorial/translation-intake?${query.toString()}`, token, {}, bindings);
  if (response.status === 401) {
    removeSession(cookies, locale);
    return { locale, sessionConfigured, authenticated: false, identity: null, queue: null, loadError: "Your editorial session expired. Sign in again." };
  }
  return {
    locale,
    sessionConfigured,
    authenticated: true,
    identity: identity.data,
    queue: response.ok && isQueue(response.data) ? response.data : null,
    loadError: response.ok ? null : editorialErrorMessage(response.data, response.status),
    language,
    chapter,
  };
};

export const actions: Actions = {
  login: async ({ request, cookies, params, url, platform }) => {
    const locale = params.locale ?? "en";
    const bindings = serverBindings(platform);
    if (!editorialSessionEnabled(bindings)) return fail(503, { error: "Editorial sessions are not configured." });
    const form = await request.formData();
    const token = String(form.get("token") ?? "").trim();
    if (token.length < 32 || token.length > 512) return fail(400, { error: "Enter a valid editorial API key." });
    const response = await requestEditorialApi<unknown>("editorial/me", token, {}, bindings);
    if (!response.ok || !isIdentity(response.data)) return fail(response.status === 401 ? 401 : 502, { error: editorialErrorMessage(response.data, response.status) });
    const sealed = await sealEditorialToken(token, bindings);
    cookies.set(EDITORIAL_SESSION_COOKIE, sealed, { path: sessionPath(locale), httpOnly: true, secure: url.protocol === "https:", sameSite: "strict", maxAge: EDITORIAL_SESSION_MAX_AGE });
    throw redirect(303, pagePath(locale));
  },
  logout: ({ cookies, params }) => {
    const locale = params.locale ?? "en";
    removeSession(cookies, locale);
    throw redirect(303, pagePath(locale));
  },
};
