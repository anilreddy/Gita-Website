import type { PageServerLoad } from './$types';
import { serverBindings } from '$lib/server/runtime-env';
import type { Locale } from '$lib/types/locale';
import { getProvisionalVerse, type ProvisionalVerseContent } from '$lib/server/provisional-content';

export interface CommunityAuthConfig {
  googleEnabled: boolean;
  emailMagicLinkEnabled: boolean;
  submissionsEnabled: boolean;
}

export interface CommunityUser {
  id: string;
  email: string;
  displayName: string;
  preferredLocale: Locale;
  createdAt: string;
}

export interface PublicTranslation {
  contentId: string;
  chapter: number;
  verse: number;
  language: string;
  text: string;
  version: number;
  translator: string;
  isAiAssisted: boolean;
  licenseReference: string;
  source: {
    id: number;
    name: string;
    authors?: string[];
    publisher?: string;
    citation?: string;
    url?: string;
    license: string;
    licenseUrl?: string;
    attribution: string;
  };
  publishedAt: string;
}

export interface PublicVerse {
  chapter: number;
  verse: number;
  sanskrit: string;
  transliteration?: string;
  language: string;
  provenance?: {
    edition: { title: string; source: { attribution: string; title: string } };
    verifiedBy: string;
    verifiedAt: string;
  };
}

export interface PublicComparison {
  verse: PublicVerse;
  translations: PublicTranslation[];
}

export interface CommunitySuggestion {
  id: string;
  baseContentId: string;
  chapter: number;
  verse: number;
  language: string;
  suggestedText: string;
  rationale: string;
  status: 'pending' | 'in_review' | 'accepted' | 'rejected' | 'withdrawn';
  contributorName?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
}

async function readJSON<T>(
  fetcher: typeof fetch,
  path: string,
): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const response = await fetcher(path, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    });
    const data = (await response.json().catch(() => null)) as T | null;
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 503, data: null };
  }
}

export const load: PageServerLoad = async ({
  fetch,
  params,
  url,
  platform,
  setHeaders,
}) => {
  setHeaders({ 'cache-control': 'no-store' });
  const locale = params.locale as Locale;
  const binding = serverBindings(platform);
  const [authResponse, userResponse] = await Promise.all([
    readJSON<CommunityAuthConfig>(fetch, '/api/v1/community/auth/config'),
    readJSON<{ user: CommunityUser }>(fetch, '/api/v1/community/me'),
  ]);
  const user = userResponse.ok ? (userResponse.data?.user ?? null) : null;

  const rawChapter = url.searchParams.get('chapter');
  const rawVerse = url.searchParams.get('verse');
  const chapter =
    rawChapter && /^[1-9]\d?$/.test(rawChapter) ? Number(rawChapter) : null;
  const verse =
    rawVerse && /^\d{1,3}$/.test(rawVerse) ? Number(rawVerse) : null;
  const hasReference =
    chapter !== null &&
    chapter >= 1 &&
    chapter <= 18 &&
    verse !== null &&
    verse >= 1 &&
    verse <= 100;
  const comparisonResponse = hasReference
    ? await readJSON<PublicComparison>(
        fetch,
        `/api/v1/community/translations/compare/${chapter}/${verse}`,
      )
    : null;
  const suggestionsResponse = user
    ? await readJSON<{ items: CommunitySuggestion[] }>(
        fetch,
        '/api/v1/community/suggestions',
      )
    : null;

  return {
    locale,
    authConfig: authResponse.ok ? authResponse.data : null,
    user,
    initialChapter: hasReference ? chapter : 2,
    initialVerse: hasReference ? verse : 47,
    comparison: comparisonResponse?.ok ? comparisonResponse.data : null,
    provisionalTarget: hasReference ? getProvisionalVerse(chapter, verse, locale) : null,
    comparisonNotPublic: comparisonResponse?.status === 404,
    comparisonFailed:
      comparisonResponse !== null &&
      !comparisonResponse.ok &&
      comparisonResponse.status !== 404,
    suggestions: suggestionsResponse?.ok
      ? (suggestionsResponse.data?.items ?? [])
      : [],
    authResult:
      url.searchParams.get('auth') === 'success' ||
      url.searchParams.get('auth') === 'error'
        ? url.searchParams.get('auth')
        : null,
    apiConfigured: Boolean(binding?.API_INTERNAL_URL || !platform),
  };
};
