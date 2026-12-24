import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { serverAmplifyBackendConfig } from '$lib/amplify/config';
import type { AmplifyCommunityAccount } from '$lib/amplify/types';
import {
  getOrCreateCommunityProfile,
  toAmplifyCommunityAccount,
  type CommunityProfileRow,
} from '$lib/server/community-profile';
import { isLocale, type Locale } from '$lib/types/locale';

export const load: PageServerLoad = async ({
  fetch,
  locals,
  params,
  platform,
  setHeaders,
}) => {
  setHeaders({ 'cache-control': 'no-store' });
  if (!isLocale(params.locale)) redirect(307, '/en/community/profile');
  const locale: Locale = params.locale;
  const session = locals.amplifySession;
  if (!session) {
    redirect(303, `/${locale}/community?auth=required#community-sign-in`);
  }

  const config = serverAmplifyBackendConfig(platform);
  let profile: CommunityProfileRow | null = null;
  let account: AmplifyCommunityAccount | null = null;
  if (config) {
    try {
      profile = await getOrCreateCommunityProfile(config, session, locale, fetch);
      account = toAmplifyCommunityAccount(session, profile);
    } catch {
      account = toAmplifyCommunityAccount(session, null);
    }
  } else {
    account = toAmplifyCommunityAccount(session, null);
  }

  return {
    locale,
    account,
    profile,
    profileAvailable: profile !== null,
  };
};
