<script lang="ts">
  import type { Chapter } from '$lib/data/chapters';
  import { chapterDescription, chapterDisplayTitle } from '$lib/data/chapters';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import type { ApiPublishedChapterTranslation } from '$lib/services/api';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ContentProvenance from '$lib/components/scripture/ContentProvenance.svelte';
  import ChapterLearningPreview from './ChapterLearningPreview.svelte';
  export let chapter: Chapter;
  export let locale: Locale;
  export let publishedTranslation: ApiPublishedChapterTranslation | null = null;

  $: title = publishedTranslation?.title?.trim() || chapterDisplayTitle(chapter, locale);
  $: summary = publishedTranslation?.summary?.trim() || chapterDescription(chapter, locale);
  $: introduction = publishedTranslation?.introduction?.trim();
  $: concepts = publishedTranslation?.keyConcepts?.filter((item) => item.trim()) ?? [];
  $: objectives = publishedTranslation?.learningObjectives?.filter((item) => item.trim()) ?? [];
  $: attribution = [...new Set([publishedTranslation?.source?.attribution, publishedTranslation?.attribution]
    .map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
</script>
<section class="chapter-summary">
  <Badge>{translate(locale, 'ui.chapter')} {String(chapter.number).padStart(2, '0')}</Badge>
  <h1 lang={publishedTranslation?.title?.trim() ? locale : locale === 'en' ? 'en' : 'sa'}>{title}</h1>
  <p class="sanskrit" lang="sa">{chapter.sanskritTitle}</p>
  <p class="transliteration" lang="sa-Latn">{chapter.transliteration}</p>
  {#if summary}<p class="description" lang={publishedTranslation ? locale : locale === 'en' ? 'en' : undefined}>{summary}</p>{:else}<p class="description" lang={locale}>{translate(locale, 'ui.summaryPending')}</p>{/if}
  {#if locale === 'en' && !publishedTranslation}
    <ChapterLearningPreview {chapter} />
  {/if}
  {#if introduction}
    <h2>{translate(locale, 'ui.introduction')}</h2>
    <p class="description" lang={locale}>{introduction}</p>
  {/if}
  {#if concepts.length}
    <div class="chapter-details">
      <h2>{translate(locale, 'ui.keyConcepts')}</h2>
      <ul>{#each concepts as concept}<li lang={locale}>{concept}</li>{/each}</ul>
    </div>
  {/if}
  {#if objectives.length}
    <div class="chapter-details">
      <h2>{translate(locale, 'ui.learningObjectives')}</h2>
      <ul>{#each objectives as objective}<li lang={locale}>{objective}</li>{/each}</ul>
    </div>
  {/if}
  {#if publishedTranslation}
    <ContentProvenance
      {locale}
      source={publishedTranslation.source?.name}
      license={publishedTranslation.source?.license}
      attribution={attribution.join(' · ') || undefined}
    />
    {#if publishedTranslation.isAiAssisted}<p class="ai-note">{translate(locale, 'ui.aiAssisted')}</p>{/if}
  {/if}
  <div class="chapter-meta"><span>{chapter.verseCount} {translate(locale, 'ui.verses')}</span></div>
</section>
<style>
  .chapter-summary { display:grid; justify-items:start; max-width:52rem; }
  h1 { margin:1rem 0 .2rem; font:500 clamp(2rem,5vw,3.35rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; text-wrap:balance; }
  h2 { margin:.55rem 0 .2rem; font-size:.85rem; font-weight:750; }
  .sanskrit { margin:.3rem 0 0; color:var(--color-bronze); font:400 clamp(1.4rem,3vw,2rem)/1.65 var(--font-sanskrit),serif; }
  .transliteration { margin:.2rem 0 .8rem; color:var(--ink-soft); }
  .description { max-width:47rem; margin:.8rem 0 1rem; color:var(--ink-muted); font-size:1.06rem; line-height:1.75; }
  .chapter-details { margin:.2rem 0 .8rem; color:var(--ink-muted); }
  .chapter-details ul { display:flex; flex-wrap:wrap; gap:.4rem; margin:.4rem 0; padding:0; list-style:none; }
  .chapter-details li { border:1px solid var(--border); border-radius:999px; padding:.35rem .65rem; background:var(--surface-raised); font-size:.8rem; }
  .ai-note { margin:0; color:var(--ink-soft); font-size:.8rem; }
  .chapter-meta { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem; color:var(--ink-soft); font-size:.8rem; }
</style>
