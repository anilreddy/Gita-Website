<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { chapters } from '$lib/data/chapters';
  import { getChapterReferences } from '$lib/data/scripture-references';
  import { markChapterVisited } from '$lib/stores/reading-progress';
  import { translate } from '$lib/i18n/messages';
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import ChapterSummary from '$lib/components/chapters/ChapterSummary.svelte';
  import ReadingProgress from '$lib/components/scripture/ReadingProgress.svelte';
  import VerseCard from '$lib/components/scripture/VerseCard.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import type { ApiVerse } from '$lib/services/api';

  export let data: PageData;
  $: locale = data.locale as Locale;
  $: chapter = data.chapter;
  $: chapterReferences = getChapterReferences(chapter.number);
  $: displayedByNumber = new Map<number, ApiVerse>(data.publishedVerses.map((item) => [item.verse, item] as const));
  $: for (const item of data.provisionalVerses) {
    if (!displayedByNumber.has(item.verse)) displayedByNumber.set(item.verse, { chapter: item.chapter, verse: item.verse, sanskrit: item.sanskrit, transliteration: item.transliteration, translation: item.text, language: item.language });
  }
  onMount(() => { window.setTimeout(() => markChapterVisited(chapter.number), 0); });
</script>

<Seo title={`${translate(locale, 'ui.chapter')} ${chapter.number} · ${locale === 'en' ? chapter.englishTitle : chapter.sanskritTitle}`} description={locale === 'en' ? chapter.summaryEn : translate(locale, 'ui.summaryPending')} {locale} path={`/${locale}/gita/chapter-${chapter.number}`} />
<main id="main-content" class="page-surface chapter-page">
  <div class="page-width breadcrumb"><a href={localizePath(locale, '/gita')}>{translate(locale, 'nav.gita')}</a><span aria-hidden="true">/</span><span>{translate(locale, 'ui.chapter')} {chapter.number}</span></div>
  <div class="page-width chapter-layout">
    <aside class="chapter-aside" aria-label={translate(locale, 'ui.chapterNavigation')}>
      <ReadingProgress {locale} currentChapter={chapter.number} />
      <nav class="chapter-nav" aria-label={translate(locale, 'ui.chapterNavigation')}><h2>{translate(locale, 'ui.chapters')}</h2>{#each chapters as item (item.number)}<a class:current={item.number === chapter.number} aria-current={item.number === chapter.number ? 'page' : undefined} href={localizePath(locale, `/gita/chapter-${item.number}`)}><span>{String(item.number).padStart(2, '0')}</span><span lang="sa">{item.sanskritTitle}</span></a>{/each}</nav>
    </aside>
    <article class="chapter-main">
      <ChapterSummary {chapter} {locale} publishedTranslation={data.chapterTranslation} />
      <div class="chapter-notice"><span aria-hidden="true">✦</span><p>{#if locale === 'en'}Translations shown below are AI-assisted community drafts, not verified editions. Please suggest corrections; submissions are reviewed before any change is applied. Source and licensing checks are still in progress.{:else}{translate(locale, 'ui.contentPending')}{/if}</p></div>
      <section class="verse-section" aria-labelledby="verse-list-title">
        <div class="verse-heading"><div><p class="eyebrow">{translate(locale, 'ui.chapter')} {chapter.number}</p><h2 id="verse-list-title">{translate(locale, 'ui.verses')}</h2></div><span class="verse-count">{chapterReferences.length} {translate(locale, 'ui.verses')} · 700-reference index</span></div>
        
        <div class="verse-grid">{#each chapterReferences as reference (reference.reference)}<VerseCard {locale} chapter={reference.chapter} verse={reference.verse} compact publishedContent={displayedByNumber.get(reference.verse) ?? null} />{/each}</div>
      </section>
      <nav class="chapter-paging" aria-label={translate(locale, 'ui.chapterNavigation')}>
        {#if data.previousChapter}<a href={localizePath(locale, `/gita/chapter-${data.previousChapter.number}`)}><ArrowLeft size={16} /><span><small>{translate(locale, 'ui.previous')}</small><strong>{translate(locale, 'ui.chapter')} {data.previousChapter.number}</strong></span></a>{:else}<span></span>{/if}
        {#if data.nextChapter}<a class="next" href={localizePath(locale, `/gita/chapter-${data.nextChapter.number}`)}><span><small>{translate(locale, 'ui.next')}</small><strong>{translate(locale, 'ui.chapter')} {data.nextChapter.number}</strong></span><ArrowRight size={16} /></a>{/if}
      </nav>
    </article>
  </div>
</main>
<style>
  .chapter-page { padding-bottom:5rem; }
  .breadcrumb { display:flex; align-items:center; gap:.6rem; padding-block:1.25rem; color:var(--ink-soft); font-size:.82rem; }
  .breadcrumb a { color:var(--color-bronze); text-decoration:none; }
  .chapter-layout { display:grid; grid-template-columns:15.5rem minmax(0,1fr); align-items:start; gap:clamp(2rem,5vw,5rem); }
  .chapter-aside { position:sticky; top:1.5rem; display:grid; gap:1.2rem; max-height:calc(100vh - 3rem); overflow:auto; padding-bottom:1rem; }
  .chapter-nav { border:1px solid var(--border); border-radius:var(--radius-card); padding:.8rem; background:var(--surface-raised); }
  .chapter-nav h2 { margin:.2rem .55rem .65rem; font-size:.73rem; font-weight:750; letter-spacing:.1em; text-transform:uppercase; }
  .chapter-nav a { display:grid; grid-template-columns:1.8rem 1fr; align-items:center; gap:.6rem; border-radius:.5rem; padding:.5rem .55rem; color:var(--ink-muted); font-size:.77rem; text-decoration:none; }
  .chapter-nav a span:first-child { color:var(--color-bronze); font-family:var(--font-display),Georgia,serif; }
  .chapter-nav a span:last-child { overflow:hidden; font-family:var(--font-sanskrit),serif; text-overflow:ellipsis; white-space:nowrap; }
  .chapter-nav a:hover,.chapter-nav a.current { color:var(--ink); background:var(--surface-highlight); }
  .chapter-main { min-width:0; }
  .chapter-notice { display:flex; gap:.7rem; margin:1.5rem 0 2.5rem; border:1px solid var(--border); border-radius:.75rem; padding:.9rem 1rem; color:var(--ink-muted); background:var(--surface-status-warning); }
  .chapter-notice span { color:var(--color-warning); }
  .chapter-notice p { margin:0; font-size:.87rem; line-height:1.6; }
  .verse-section { display:grid; gap:1rem; }
  .verse-heading { display:flex; align-items:end; justify-content:space-between; gap:1rem; margin-bottom:.3rem; }
  .verse-heading .eyebrow { margin:0 0 .35rem; }
  .verse-heading h2 { margin:0; font:650 1.7rem/1.2 var(--font-display),sans-serif; letter-spacing:-.04em; }
  .verse-count { color:var(--ink-soft); font-size:.78rem; }
  .verse-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.55rem; }
  .chapter-paging { display:flex; justify-content:space-between; gap:1rem; margin-top:3rem; }
  .chapter-paging a { display:flex; min-width:9rem; align-items:center; gap:.65rem; border:1px solid var(--border); border-radius:.8rem; padding:.75rem; text-decoration:none; }
  .chapter-paging .next { margin-left:auto; text-align:right; }
  .chapter-paging a span { display:grid; line-height:1.3; }
  .chapter-paging small { color:var(--ink-soft); font-size:.7rem; }
  .chapter-paging strong { font-size:.9rem; }
  @media (max-width:900px) { .chapter-layout { grid-template-columns:1fr; } .chapter-aside { position:static; max-height:none; } .chapter-nav { display:none; } .verse-grid { grid-template-columns:repeat(5,minmax(0,1fr)); } }
  @media (max-width:560px) { .verse-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } .chapter-layout { gap:1.5rem; } .chapter-notice { margin:1.2rem 0 1.8rem; } }
</style>
