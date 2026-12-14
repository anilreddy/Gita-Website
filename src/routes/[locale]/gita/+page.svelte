<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { chapters, chapterDisplayTitle } from '$lib/data/chapters';
  import { translate } from '$lib/i18n/messages';
  import ChapterGrid from '$lib/components/chapters/ChapterGrid.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import { Search } from '@lucide/svelte';

  export let data: PageData;
  let filter = '';
  $: locale = data.locale as Locale;
  $: filtered = chapters.filter((chapter) => {
    const needle = filter.trim().toLocaleLowerCase(locale);
    if (!needle) return true;
    return chapterDisplayTitle(chapter, locale).toLocaleLowerCase(locale).includes(needle)
      || chapter.sanskritTitle.includes(filter.trim())
      || chapter.transliteration.toLocaleLowerCase(locale).includes(needle)
      || (locale === 'en' && chapter.englishTitle.toLocaleLowerCase('en').includes(needle));
  });

  function formatPercent(value: number): string {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;
  }
</script>

<Seo title={translate(locale, 'nav.gita')} description={translate(locale, 'home.chaptersBody')} {locale} path={`/${locale}/gita`} />
<main id="main-content" class="page-surface explorer">
  <section class="explorer-hero">
    <div class="page-width">
      <p class="eyebrow">{translate(locale, 'nav.gita')} · 18 {translate(locale, 'ui.chapters')}</p>
      <h1>{translate(locale, 'nav.gita')}</h1>
      <p class="lead">{translate(locale, 'home.chaptersBody')}</p>
      <div class="explorer-facts"><span>18 {translate(locale, 'ui.chapters')}</span><span>·</span><span>700 {translate(locale, 'ui.verses')}</span><span>·</span><span>{translate(locale, 'ui.contentPending')}</span></div>
    </div>
  </section>
  <section class="page-width completeness" aria-labelledby="completeness-title">
    <div class="completeness-heading">
      <p class="eyebrow">{translate(locale, 'ui.language')}</p>
      <h2 id="completeness-title">{translate(locale, 'ui.translationCoverage')}</h2>
    </div>
    {#if data.languageCompleteness?.length}
      <ul class="coverage-list">
        {#each data.languageCompleteness as item (item.languageCode)}
          {@const published = Math.min(item.publishedVerses, item.totalVerses)}
          <li>
            <div class="coverage-row">
              <h3><span lang={item.languageCode}>{item.nativeName}</span><small>{item.name}</small></h3>
              <p class="coverage-count">{published} / {item.totalVerses} {translate(locale, 'ui.verses')} {translate(locale, 'ui.published')}</p>
            </div>
            <progress
              max={item.totalVerses}
              value={published}
              aria-label={`${item.nativeName}: ${published} / ${item.totalVerses} ${translate(locale, 'ui.verses')} ${translate(locale, 'ui.published')}`}
            >{published} / {item.totalVerses}</progress>
            <p class="editorial-coverage">
              {translate(locale, 'ui.wordMeaning')}: {formatPercent(item.wordMeaningCoverage)} ·
              {translate(locale, 'ui.explanation')}: {formatPercent(item.explanationCoverage)}
            </p>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="coverage-unavailable" role="status">{translate(locale, 'ui.completenessUnavailable')}</p>
    {/if}
  </section>

  <section class="page-width explorer-content" aria-labelledby="chapter-list-title">
    <div class="list-heading"><div><p class="eyebrow">{translate(locale, 'ui.chapters')}</p><h2 id="chapter-list-title">{translate(locale, 'home.chaptersTitle')}</h2></div>
      <label class="chapter-search"><Search size={17} aria-hidden="true" /><span class="sr-only">{translate(locale, 'search.placeholder')}</span><input bind:value={filter} type="search" placeholder={translate(locale, 'search.placeholder')} /></label>
    </div>
    {#if filtered.length}<ChapterGrid chapters={filtered} {locale} />{:else}<p class="no-match" role="status">{translate(locale, 'search.empty')}</p>{/if}
  </section>
  <section class="editorial-note page-width"><span aria-hidden="true">✦</span><p>{translate(locale, 'home.notice')}</p><a href={localizePath(locale, '/about')}>{translate(locale, 'ui.sourceMethodology')} ↗</a></section>
</main>
<style>
  .explorer { min-height:70vh; }
  .completeness { display:grid; gap:1rem; padding-block:2rem 1rem; }
  .completeness-heading .eyebrow { margin:0 0 .35rem; }
  .completeness-heading h2 { margin:0; font:500 clamp(1.45rem,2.5vw,2rem)/1.2 var(--font-display),Georgia,serif; }
  .coverage-list { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.7rem; margin:0; padding:0; list-style:none; }
  .coverage-list li { display:grid; gap:.55rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:.85rem; background:var(--surface-raised); }
  .coverage-row { display:flex; align-items:flex-start; justify-content:space-between; gap:.5rem; }
  .coverage-row h3 { display:grid; gap:.08rem; margin:0; color:var(--ink); font-size:.94rem; font-weight:700; }
  .coverage-row small { color:var(--ink-soft); font-size:.7rem; font-weight:500; }
  .coverage-count { margin:0; color:var(--ink-muted); font-size:.75rem; text-align:right; }
  .coverage-list progress { width:100%; height:.7rem; accent-color:var(--color-bronze); }
  .editorial-coverage { margin:0; color:var(--ink-soft); font-size:.7rem; line-height:1.5; }
  .coverage-unavailable { margin:0; border:1px dashed var(--border); border-radius:var(--radius-card); padding:1rem; color:var(--ink-muted); }
  .explorer-hero { position:relative; overflow:hidden; padding:clamp(4rem,8vw,7rem) 0 3.5rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#1e344c); }
  .explorer-hero::after { position:absolute; right:-2rem; bottom:-8rem; width:25rem; height:25rem; border:1px solid rgba(215,180,106,.25); border-radius:50%; content:''; box-shadow:0 0 0 2rem rgba(215,180,106,.035),0 0 0 4rem rgba(215,180,106,.025); }
  .explorer-hero .page-width { position:relative; z-index:1; }
  .explorer-hero .eyebrow { color:var(--color-gold); }
  h1 { max-width:48rem; margin:.7rem 0 .7rem; font:500 clamp(2.5rem,5vw,4.25rem)/1.08 var(--font-display),Georgia,serif; letter-spacing:-.035em; }
  .lead { max-width:44rem; margin:0; color:rgba(245,239,228,.77); font-size:1.1rem; line-height:1.75; }
  .explorer-facts { display:flex; flex-wrap:wrap; gap:.6rem; margin-top:1.5rem; color:rgba(245,239,228,.64); font-size:.78rem; }
  .explorer-content { padding-block:3.5rem 4rem; }
  .list-heading { display:flex; align-items:end; justify-content:space-between; gap:2rem; margin-bottom:1.7rem; }
  .list-heading .eyebrow { margin:0 0 .45rem; }
  h2 { margin:0; font:500 clamp(1.6rem,3vw,2.3rem)/1.15 var(--font-display),Georgia,serif; }
  .chapter-search { display:flex; min-width:min(100%,20rem); align-items:center; gap:.55rem; border:1px solid var(--border-strong); border-radius:999px; padding:.7rem 1rem; color:var(--ink-soft); background:var(--surface-raised); }
  input { width:100%; border:0; outline:0; color:var(--ink); background:transparent; }
  .no-match { border:1px dashed var(--border); border-radius:var(--radius-card); padding:1.5rem; color:var(--ink-muted); text-align:center; }
  .editorial-note { display:flex; align-items:flex-start; gap:.8rem; border-top:1px solid var(--border); padding-block:1.2rem 3rem; color:var(--ink-muted); }
  .editorial-note span { color:var(--color-bronze); }
  .editorial-note p { flex:1; margin:0; font-size:.86rem; }
  .editorial-note a { color:var(--color-bronze); font-size:.85rem; font-weight:700; text-decoration:none; }
  @media (max-width:860px) { .coverage-list { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:650px) { .coverage-list { grid-template-columns:1fr; } .list-heading { align-items:stretch; flex-direction:column; gap:1rem; } .chapter-search { min-width:100%; } .editorial-note { flex-wrap:wrap; } .editorial-note a { margin-left:1.5rem; } }
</style>
