<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import SearchBar from '$lib/components/search/SearchBar.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.wisdom')} description={translate(locale, 'home.topicsBody')} {locale} path={`/${locale}/wisdom`} />
<main id="main-content" class="page-surface wisdom-page">
  <section class="wisdom-hero">
    <div class="page-width hero-inner">
      <p class="eyebrow">{translate(locale, 'nav.wisdom')} · {translate(locale, 'ui.references')}</p>
      <h1>{translate(locale, 'home.topicsTitle')}</h1>
      <p class="lead">{translate(locale, 'home.topicsBody')}</p>
      <p class="notice">{translate(locale, 'wisdom.referenceNote')}</p>
      <SearchBar {locale} action={localizePath(locale, '/search')} />
    </div>
  </section>
  <section class="page-width category-list" aria-labelledby="category-heading">
    <div class="section-heading">
      <div><p class="eyebrow">GITA · {translate(locale, 'nav.wisdom')}</p><h2 id="category-heading">{translate(locale, 'home.topicsTitle')}</h2></div>
      <span>{data.categories.length} · {translate(locale, 'ui.available')}</span>
    </div>
    <WisdomCategoryGrid categories={data.categories} {locale} />
    <p class="publication-note">{translate(locale, 'ui.contentUnavailable')}</p>
  </section>
</main>
<style>
  .wisdom-page { min-height:65vh; padding-bottom:5rem; }
  .wisdom-hero { padding:clamp(4rem,8vw,6.5rem) 0 3rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .hero-inner { max-width:64rem; }
  .eyebrow { color:var(--color-gold); }
  h1 { max-width:54rem; margin:.7rem 0 1rem; font:500 clamp(2.4rem,5vw,4rem)/1.08 var(--font-display),Georgia,serif; letter-spacing:-.04em; text-wrap:balance; }
  .lead { max-width:42rem; margin:0; color:rgba(245,239,228,.78); font-size:1.08rem; line-height:1.75; }
  .notice { max-width:50rem; margin:1.4rem 0 1.1rem; border-left:2px solid var(--color-gold); padding-left:.85rem; color:rgba(245,239,228,.72); font-size:.82rem; line-height:1.65; }
  .wisdom-hero :global(.search-form) { max-width:48rem; margin-top:1.35rem; }
  .category-list { padding-block:3rem 1rem; }
  .section-heading { display:flex; align-items:end; justify-content:space-between; gap:1.5rem; margin-bottom:1.5rem; }
  .section-heading .eyebrow { margin:0 0 .45rem; color:var(--color-bronze); }
  h2 { margin:0; font:500 clamp(1.6rem,3vw,2rem)/1.2 var(--font-display),Georgia,serif; }
  .section-heading>span { color:var(--ink-soft); font-size:.8rem; }
  .publication-note { margin:1.5rem 0 0; border-top:1px solid var(--border); padding-top:1rem; color:var(--ink-soft); font-size:.82rem; line-height:1.6; }
  @media (max-width:620px) { .section-heading { align-items:flex-start; flex-direction:column; gap:.5rem; } .category-list { padding-top:2.2rem; } }
</style>
