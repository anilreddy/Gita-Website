<script lang="ts">
  import type { Chapter } from '$lib/data/chapters';
  import { chapterDescription, chapterDisplayTitle } from '$lib/data/chapters';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import Badge from '$lib/components/ui/Badge.svelte';
  export let chapter: Chapter;
  export let locale: Locale;
</script>
<section class="chapter-summary">
  <Badge>{translate(locale, 'ui.chapter')} {String(chapter.number).padStart(2, '0')}</Badge>
  <h1 lang={locale === 'en' ? 'en' : 'sa'}>{chapterDisplayTitle(chapter, locale)}</h1>
  <p class="sanskrit" lang="sa">{chapter.sanskritTitle}</p>
  <p class="transliteration" lang="sa-Latn">{chapter.transliteration}</p>
  {#if chapterDescription(chapter, locale)}<p class="description">{chapterDescription(chapter, locale)}</p>{:else}<p class="description" lang={locale}>{translate(locale, 'ui.summaryPending')}</p>{/if}
  <div class="chapter-meta"><span>{chapter.verseCount} {translate(locale, 'ui.verses')}</span><span>·</span><span>{translate(locale, 'ui.contentPending')}</span></div>
</section>
<style>
  .chapter-summary { max-width:52rem; }
  h1 { margin:1rem 0 .2rem; font:500 clamp(2rem,5vw,3.35rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; text-wrap:balance; }
  .sanskrit { margin:.3rem 0 0; color:var(--color-bronze); font:400 clamp(1.4rem,3vw,2rem)/1.65 var(--font-sanskrit),serif; }
  .transliteration { margin:.2rem 0 .8rem; color:var(--ink-soft); }
  .description { max-width:47rem; margin:.8rem 0 1rem; color:var(--ink-muted); font-size:1.06rem; line-height:1.75; }
  .chapter-meta { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem; color:var(--ink-soft); font-size:.8rem; }
</style>
