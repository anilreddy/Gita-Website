import { serverBindings } from '$lib/server/runtime-env';
import { fail, redirect, type Actions, type Cookies } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
  editorialErrorMessage,
  requestEditorialApi,
  type EditorialIdentity,
} from '$lib/server/editorial-api';
import {
  EDITORIAL_SESSION_COOKIE,
  EDITORIAL_SESSION_MAX_AGE,
  editorialSessionEnabled,
  openEditorialToken,
  sealEditorialToken,
} from '$lib/server/editorial-session';

export interface ModerationSuggestion {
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

type Queue = { items: ModerationSuggestion[] };

const sessionPath = (locale: string) => `/${locale}/editorial`;
const pagePath = (locale: string) =>
  `/${locale}/editorial/community-suggestions`;

function isIdentity(value: unknown): value is EditorialIdentity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.email === 'string' &&
    typeof item.displayName === 'string' &&
    Array.isArray(item.roles) &&
    item.roles.every((role) => typeof role === 'string')
  );
}

function isQueue(value: unknown): value is Queue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (
    Array.isArray(item.items) &&
    item.items.every((suggestion) =>
      Boolean(
        suggestion &&
        typeof suggestion === 'object' &&
        typeof (suggestion as Record<string, unknown>).id === 'string',
      ),
    )
  );
}

function removeSession(cookies: Cookies, locale: string) {
  cookies.delete(EDITORIAL_SESSION_COOKIE, { path: sessionPath(locale) });
}

export const load: PageServerLoad = async ({
  cookies,
  params,
  platform,
  url,
  setHeaders,
}) => {
  setHeaders({
    'cache-control': 'no-store',
    'referrer-policy': 'strict-origin-when-cross-origin',
  });
  const locale = params.locale ?? 'en';
  const bindings = serverBindings(platform);
  const sessionConfigured = editorialSessionEnabled(bindings);
  if (!sessionConfigured)
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      queue: null,
      loadError: null,
      language: '',
      status: 'pending',
    };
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
      queue: null,
      loadError: null,
      language: '',
      status: 'pending',
    };
  }
  const identity = await requestEditorialApi<unknown>(
    'editorial/me',
    token,
    {},
    bindings,
  );
  if (!identity.ok || !isIdentity(identity.data)) {
    removeSession(cookies, locale);
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      queue: null,
      loadError:
        identity.status === 401
          ? 'Your editorial session expired. Sign in again.'
          : 'Editorial identity could not be verified.',
      language: '',
      status: 'pending',
    };
  }
  const language = url.searchParams.get('language') ?? '';
  const status = url.searchParams.get('status') ?? 'pending';
  const query = new URLSearchParams({ limit: '100', status });
  if (language) query.set('language', language);
  const response = await requestEditorialApi<unknown>(
    `editorial/community-suggestions?${query.toString()}`,
    token,
    {},
    bindings,
  );
  if (response.status === 401) {
    removeSession(cookies, locale);
    return {
      locale,
      sessionConfigured,
      authenticated: false,
      identity: null,
      queue: null,
      loadError: 'Your editorial session expired. Sign in again.',
      language,
      status,
    };
  }
  return {
    locale,
    sessionConfigured,
    authenticated: true,
    identity: identity.data,
    queue: response.ok && isQueue(response.data) ? response.data : null,
    loadError: response.ok
      ? null
      : editorialErrorMessage(response.data, response.status),
    language,
    status,
  };
};

export const actions: Actions = {
  login: async ({ request, cookies, params, url, platform }) => {
    const locale = params.locale ?? 'en';
    const bindings = serverBindings(platform);
    if (!editorialSessionEnabled(bindings))
      return fail(503, { error: 'Editorial sessions are not configured.' });
    const form = await request.formData();
    const token = String(form.get('token') ?? '').trim();
    if (token.length < 32 || token.length > 512)
      return fail(400, { error: 'Enter a valid editorial API key.' });
    const response = await requestEditorialApi<unknown>(
      'editorial/me',
      token,
      {},
      bindings,
    );
    if (!response.ok || !isIdentity(response.data))
      return fail(response.status === 401 ? 401 : 502, {
        error: editorialErrorMessage(response.data, response.status),
      });
    const sealed = await sealEditorialToken(token, bindings);
    cookies.set(EDITORIAL_SESSION_COOKIE, sealed, {
      path: sessionPath(locale),
      httpOnly: true,
      secure: url.protocol === 'https:',
      sameSite: 'strict',
      maxAge: EDITORIAL_SESSION_MAX_AGE,
    });
    throw redirect(303, pagePath(locale));
  },
  logout: ({ cookies, params }) => {
    const locale = params.locale ?? 'en';
    removeSession(cookies, locale);
    throw redirect(303, pagePath(locale));
  },
  moderate: async ({ request, cookies, params, platform }) => {
    const locale = params.locale ?? 'en';
    const bindings = serverBindings(platform);
    const token = await openEditorialToken(
      cookies.get(EDITORIAL_SESSION_COOKIE),
      bindings,
    );
    if (!token)
      return fail(401, {
        error: 'Your editorial session expired. Sign in again.',
      });
    const form = await request.formData();
    const suggestionID = String(form.get('suggestionId') ?? '').trim();
    const decision = String(form.get('decision') ?? '').trim();
    const note = String(form.get('note') ?? '').trim();
    if (
      !/^[0-9a-fA-F-]{36}$/.test(suggestionID) ||
      !['in_review', 'accepted', 'rejected'].includes(decision) ||
      note.length < 3 ||
      note.length > 1000
    ) {
      return fail(400, {
        error: 'Select a valid decision and enter a short review note.',
      });
    }
    const response = await requestEditorialApi<unknown>(
      `editorial/community-suggestions/${suggestionID}/moderate`,
      token,
      { method: 'POST', body: { decision, note } },
      bindings,
    );
    if (response.status === 401) {
      removeSession(cookies, locale);
      return fail(401, {
        error: 'Your editorial session expired. Sign in again.',
      });
    }
    if (!response.ok)
      return fail(response.status, {
        error: editorialErrorMessage(response.data, response.status),
      });
    throw redirect(303, pagePath(locale));
  },
};
