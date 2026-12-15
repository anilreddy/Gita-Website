<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import SearchBar from '$lib/components/search/SearchBar.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.wisdom')} description={translate(locale, 'home.topicsBody')} {locale} path={`/${locale}/wisdom`} />
<main id="main-content" class="page-surface wisdom-page">
  <PageHero
    className="wisdom-hero"
    eyebrow={`${translate(locale, 'nav.wisdom')} · ${translate(locale, 'ui.references')}`}
    title={translate(locale, 'home.topicsTitle')}
    description={translate(locale, 'home.topicsBody')}
  >
    <p class="notice">{translate(locale, 'wisdom.referenceNote')}</p>
    <div class="hero-search"><SearchBar {locale} action={localizePath(locale, '/search')} /></div>
  </PageHero>
  <section class="page-width category-list" aria-labelledby="category-heading">
    <div class="category-heading-row">
      <div><p class="eyebrow">GITA · {translate(locale, 'nav.wisdom')}</p><h2 id="category-heading">{translate(locale, 'home.topicsTitle')}</h2></div>
      <span>{data.categories.length} · {translate(locale, 'ui.available')}</span>
    </div>
    <WisdomCategoryGrid categories={data.categories} {locale} />
    <p class="publication-note">{translate(locale, 'ui.contentUnavailable')}</p>
  </section>
</main>
<style>
  .wisdom-page { min-height:65vh; padding-bottom:5rem; }
  .notice { max-width:50rem; margin:0; border-left:2px solid var(--accent); padding:.1rem 0 .1rem .85rem; color:var(--ink-muted); font-size:.84rem; line-height:1.65; }
  .hero-search { width:min(100%,48rem); }
  .category-list { padding-block:3rem 1rem; }
  .category-heading-row { display:flex; width:100%; max-width:none; align-items:flex-end; justify-content:space-between; gap:1.5rem; margin-bottom:1.5rem; }
  .category-heading-row .eyebrow { margin:0 0 .45rem; color:var(--color-bronze); }
  .category-heading-row h2 { margin:0; font:650 clamp(1.6rem,3vw,2rem)/1.2 var(--font-display),sans-serif; letter-spacing:-.04em; }
  .category-heading-row>span { color:var(--ink-soft); font-size:.8rem; }
  .publication-note { margin:1.5rem 0 0; border-top:1px solid var(--border); padding-top:1rem; color:var(--ink-soft); font-size:.82rem; line-height:1.6; }
  @media (max-width:620px) { .category-heading-row { align-items:flex-start; flex-direction:column; gap:.5rem; } .category-list { padding-top:2.2rem; } }
</style>
