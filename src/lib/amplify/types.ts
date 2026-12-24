import type { Locale } from '$lib/types/locale';

export interface AmplifyCommunityAccount {
  id: string;
  email: string;
  displayName: string;
  preferredLocale: Locale;
  createdAt: string;
  profileReady: boolean;
}
