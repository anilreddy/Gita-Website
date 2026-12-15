<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import SearchBar from '$lib/components/search/SearchBar.svelte';
  import SearchResults from '$lib/components/search/SearchResults.svelte';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.search')} description={translate(locale, 'search.placeholder')} {locale} path={`/${locale}/search`} />
<main id="main-content" class="page-surface search-page">
  <PageHero
    className="search-hero"
    width="page"
    eyebrow={`GITA · ${translate(locale, 'nav.search')}`}
    title={translate(locale, 'nav.search')}
    description={translate(locale, 'home.topicsBody')}
  >
    <SearchBar {locale} value={data.query} action={localizePath(locale, '/search')} />
  </PageHero>
  <section class="page-width search-results-section" aria-labelledby="results-heading">
    {#if data.query}<div class="result-heading"><h2 id="results-heading">{translate(locale, 'search.results')}</h2><span>{data.results.length}</span></div><SearchResults {locale} results={data.results} query={data.query} />
    {:else}<div class="discovery-heading"><p class="eyebrow">{translate(locale, 'nav.wisdom')}</p><h2 id="results-heading">{translate(locale, 'home.topicsTitle')}</h2><p>{translate(locale, 'search.placeholder')}</p></div><WisdomCategoryGrid categories={data.categories} {locale} />{/if}
    <p class="search-note">{translate(locale, 'wisdom.referenceNote')}</p>
  </section>
</main>
<style>
  .search-page { min-height:70vh; padding-bottom:5rem; }
  :global(.search-hero .page-hero__extras) { width:min(100%,56rem); margin-top:1.9rem; }
  :global(.search-hero .search-form) { width:100%; min-height:4.2rem; }
  .search-results-section { display:grid; gap:1.4rem; padding-block:2.8rem 4rem; }
  .result-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
  .result-heading h2,.discovery-heading h2 { margin:0; font:650 1.8rem/1.2 var(--font-display),sans-serif; letter-spacing:-.045em; }
  .result-heading span { display:inline-grid; min-width:2rem; min-height:2rem; place-items:center; border-radius:999px; padding-inline:.5rem; color:var(--ink-muted); background:var(--surface-sand); font-size:.8rem; font-weight:650; }
  .discovery-heading .eyebrow { margin:0 0 .4rem; color:var(--accent); }
  .discovery-heading p:last-child { margin:.5rem 0 0; color:var(--ink-muted); }
  .search-note { margin:1rem 0 0; border-top:1px solid var(--border); padding-top:1rem; color:var(--ink-soft); font-size:.83rem; line-height:1.7; }
</style>
