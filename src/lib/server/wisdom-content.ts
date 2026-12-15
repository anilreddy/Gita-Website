import { chapters } from "$lib/data/chapters";
import { getWisdomDraft } from "$lib/data/wisdom-drafts";
import {
  getWisdomCategory,
  getWisdomTopic,
  wisdomCategories,
  wisdomTopics,
} from "$lib/data/topics";
import {
  gitaApi,
  type ApiWisdomCategory,
  type ApiWisdomReference,
  type ApiWisdomTopic,
} from "$lib/services/api";
import { SUPPORTED_LOCALES, type Locale } from "$lib/types/locale";
import { apiInternalURL, type RuntimeBindings } from "./runtime-env";

function backendConfigured(bindings?: RuntimeBindings): boolean {
  return Boolean(apiInternalURL(bindings));
}

function provisionalTopic(slug: string, categorySlug: string, locale: Locale): ApiWisdomTopic | null {
  const draft = getWisdomDraft(slug, locale);
  if (!draft) return null;
  return {
    slug, categorySlug, title: draft.title, titleLanguage: draft.language,
    summary: draft.summary, body: draft.body, reflection: draft.reflection,
    safetyNote: "Provisional, AI-assisted original reflection. This is not scripture, a verified translation, or an authoritative traditional commentary. No verse mapping has been independently reviewed.",
    interpretationType: "practical_interpretation", author: "GITA editorial team (AI-assisted draft)",
    attribution: "Original explanatory draft prepared for GITA; pending independent editorial, theological, and language review.",
    language: locale, contentPublished: false, contentStatus: "provisional", isAiAssisted: true, references: [],
  };
}

function topicStub(
  slug: string,
  categorySlug: string,
  locale: Locale,
  titleEn?: string,
): ApiWisdomTopic {
  const draft = provisionalTopic(slug, categorySlug, locale);
  if (draft) return draft;
  return {
    slug,
    categorySlug,
    ...(locale === "en" && titleEn
      ? { title: titleEn, titleLanguage: "en" }
      : {}),
    language: locale,
    contentPublished: false,
    references: [],
  };
}

function categoryStub(slug: string, locale: Locale): ApiWisdomCategory | null {
  const definition = getWisdomCategory(slug);
  if (!definition) return null;
  const topics = wisdomTopics
    .filter((topic) => topic.categorySlug === slug)
    .map((topic) => topicStub(topic.slug, slug, locale, topic.titleEn));
  return {
    slug,
    ...(locale === "en"
      ? { title: definition.titleEn, titleLanguage: "en" }
      : {}),
    language: locale,
    topicCount: topics.length,
    publishedTopicCount: 0,
    contentPublished: false,
    topics,
  };
}

export function taxonomyCategories(locale: Locale): ApiWisdomCategory[] {
  return wisdomCategories.flatMap((category) => {
    const item = categoryStub(category.slug, locale);
    return item ? [item] : [];
  });
}

export function taxonomyTopics(locale: Locale): ApiWisdomTopic[] {
  return wisdomTopics.map((topic) =>
    topicStub(topic.slug, topic.categorySlug, locale, topic.titleEn),
  );
}

function isHttpsUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function validContentSource(source: ApiWisdomCategory["source"]): boolean {
  return Boolean(
    source &&
    Number.isInteger(source.id) &&
    source.id > 0 &&
    source.name.trim() &&
    source.publisher?.trim() &&
    source.citation?.trim() &&
    source.license.trim() &&
    source.attribution.trim() &&
    source.url &&
    isHttpsUrl(source.url) &&
    isHttpsUrl(source.licenseUrl),
  );
}

function validReference(reference: ApiWisdomReference): boolean {
  const chapter = chapters[reference.chapter - 1];
  const requiredText = [
    reference.canonicalContentSha256,
    reference.mappingRationale,
    reference.editionSlug,
    reference.editionTitle,
    reference.editionReference,
    reference.editionSourceRevision,
    reference.sourceTitle,
    reference.sourceCitation,
    reference.sourceUrl,
    reference.sourcePublisher,
    reference.sourceLicense,
    reference.sourceAttribution,
    reference.scriptureVerifiedBy,
    reference.scriptureVerifiedAt,
    reference.scriptureVerificationMethod,
    reference.scriptureVerificationEvidence,
    reference.mappingReviewedBy,
    reference.mappingReviewedAt,
  ];
  return Boolean(
    chapter &&
    Number.isInteger(reference.chapter) &&
    Number.isInteger(reference.verse) &&
    reference.verse >= 1 &&
    reference.verse <= chapter.verseCount &&
    Number.isInteger(reference.canonicalRevisionId) &&
    reference.canonicalRevisionId > 0 &&
    /^[a-f0-9]{64}$/.test(reference.canonicalContentSha256) &&
    requiredText.every(
      (value) => typeof value === "string" && value.trim().length > 0,
    ) &&
    Number.isFinite(Date.parse(reference.scriptureVerifiedAt)) &&
    Number.isFinite(Date.parse(reference.mappingReviewedAt)) &&
    isHttpsUrl(reference.sourceUrl) &&
    isHttpsUrl(reference.editionUrl) &&
    isHttpsUrl(reference.sourceLicenseUrl),
  );
}

function sanitizeTopic(
  item: ApiWisdomTopic,
  locale: Locale,
): ApiWisdomTopic | null {
  const definition = getWisdomTopic(item.slug);
  if (
    !definition ||
    definition.categorySlug !== item.categorySlug ||
    item.language !== locale
  )
    return null;
  if (!item.contentPublished)
    return provisionalTopic(item.slug, item.categorySlug, locale) ??
      topicStub(item.slug, item.categorySlug, locale, definition.titleEn);

  const references = Array.isArray(item.references) ? item.references : [];
  const validInterpretation =
    item.interpretationType === "simple_explanation" ||
    item.interpretationType === "contextual_note" ||
    item.interpretationType === "traditional_commentary" ||
    item.interpretationType === "practical_interpretation";
  if (
    !item.title?.trim() ||
    !item.summary?.trim() ||
    !item.body?.trim() ||
    !item.safetyNote?.trim() ||
    !item.author?.trim() ||
    !item.attribution?.trim() ||
    !validContentSource(item.source) ||
    !validInterpretation ||
    references.length === 0 ||
    !references.every(validReference)
  ) {
    return topicStub(item.slug, item.categorySlug, locale, definition.titleEn);
  }
  return { ...item, title: item.title.trim(), references };
}

function sanitizeCategory(
  item: ApiWisdomCategory,
  locale: Locale,
): ApiWisdomCategory | null {
  const definition = getWisdomCategory(item.slug);
  if (!definition || item.language !== locale) return null;
  const taxonomyTopicsForCategory = wisdomTopics.filter(
    (topic) => topic.categorySlug === item.slug,
  );
  const topicsBySlug = new Map(
    (Array.isArray(item.topics) ? item.topics : []).flatMap((topic) => {
      const safeTopic = sanitizeTopic(topic, locale);
      return safeTopic ? [[safeTopic.slug, safeTopic] as const] : [];
    }),
  );
  const topics = taxonomyTopicsForCategory.map(
    (topic) =>
      topicsBySlug.get(topic.slug) ??
      topicStub(topic.slug, item.slug, locale, topic.titleEn),
  );
  const hasPublishedContent = Boolean(
    item.contentPublished &&
    item.title?.trim() &&
    item.description?.trim() &&
    item.author?.trim() &&
    item.attribution?.trim() &&
    validContentSource(item.source),
  );
  const title = hasPublishedContent
    ? item.title!.trim()
    : locale === "en"
      ? definition.titleEn
      : undefined;
  const description = hasPublishedContent
    ? item.description!.trim()
    : undefined;
  return {
    slug: item.slug,
    ...(title
      ? { title, titleLanguage: hasPublishedContent ? locale : "en" }
      : {}),
    ...(description ? { description } : {}),
    ...(hasPublishedContent
      ? {
          author: item.author!.trim(),
          attribution: item.attribution!.trim(),
          source: item.source,
          isAiAssisted: item.isAiAssisted,
        }
      : {}),
    language: locale,
    topicCount: taxonomyTopicsForCategory.length,
    publishedTopicCount: topics.filter((topic) => topic.contentPublished)
      .length,
    contentPublished: hasPublishedContent,
    topics,
  };
}

export async function fetchWisdomCategories(
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiWisdomCategory[]> {
  if (!backendConfigured(bindings)) return taxonomyCategories(locale);
  try {
    const response = await gitaApi.wisdomCategories(locale, fetcher);
    const bySlug = new Map(
      response.items.flatMap((item) => {
        const safe = sanitizeCategory(item, locale);
        return safe ? [[safe.slug, safe] as const] : [];
      }),
    );
    return wisdomCategories.flatMap((definition) => {
      const item =
        bySlug.get(definition.slug) ?? categoryStub(definition.slug, locale);
      return item ? [item] : [];
    });
  } catch {
    return taxonomyCategories(locale);
  }
}

export async function fetchWisdomCategory(
  slug: string,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiWisdomCategory | null> {
  if (!getWisdomCategory(slug)) return null;
  if (!backendConfigured(bindings)) return categoryStub(slug, locale);
  try {
    const item = await gitaApi.wisdomCategory(slug, locale, fetcher);
    return sanitizeCategory(item, locale) ?? categoryStub(slug, locale);
  } catch {
    return categoryStub(slug, locale);
  }
}

export async function fetchWisdomTopics(
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiWisdomTopic[]> {
  if (!backendConfigured(bindings)) return taxonomyTopics(locale);
  try {
    const response = await gitaApi.wisdomTopics(locale, fetcher);
    const bySlug = new Map(
      response.items.flatMap((item) => {
        const safe = sanitizeTopic(item, locale);
        return safe ? [[safe.slug, safe] as const] : [];
      }),
    );
    return wisdomTopics.map(
      (definition) =>
        bySlug.get(definition.slug) ??
        topicStub(
          definition.slug,
          definition.categorySlug,
          locale,
          definition.titleEn,
        ),
    );
  } catch {
    return taxonomyTopics(locale);
  }
}

export async function fetchWisdomTopic(
  slug: string,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiWisdomTopic | null> {
  const definition = getWisdomTopic(slug);
  if (!definition) return null;
  if (!backendConfigured(bindings))
    return provisionalTopic(slug, definition.categorySlug, locale) ??
      topicStub(slug, definition.categorySlug, locale, definition.titleEn);
  try {
    const item = await gitaApi.wisdomTopic(slug, locale, fetcher);
    return (
      sanitizeTopic(item, locale) ??
      provisionalTopic(slug, definition.categorySlug, locale) ??
      topicStub(slug, definition.categorySlug, locale, definition.titleEn)
    );
  } catch {
    return provisionalTopic(slug, definition.categorySlug, locale) ??
      topicStub(slug, definition.categorySlug, locale, definition.titleEn);
  }
}

export function isSupportedWisdomLocale(locale: string): locale is Locale {
  return SUPPORTED_LOCALES.includes(locale as Locale);
}
