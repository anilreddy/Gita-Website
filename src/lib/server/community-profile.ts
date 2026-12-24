import { createClient } from '@aws-amplifygen3/backend-client-js';
import type { AuthSession } from '@aws-amplifygen3/backend-client-js';
import type { AmplifyBackendConfig } from '$lib/amplify/config';
import type { AmplifyCommunityAccount } from '$lib/amplify/types';
import { isLocale, type Locale } from '$lib/types/locale';

export interface CommunityProfileRow {
  user_id: string;
  display_name: string;
  preferred_locale: string;
  created_at: string;
  updated_at: string;
}

export class CommunityProfileError extends Error {
  constructor(message = 'The community profile could not be loaded.') {
    super(message);
    this.name = 'CommunityProfileError';
  }
}

const PROFILE_COLUMNS =
  'user_id,display_name,preferred_locale,created_at,updated_at';

function profileClient(
  config: AmplifyBackendConfig,
  session: AuthSession,
  fetcher: typeof fetch,
) {
  // This is an end-user client: it carries the verified JWT and a publishable
  // key. It never uses service_role or bypasses PostgreSQL row-level security.
  return createClient(config.url, config.publishableKey, {
    webTokenProvider: () => session.access_token,
    global: { fetch: fetcher },
    auth: {
      // This server-side data client never owns a browser session. Use the
      // caller's verified JWT through webTokenProvider below and avoid token
      // mode's browser-only PKCE/session storage initialization.
      authMode: 'cookie',
      crossTabSync: false,
    },
  });
}

function initialDisplayName(session: AuthSession): string {
  const fromName = session.user.name?.trim();
  const fromEmail = session.user.email?.split('@', 1)[0]?.trim();
  const candidate = fromName || fromEmail || 'Gita reader';
  return [...candidate].slice(0, 80).join('') || 'Gita reader';
}

function asProfile(value: unknown): CommunityProfileRow | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Partial<CommunityProfileRow>;
  if (
    typeof row.user_id !== 'string' ||
    typeof row.display_name !== 'string' ||
    typeof row.preferred_locale !== 'string' ||
    typeof row.created_at !== 'string' ||
    typeof row.updated_at !== 'string'
  ) {
    return null;
  }
  return row as CommunityProfileRow;
}

export async function getCommunityProfile(
  config: AmplifyBackendConfig,
  session: AuthSession,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<CommunityProfileRow | null> {
  const backend = profileClient(config, session, fetcher);
  const { data, error } = await backend
    .from('community_profiles')
    .select(PROFILE_COLUMNS)
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error) throw new CommunityProfileError();
  if (data === null) return null;
  const profile = asProfile(data);
  if (!profile || profile.user_id !== session.user.id) {
    throw new CommunityProfileError();
  }
  return profile;
}

export async function getOrCreateCommunityProfile(
  config: AmplifyBackendConfig,
  session: AuthSession,
  locale: Locale,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<CommunityProfileRow> {
  const existing = await getCommunityProfile(config, session, fetcher);
  if (existing) return existing;

  const backend = profileClient(config, session, fetcher);
  const { data, error } = await backend
    .from('community_profiles')
    .upsert(
      {
        display_name: initialDisplayName(session),
        preferred_locale: locale,
      },
      { onConflict: 'user_id', ignoreDuplicates: true },
    )
    .select(PROFILE_COLUMNS)
    .maybeSingle();

  if (error) throw new CommunityProfileError();
  const created = data === null ? null : asProfile(data);
  if (created) {
    if (created.user_id !== session.user.id) throw new CommunityProfileError();
    return created;
  }

  // Another request may have created the profile after the first read. The
  // insert uses auth.uid() as the database default and ON CONFLICT DO NOTHING;
  // this read recovers the winner without overwriting their chosen profile.
  const raced = await getCommunityProfile(config, session, fetcher);
  if (!raced) throw new CommunityProfileError();
  return raced;
}

export async function updateCommunityProfile(
  config: AmplifyBackendConfig,
  session: AuthSession,
  input: { displayName: string; preferredLocale: Locale },
  fetcher: typeof fetch = globalThis.fetch,
): Promise<CommunityProfileRow> {
  await getOrCreateCommunityProfile(
    config,
    session,
    input.preferredLocale,
    fetcher,
  );

  const backend = profileClient(config, session, fetcher);
  const { data, error } = await backend
    .from('community_profiles')
    .update({
      display_name: input.displayName,
      preferred_locale: input.preferredLocale,
    })
    .eq('user_id', session.user.id)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) throw new CommunityProfileError();
  const profile = asProfile(data);
  if (!profile || profile.user_id !== session.user.id) {
    throw new CommunityProfileError();
  }
  return profile;
}

export function toAmplifyCommunityAccount(
  session: AuthSession,
  profile: CommunityProfileRow | null,
): AmplifyCommunityAccount {
  const profileLocale = profile?.preferred_locale;
  const preferredLocale = isLocale(profileLocale) ? profileLocale : 'en';
  const authName = session.user.name?.trim();
  const emailName = session.user.email?.split('@', 1)[0]?.trim();
  return {
    id: session.user.id,
    email: session.user.email ?? '',
    displayName:
      profile?.display_name || authName || emailName || 'Gita reader',
    preferredLocale,
    createdAt: profile?.created_at || session.user.created_at || '',
    profileReady: profile !== null,
  };
}

export function validateProfileInput(value: unknown): {
  displayName: string;
  preferredLocale: Locale;
} | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const allowedKeys = new Set(['displayName', 'preferredLocale']);
  if (Object.keys(record).some((key) => !allowedKeys.has(key))) return null;
  if (
    typeof record.displayName !== 'string' ||
    typeof record.preferredLocale !== 'string'
  ) {
    return null;
  }

  const displayName = record.displayName.trim();
  if ([...displayName].length < 1 || [...displayName].length > 80) return null;
  if (!isLocale(record.preferredLocale)) return null;

  return { displayName, preferredLocale: record.preferredLocale };
}
