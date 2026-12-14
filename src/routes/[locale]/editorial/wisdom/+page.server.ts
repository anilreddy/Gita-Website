import { serverBindings } from "$lib/server/runtime-env";
import { fail, redirect, type Actions, type Cookies } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { SUPPORTED_LOCALES } from "$lib/types/locale";
import {
  editorialErrorMessage,
  requestEditorialApi,
  type EditorialIdentity,
  type EditorialList,
  type WisdomEditorialContent,
  type WisdomMappingDraft,
} from "$lib/server/editorial-api";
import {
  EDITORIAL_SESSION_COOKIE,
  EDITORIAL_SESSION_MAX_AGE,
  editorialSessionEnabled,
  openEditorialToken,
  sealEditorialToken,
} from "$lib/server/editorial-session";

const sessionPath = (locale: string) => `/${locale}/editorial`;
const pagePath = (locale: string) => `/${locale}/editorial/wisdom`;

function isEditorialIdentity(value: unknown): value is EditorialIdentity {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.email === "string" &&
    typeof record.displayName === "string" &&
    Array.isArray(record.roles) &&
    record.roles.every((role) => typeof role === "string")
  );
}

function isEditorialList(
  value: unknown,
): value is EditorialList<WisdomEditorialContent> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const items = (value as Record<string, unknown>).items;
  return Array.isArray(items);
}

function removeSession(cookies: Cookies, locale: string): void {
  cookies.delete(EDITORIAL_SESSION_COOKIE, { path: sessionPath(locale) });
}

async function actionToken(
  cookies: Cookies,
  locale: string,
  bindings?: App.Platform["env"],
): Promise<string | null> {
  const token = await openEditorialToken(
    cookies.get(EDITORIAL_SESSION_COOKIE),
    bindings,
  );
  if (!token) removeSession(cookies, locale);
  return token;
}

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseWisdomReferences(raw: string): WisdomMappingDraft[] | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length === 0) return null;

  const references: WisdomMappingDraft[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
      return null;
    const record = candidate as Record<string, unknown>;
    if (
      typeof record.chapter !== "number" ||
      !Number.isInteger(record.chapter) ||
      typeof record.verse !== "number" ||
      !Number.isInteger(record.verse) ||
      typeof record.mappingRationale !== "string" ||
      !record.mappingRationale.trim()
    )
      return null;
    const mapping: WisdomMappingDraft = {
      chapter: record.chapter,
      verse: record.verse,
      mappingRationale: record.mappingRationale.trim(),
    };
    if (
      record.canonicalRevisionId !== undefined &&
      record.canonicalRevisionId !== null
    ) {
      if (
        typeof record.canonicalRevisionId !== "number" ||
        !Number.isSafeInteger(record.canonicalRevisionId)
      )
        return null;
      mapping.canonicalRevisionId = record.canonicalRevisionId;
    }
    if (
      record.sourceReference !== undefined &&
      record.sourceReference !== null
    ) {
      if (typeof record.sourceReference !== "string") return null;
      mapping.sourceReference = record.sourceReference.trim();
    }
    references.push(mapping);
  }
  return references;
}

type DraftBuildResult = { body: Record<string, unknown> } | { error: string };

function buildWisdomDraft(form: FormData): DraftBuildResult {
  const contentType = formText(form, "contentType");
  const language = formText(form, "language");
  const sourceId = Number(formText(form, "sourceId"));
  const licenseReference = formText(form, "licenseReference");
  const authorName = formText(form, "authorName");
  if (contentType !== "wisdom_category" && contentType !== "wisdom_topic")
    return { error: "Choose a wisdom category or topic." };
  if (!SUPPORTED_LOCALES.some((locale) => locale === language))
    return { error: "Choose a supported content language." };
  if (!Number.isSafeInteger(sourceId) || sourceId < 1)
    return { error: "Enter a registered source ID." };
  if (!licenseReference)
    return { error: "Enter the exact registered source license." };
  if (!authorName) return { error: "Author attribution is required." };

  const body: Record<string, unknown> = {
    contentType,
    language,
    sourceId,
    licenseReference,
    authorName,
    editorialAttribution: formText(form, "editorialAttribution"),
    isAiAssisted: form.get("isAiAssisted") === "on",
  };
  const wisdomTitle = formText(form, "wisdomTitle");
  const wisdomSummary = formText(form, "wisdomSummary");
  if (!wisdomTitle || !wisdomSummary)
    return { error: "Add a localized title and summary or description." };

  if (contentType === "wisdom_category") {
    const categorySlug = formText(form, "categorySlug");
    if (!categorySlug) return { error: "Choose a category." };
    body.categorySlug = categorySlug;
    body.payload = { wisdomTitle, wisdomSummary };
    return { body };
  }

  const topicSlug = formText(form, "topicSlug");
  const wisdomBody = formText(form, "wisdomBody");
  const wisdomSafetyNote = formText(form, "wisdomSafetyNote");
  const interpretationType = formText(form, "interpretationType");
  const validInterpretationTypes = [
    "simple_explanation",
    "contextual_note",
    "traditional_commentary",
    "practical_interpretation",
  ];
  if (!topicSlug) return { error: "Choose a topic." };
  if (!wisdomBody || !wisdomSafetyNote)
    return { error: "Add the interpretation and its safety note." };
  if (!validInterpretationTypes.includes(interpretationType))
    return { error: "Choose an interpretation type." };
  const references = parseWisdomReferences(formText(form, "references"));
  if (!references)
    return {
      error:
        "Add at least one valid, explicit scripture mapping as JSON. Do not infer references from topic names.",
    };
  body.topicSlug = topicSlug;
  body.payload = {
    wisdomTitle,
    wisdomSummary,
    wisdomBody,
    wisdomSafetyNote,
    interpretationType,
    references,
  };
  return { body };
}

function apiFailure(result: { status: number; data: unknown }) {
  const status =
    result.status === 401 ||
    result.status === 403 ||
    result.status === 409 ||
    result.status === 400
      ? result.status
      : 502;
  return fail(status, {
    error: editorialErrorMessage(result.data, result.status),
  });
}

export const load: PageServerLoad = async ({ cookies, params, platform }) => {
  const bindings = serverBindings(platform);
  const locale = params.locale ?? "en";
  const sessionConfigured = editorialSessionEnabled(bindings);
  if (!sessionConfigured) {
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      items: [],
      loadError: null,
    };
  }

  const token = await openEditorialToken(
    cookies.get(EDITORIAL_SESSION_COOKIE),
    bindings,
  );
  if (!token) {
    if (cookies.get(EDITORIAL_SESSION_COOKIE)) removeSession(cookies, locale);
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      items: [],
      loadError: null,
    };
  }

  const identityResponse = await requestEditorialApi<unknown>(
    "editorial/me",
    token,
    {},
    bindings,
  );
  if (!identityResponse.ok || !isEditorialIdentity(identityResponse.data)) {
    removeSession(cookies, locale);
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      items: [],
      loadError:
        identityResponse.status === 401
          ? "Your editorial session expired. Sign in again."
          : null,
    };
  }

  const [categoriesResponse, topicsResponse] = await Promise.all([
    requestEditorialApi<unknown>(
      "editorial/content?contentType=wisdom_category&limit=100",
      token,
      {},
      bindings,
    ),
    requestEditorialApi<unknown>(
      "editorial/content?contentType=wisdom_topic&limit=100",
      token,
      {},
      bindings,
    ),
  ]);
  if (categoriesResponse.status === 401 || topicsResponse.status === 401) {
    removeSession(cookies, locale);
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      items: [],
      loadError: "Your editorial session expired. Sign in again.",
    };
  }
  const categories =
    categoriesResponse.ok && isEditorialList(categoriesResponse.data)
      ? categoriesResponse.data.items
      : [];
  const topics =
    topicsResponse.ok && isEditorialList(topicsResponse.data)
      ? topicsResponse.data.items
      : [];
  const loadError =
    !categoriesResponse.ok || !topicsResponse.ok
      ? editorialErrorMessage(
          categoriesResponse.ok ? topicsResponse.data : categoriesResponse.data,
          categoriesResponse.ok
            ? topicsResponse.status
            : categoriesResponse.status,
        )
      : null;
  const items = [...categories, ...topics].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  );
  return {
    locale,
    sessionConfigured,
    authenticated: true,
    identity: identityResponse.data,
    items,
    loadError,
  };
};

export const actions: Actions = {
  login: async ({ request, cookies, params, url, platform }) => {
    const locale = params.locale ?? "en";
    if (!editorialSessionEnabled(serverBindings(platform)))
      return fail(503, {
        error: "Editorial sessions are not configured on this server.",
      });
    const form = await request.formData();
    const token = formText(form, "token");
    if (token.length < 32 || token.length > 512)
      return fail(400, { error: "Enter a valid editorial API key." });
    const response = await requestEditorialApi<unknown>(
      "editorial/me",
      token,
      {},
      serverBindings(platform),
    );
    if (!response.ok || !isEditorialIdentity(response.data))
      return apiFailure(response);
    const sealed = await sealEditorialToken(token, serverBindings(platform));
    cookies.set(EDITORIAL_SESSION_COOKIE, sealed, {
      path: sessionPath(locale),
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "strict",
      maxAge: EDITORIAL_SESSION_MAX_AGE,
    });
    throw redirect(303, pagePath(locale));
  },

  logout: ({ cookies, params, url }) => {
    removeSession(cookies, params.locale ?? "en");
    throw redirect(303, url.pathname);
  },

  create: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const draft = buildWisdomDraft(form);
    if ("error" in draft) return fail(400, { error: draft.error });
    const response = await requestEditorialApi<unknown>(
      "editorial/content",
      token,
      { method: "POST", body: draft.body },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return { success: "Draft created. It is not published." };
  },

  update: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const id = formText(form, "contentId");
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return fail(400, { error: "The editorial record ID is invalid." });
    const draft = buildWisdomDraft(form);
    if ("error" in draft) return fail(400, { error: draft.error });
    const response = await requestEditorialApi<unknown>(
      `editorial/content/${encodeURIComponent(id)}/update`,
      token,
      {
        method: "POST",
        body: draft.body,
      },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return { success: "Draft updated. It remains unpublished." };
  },

  submit: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const id = formText(form, "contentId");
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return fail(400, { error: "The editorial record ID is invalid." });
    const response = await requestEditorialApi<unknown>(
      `editorial/content/${encodeURIComponent(id)}/submit`,
      token,
      { method: "POST", body: {} },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return { success: "Draft submitted for independent review." };
  },

  review: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const id = formText(form, "contentId");
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return fail(400, { error: "The editorial record ID is invalid." });
    const reviewType = formText(form, "reviewType");
    const decision = formText(form, "decision");
    const comments = formText(form, "comments");
    if (
      (reviewType !== "language" && reviewType !== "scriptural") ||
      !["approved", "revision_requested", "rejected"].includes(decision) ||
      !comments
    ) {
      return fail(400, {
        error: "Select a review type and decision, and add reviewer notes.",
      });
    }
    const response = await requestEditorialApi<unknown>(
      `editorial/content/${encodeURIComponent(id)}/reviews`,
      token,
      {
        method: "POST",
        body: { reviewType, decision, comments },
      },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return { success: "Review decision recorded." };
  },

  publish: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const id = formText(form, "contentId");
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return fail(400, { error: "The editorial record ID is invalid." });
    const response = await requestEditorialApi<unknown>(
      `editorial/content/${encodeURIComponent(id)}/publish`,
      token,
      { method: "POST", body: {} },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return { success: "Approved content published." };
  },

  archive: async ({ request, cookies, params, platform }) => {
    const token = await actionToken(
      cookies,
      params.locale ?? "en",
      serverBindings(platform),
    );
    if (!token)
      return fail(401, { error: "Sign in to use editorial controls." });
    const form = await request.formData();
    const id = formText(form, "contentId");
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return fail(400, { error: "The editorial record ID is invalid." });
    const unpublish = formText(form, "unpublish") === "true";
    const response = await requestEditorialApi<unknown>(
      `editorial/content/${encodeURIComponent(id)}/archive`,
      token,
      {
        method: "POST",
        body: { unpublish },
      },
      serverBindings(platform),
    );
    if (!response.ok) return apiFailure(response);
    return {
      success: unpublish ? "Content unpublished." : "Content archived.",
    };
  },
};
