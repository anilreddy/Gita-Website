import type { PageServerLoad } from './$types';
import { serverAmplifyBackendConfig } from '$lib/amplify/config';
import type { AmplifyCommunityAccount } from '$lib/amplify/types';
import { toAmplifyCommunityAccount, getOrCreateCommunityProfile } from '$lib/server/community-profile';
import { runtimeValue, serverBindings } from '$lib/server/runtime-env';
import type { Locale } from '$lib/types/locale';
import { getProvisionalVerse } from '$lib/server/provisional-content';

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

function authResult(url: URL): 'success' | 'error' | 'required' | null {
  const amplifyResult = url.searchParams.get('amplify_auth');
  const legacyResult = url.searchParams.get('auth');
  if (
    amplifyResult === 'error' ||
    legacyResult === 'error' ||
    url.searchParams.has('error') ||
    url.searchParams.has('error_description')
  ) {
    return 'error';
  }
  if (amplifyResult === 'success' || legacyResult === 'success') {
    return 'success';
  }
  return legacyResult === 'required' ? 'required' : null;
}

export const load: PageServerLoad = async ({
  fetch,
  params,
  url,
  platform,
  locals,
  setHeaders,
}) => {
  setHeaders({ 'cache-control': 'no-store' });
  const locale = params.locale as Locale;
  const binding = serverBindings(platform);
  const amplifySession = locals.amplifySession;
  const amplifyConfig = serverAmplifyBackendConfig(platform);
  let amplifyAccount: AmplifyCommunityAccount | null = null;
  let amplifyProfileAvailable = false;
  if (amplifySession && amplifyConfig) {
    try {
      const profile = await getOrCreateCommunityProfile(
        amplifyConfig,
        amplifySession,
        locale,
        fetch,
      );
      amplifyAccount = toAmplifyCommunityAccount(amplifySession, profile);
      amplifyProfileAvailable = true;
    } catch {
      // Keep public reading available if the preview schema/Data API is not ready.
      amplifyAccount = toAmplifyCommunityAccount(amplifySession, null);
    }
  }
  const [authResponse, userResponse] = await Promise.all([
    readJSON<CommunityAuthConfig>(fetch, '/api/v1/community/auth/config'),
    readJSON<{ user: CommunityUser }>(fetch, '/api/v1/community/me'),
  ]);
  const user = userResponse.ok ? (userResponse.data?.user ?? null) : null;
  const requestedAuthResult = authResult(url);
  const resolvedAuthResult =
    requestedAuthResult === 'success' && !amplifySession && !user
      ? 'error'
      : requestedAuthResult;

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
  const apiConfigured = Boolean(binding?.API_INTERNAL_URL || !platform);
  const bridgeSecret = runtimeValue(
    'COMMUNITY_IDENTITY_BRIDGE_SECRET',
    binding,
  );
  const amplifyBridgeConfigured = Boolean(
    amplifyConfig &&
      apiConfigured &&
      bridgeSecret &&
      new TextEncoder().encode(bridgeSecret).byteLength >= 32,
  );
  const amplifyBridgeRequired = Boolean(
    amplifyAccount &&
      amplifyBridgeConfigured &&
      (!user || url.searchParams.get('amplify_auth') === 'success'),
  );
  const amplifyBridgeUnavailable = Boolean(
    amplifyAccount &&
      url.searchParams.get('amplify_auth') === 'success' &&
      !amplifyBridgeConfigured,
  );

  return {
    locale,
    authConfig: authResponse.ok ? authResponse.data : null,
    user,
    amplifyAccount,
    amplifyConfigured: Boolean(amplifyConfig),
    amplifyProfileAvailable,
    amplifyBridgeRequired,
    amplifyBridgeUnavailable,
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
    authResult: resolvedAuthResult,
    apiConfigured,
  };
};
