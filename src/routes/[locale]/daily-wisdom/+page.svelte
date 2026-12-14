<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { localizePath } from '$lib/types/locale';
  import DailyWisdom from '$lib/components/wisdom/DailyWisdom.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.daily')} description={translate(locale, 'home.dailyBody')} {locale} path={`/${locale}/daily-wisdom`} />
<main id="main-content" class="page-surface daily-page">
  <section class="daily-hero"><div class="page-width"><p class="eyebrow">{translate(locale, 'nav.daily')} · {translate(locale, 'home.dailyBody')}</p><h1>{translate(locale, 'home.dailyTitle')}</h1><p>{translate(locale, 'home.dailyBody')}</p></div></section>
  <div class="reading-width daily-content"><DailyWisdom {locale} selection={data.dailyWisdom} />{#if !data.dailyWisdom}<section class="archive"><div><p class="eyebrow">{translate(locale, 'nav.daily')}</p><h2>{translate(locale, 'nav.daily')}</h2></div><EmptyState title={translate(locale, 'daily.emptyTitle')} description={translate(locale, 'daily.emptyBody')} /></section>{/if}<p class="method-link"><a href={localizePath(locale, '/about')}>{translate(locale, 'ui.sourceMethodology')} ↗</a></p></div>
</main>
<style>
  .daily-page { min-height:65vh; padding-bottom:5rem; }
  .daily-hero { padding:clamp(4rem,8vw,6rem) 0 3rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .eyebrow { color:var(--color-gold); }
  h1 { max-width:45rem; margin:.7rem 0 1rem; font:500 clamp(2.4rem,5vw,3.8rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; }
  .daily-hero p:last-child { max-width:42rem; color:rgba(245,239,228,.76); font-size:1.05rem; line-height:1.75; }
  .daily-content { display:grid; gap:3rem; padding-top:3rem; }
  .archive { display:grid; gap:1rem; }
  .archive .eyebrow { margin:0 0 .4rem; color:var(--color-bronze); }
  h2 { margin:0; font:500 1.75rem/1.2 var(--font-display),Georgia,serif; }
  .method-link { margin:0; text-align:right; }
  .method-link a { color:var(--color-bronze); font-size:.85rem; font-weight:700; text-decoration:none; }
</style>
