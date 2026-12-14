<script lang="ts">
  import { browser } from '$app/env';
  import { page } from '$app/state';
  import type { LayoutData } from './$types';
  import { pathWithoutLocale } from '$lib/types/locale';
  import SkipLink from '$lib/components/accessibility/SkipLink.svelte';
  import SiteHeader from '$lib/components/layout/SiteHeader.svelte';
  import SiteFooter from '$lib/components/layout/SiteFooter.svelte';
  import AmbientMusic from '$lib/components/layout/AmbientMusic.svelte';

  export let data: LayoutData;
  $: locale = data.locale;
  $: path = pathWithoutLocale(page.url.pathname);
  $: home = path === '/';

  // Client-side locale changes do not make a new document request.
  $: if (browser) document.documentElement.lang = data.locale;
</script>

<SkipLink {locale} />
<SiteHeader {locale} currentPath={page.url.pathname} isHome={home} />
<slot />
<SiteFooter {locale} />
<AmbientMusic />
