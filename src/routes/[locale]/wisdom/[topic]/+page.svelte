<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import VerseCard from '$lib/components/scripture/VerseCard.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
  $: topic = data.topic;
</script>
<Seo title={topic.title[locale]} description={locale === 'en' ? topic.descriptionEn : translate(locale, 'ui.contentUnavailable')} {locale} path={`/${locale}/wisdom/${topic.slug}`} />
<main id="main-content" class="page-surface topic-page">
  <div class="page-width breadcrumb"><a href={localizePath(locale, '/wisdom')}>{translate(locale, 'nav.wisdom')}</a><span aria-hidden="true">/</span><span>{topic.title[locale]}</span></div>
  <article class="reading-width topic-article">
    <p class="eyebrow">{translate(locale, 'nav.wisdom')} · {translate(locale, 'nav.learn')}</p>
    <span class="topic-symbol" aria-hidden="true">✺</span>
    <h1>{topic.title[locale]}</h1>
    {#if locale === 'en'}<p class="lead">{topic.descriptionEn}</p>{:else}<p class="lead" lang={locale}>{translate(locale, 'ui.contentUnavailable')}</p>{/if}
    <div class="editorial-note"><span aria-hidden="true">i</span><p>{translate(locale, 'wisdom.referenceNote')}</p></div>
    <section class="references" aria-labelledby="references-title"><div class="reference-heading"><p class="eyebrow">{translate(locale, 'ui.references')}</p><h2 id="references-title">{translate(locale, 'ui.references')}</h2></div><div class="reference-list">{#each topic.references as reference (`${reference.chapter}:${reference.verse}`)}<VerseCard {locale} chapter={reference.chapter} verse={reference.verse} compact />{/each}</div></section>
    <div class="return"><Button href={localizePath(locale, '/wisdom')} variant="outline">← {translate(locale, 'nav.wisdom')}</Button></div>
  </article>
</main>
<style>
  .topic-page { min-height:70vh; padding-bottom:5rem; }
  .breadcrumb { display:flex; flex-wrap:wrap; align-items:center; gap:.6rem; padding-block:1.2rem; color:var(--ink-soft); font-size:.82rem; }
  .breadcrumb a { color:var(--color-bronze); text-decoration:none; }
  .topic-article { padding-top:2rem; }
  .eyebrow { margin:0 0 .9rem; }
  .topic-symbol { color:var(--color-bronze); font-size:2rem; }
  h1 { max-width:46rem; margin:.5rem 0 .8rem; font:500 clamp(2.4rem,5vw,3.75rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; text-wrap:balance; }
  .lead { max-width:44rem; margin:0; color:var(--ink-muted); font-size:1.12rem; line-height:1.8; }
  .editorial-note { display:flex; gap:.8rem; margin:1.6rem 0 2.7rem; border:1px solid var(--border); border-radius:.8rem; padding:1rem; color:var(--ink-muted); background:rgba(255,253,248,.7); }
  .editorial-note span { display:grid; width:1.3rem; height:1.3rem; flex:0 0 auto; place-items:center; border:1px solid var(--border-strong); border-radius:50%; font-family:var(--font-display),Georgia,serif; font-size:.78rem; }
  .editorial-note p { margin:0; font-size:.86rem; line-height:1.7; }
  .reference-heading .eyebrow { margin:0 0 .35rem; }
  h2 { margin:0 0 1rem; font:500 1.8rem/1.2 var(--font-display),Georgia,serif; }
  .reference-list { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.65rem; }
  .return { margin-top:2.5rem; }
  @media (max-width:650px) { .reference-list { grid-template-columns:repeat(2,minmax(0,1fr)); } .topic-article { padding-top:1rem; } }
</style>
