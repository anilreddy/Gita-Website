<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { localizePath } from '$lib/types/locale';
  import DailyWisdom from '$lib/components/wisdom/DailyWisdom.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.daily')} description={translate(locale, 'home.dailyBody')} {locale} path={`/${locale}/daily-wisdom`} />
<main id="main-content" class="page-surface daily-page">
  <PageHero
    className="daily-hero"
    width="reading"
    eyebrow={`${translate(locale, 'nav.daily')} · ${translate(locale, 'home.dailyBody')}`}
    title={translate(locale, 'home.dailyTitle')}
    description={translate(locale, 'home.dailyBody')}
  />
  <div class="reading-width daily-content">
    <form class="archive-filter" method="GET" aria-label={translate(locale, 'daily.archive')}>
      <label for="daily-date">{translate(locale, 'daily.chooseDate')}</label>
      <input id="daily-date" type="date" name="date" value={data.selectedDate ?? ''} />
      <button type="submit">{translate(locale, 'daily.viewDate')}</button>
    </form>
    <DailyWisdom {locale} selection={data.dailyWisdom} />{#if !data.dailyWisdom}<section class="archive"><div><p class="eyebrow">{translate(locale, 'nav.daily')}</p><h2>{translate(locale, 'nav.daily')}</h2></div><EmptyState title={translate(locale, 'daily.emptyTitle')} description={translate(locale, 'daily.emptyBody')} /></section>{/if}<p class="method-link"><a href={localizePath(locale, '/about')}>{translate(locale, 'ui.sourceMethodology')} ↗</a></p></div>
</main>
<style>
  .daily-page { min-height:65vh; padding-bottom:5rem; }
  .daily-content { display:grid; gap:2rem; padding-top:3rem; }
  .archive-filter { display:grid; grid-template-columns:max-content minmax(0,1fr) max-content; align-items:center; gap:.6rem .8rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1rem; background:var(--surface-raised); }
  .archive-filter label { color:var(--ink-muted); font-size:.82rem; font-weight:650; }
  .archive-filter input { width:100%; min-width:0; min-height:2.5rem; border:1px solid var(--border); border-radius:.55rem; padding:.45rem .65rem; color:var(--ink); background:var(--surface); font:inherit; }
  .archive-filter button { min-height:2.5rem; border:1px solid var(--color-bronze); border-radius:999px; padding:.5rem .9rem; color:var(--color-bronze); background:var(--surface); font-size:.8rem; font-weight:650; white-space:nowrap; cursor:pointer; }
  .archive-filter input:focus-visible,.archive-filter button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  .archive { display:grid; gap:1rem; }
  .archive .eyebrow { margin:0 0 .4rem; color:var(--color-bronze); }
  h2 { margin:0; font:650 1.55rem/1.2 var(--font-display),sans-serif; letter-spacing:-.04em; }
  .method-link { margin:0; text-align:right; }
  .method-link a { color:var(--color-bronze); font-size:.85rem; font-weight:700; text-decoration:none; }
  @media (max-width:560px) {
    .archive-filter { grid-template-columns:minmax(0,1fr) max-content; align-items:stretch; gap:.75rem; }
    .archive-filter label { grid-column:1 / -1; }
  }
</style>
