<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { wisdomTopics } from '$lib/data/topics';
  import SearchBar from '$lib/components/search/SearchBar.svelte';
  import SearchResults from '$lib/components/search/SearchResults.svelte';
  import WisdomGrid from '$lib/components/wisdom/WisdomGrid.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.search')} description={translate(locale, 'search.placeholder')} {locale} path={`/${locale}/search`} />
<main id="main-content" class="page-surface search-page">
  <section class="search-hero"><div class="reading-width"><p class="eyebrow">GITA · {translate(locale, 'nav.search')}</p><h1>{translate(locale, 'nav.search')}</h1><p>{translate(locale, 'home.topicsBody')}</p><SearchBar {locale} value={data.query} action={localizePath(locale, '/search')} /></div></section>
  <section class="reading-width search-results-section" aria-labelledby="results-heading">
    {#if data.query}<div class="result-heading"><h2 id="results-heading">{translate(locale, 'search.results')}</h2><span>{data.results.length}</span></div><SearchResults {locale} results={data.results} query={data.query} />
    {:else}<div class="discovery-heading"><p class="eyebrow">{translate(locale, 'nav.wisdom')}</p><h2 id="results-heading">{translate(locale, 'home.topicsTitle')}</h2><p>{translate(locale, 'search.placeholder')}</p></div><WisdomGrid topics={wisdomTopics.slice(0, 6)} {locale} compact />{/if}
    <p class="search-note">{translate(locale, 'wisdom.referenceNote')}</p>
  </section>
</main>
<style>
  .search-page { min-height:70vh; padding-bottom:5rem; }
  .search-hero { padding:clamp(4rem,8vw,6.2rem) 0 3.4rem; color:var(--color-ivory); background:linear-gradient(112deg,#111e30,#20374f); }
  .eyebrow { color:var(--color-gold); }
  h1 { margin:.6rem 0 .6rem; font:500 clamp(2.5rem,5vw,3.8rem)/1.08 var(--font-display),Georgia,serif; letter-spacing:-.04em; }
  .search-hero p { color:rgba(245,239,228,.76); line-height:1.75; }
  .search-hero :global(.search-form) { margin-top:1.6rem; }
  .search-results-section { display:grid; gap:1.2rem; padding-top:2.8rem; }
  .result-heading { display:flex; align-items:center; justify-content:space-between; }
  .result-heading h2,.discovery-heading h2 { margin:0; font:500 1.8rem/1.2 var(--font-display),Georgia,serif; }
  .result-heading span { color:var(--ink-soft); font-size:.8rem; }
  .discovery-heading .eyebrow { margin:0 0 .4rem; color:var(--color-bronze); }
  .discovery-heading p:last-child { margin:.5rem 0 0; color:var(--ink-muted); }
  .search-note { margin:1rem 0 0; border-top:1px solid var(--border); padding-top:1rem; color:var(--ink-soft); font-size:.83rem; line-height:1.7; }
</style>
