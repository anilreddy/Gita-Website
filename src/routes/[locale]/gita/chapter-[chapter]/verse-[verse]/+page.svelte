<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { communityText } from '$lib/i18n/community';
  import { bookmarkEntries, toggleBookmark } from '$lib/stores/bookmarks';
  import { markVerseVisited } from '$lib/stores/reading-progress';
  import { BookMarked, Bookmark, Bot, Share2 } from '@lucide/svelte';
  import VerseReader from '$lib/components/scripture/VerseReader.svelte';
  import VerseNavigation from '$lib/components/scripture/VerseNavigation.svelte';
  import FontSizeControl from '$lib/components/accessibility/FontSizeControl.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PersonalReflection from '$lib/components/scripture/PersonalReflection.svelte';

  export let data: PageData;
  let shareNotice = '';
  $: locale = data.locale as Locale;
  $: chapter = data.chapter;
  $: verse = data.verse;
  $: reference = `${chapter.number}:${verse}`;
  $: saved = $bookmarkEntries.some((entry) => entry.id === reference);

  onMount(() => markVerseVisited(chapter.number, verse));

  async function toggleSaved() {
    await toggleBookmark(chapter.number, verse);
  }

  async function shareReference() {
    const url = typeof window === 'undefined' ? '' : new URL(page.url.pathname, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title: `Bhagavad Gita ${reference}`, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        shareNotice = translate(locale, 'ui.referenceCopied');
      }
    } catch {
      shareNotice = '';
    }
  }

  async function save() { await toggleSaved(); }
</script>

<Seo title={`${translate(locale, 'ui.chapter')} ${chapter.number} · ${locale === 'en' ? chapter.englishTitle : chapter.sanskritTitle} ${translate(locale, 'ui.verse')} ${verse}`} description={translate(locale, 'ui.contentPending')} {locale} path={`/${locale}/gita/chapter-${chapter.number}/verse-${verse}`} />
<main id="main-content" class="page-surface verse-page">
  <div class="page-width breadcrumb"><a href={localizePath(locale, '/gita')}>{translate(locale, 'nav.gita')}</a><span aria-hidden="true">/</span><a href={localizePath(locale, `/gita/chapter-${chapter.number}`)}>{translate(locale, 'ui.chapter')} {chapter.number}</a><span aria-hidden="true">/</span><span>{chapter.number}:{verse}</span></div>
  <article class="reading-width reading-article">
    <header class="verse-header">
      <p class="eyebrow">{translate(locale, 'ui.chapter')} {chapter.number} · {chapter.sanskritTitle}</p>
      <h1>{chapter.number}<span>·</span>{verse}</h1>
      <p class="verse-context">{chapter.sanskritTitle} <span aria-hidden="true">·</span> {chapter.transliteration}</p>
      <div class="reader-tools">
        <button class:saved type="button" aria-pressed={saved} aria-label={translate(locale, saved ? 'ui.removeBookmark' : 'ui.bookmark')} onclick={save}>
          {#if saved}<BookMarked size={18} aria-hidden="true" />{translate(locale, 'ui.saved')}{:else}<Bookmark size={18} aria-hidden="true" />{translate(locale, 'ui.bookmark')}{/if}
        </button>
        <button type="button" class="share-button" aria-label={translate(locale, 'ui.shareReference')} onclick={shareReference}><Share2 size={18} aria-hidden="true" />{translate(locale, 'ui.share')}</button>
        <a class="assistant-link" href={localizePath(locale, `/assistant?chapter=${chapter.number}&verse=${verse}`)}>
          <Bot size={18} aria-hidden="true" />{translate(locale, 'nav.assistant')}
        </a>
        <FontSizeControl {locale} />
      </div>
      <span class="share-status" aria-live="polite">{shareNotice}</span>
    </header>

    <div class="verse-content">
      <VerseReader
        {locale}
        chapter={chapter.number}
        {verse}
        publishedVerse={data.publishedVerse}
        provisionalVerse={data.provisionalVerse}
        publishedTranslation={data.publishedTranslation}
        publishedWordMeanings={data.publishedWordMeanings}
        publishedExplanation={data.publishedExplanation}
        draftWordMeanings={data.draftWordMeanings}
        draftSimpleExplanation={data.draftSimpleExplanation}
        translationLanguages={data.translationLanguages}
      />
    </div>

    <PersonalReflection {locale} chapter={chapter.number} {verse} />

    <div class="source-method"><span aria-hidden="true">✦</span><p>{translate(locale, 'wisdom.referenceNote')}</p></div>
    <p class="community-link"><a href={localizePath(locale, `/community?chapter=${chapter.number}&verse=${verse}`)}>{communityText(locale, 'compare')} →</a></p>
    <VerseNavigation {locale} previous={data.previous} next={data.next} />
    <div class="return-link"><a href={localizePath(locale, `/gita/chapter-${chapter.number}`)}>← {translate(locale, 'ui.chapter')} {chapter.number}</a></div>
  </article>
</main>
<style>
  .verse-page { min-height:70vh; padding-bottom:5rem; }
  .breadcrumb { display:flex; flex-wrap:wrap; align-items:center; gap:.6rem; padding-block:1.2rem; color:var(--ink-soft); font-size:.82rem; }
  .breadcrumb a { color:var(--color-bronze); text-decoration:none; }
  .reading-article { padding-top:2rem; }
  .verse-header { position:relative; margin-bottom:2.2rem; border-bottom:1px solid var(--border); padding-bottom:1.3rem; }
  .eyebrow { margin:0 0 .8rem; }
  h1 { display:flex; align-items:baseline; gap:.18em; margin:0; color:var(--ink); font:650 clamp(3.1rem,8vw,5.2rem)/1 var(--font-display),sans-serif; letter-spacing:-.07em; }
  h1 span { color:var(--color-gold); font-size:.7em; }
  .verse-context { margin:.85rem 0 0; color:var(--ink-muted); font-family:var(--font-sanskrit),var(--font-body),serif; font-size:1.05rem; line-height:1.7; }
  .reader-tools { display:flex; flex-wrap:wrap; align-items:center; gap:.6rem; margin-top:1.4rem; }
  .reader-tools button { display:inline-flex; min-height:2.65rem; align-items:center; justify-content:center; gap:.5rem; border:1px solid var(--border); border-radius:999px; padding:.6rem .9rem; color:var(--ink); background:var(--surface-raised); font-size:.84rem; font-weight:650; cursor:pointer; transition:background var(--motion-fast),border-color var(--motion-fast); }
  .reader-tools button:hover,.reader-tools button.saved { border-color:var(--color-bronze); color:var(--accent); background:var(--surface-highlight); }
  .reader-tools .assistant-link { display:inline-flex; min-height:2.65rem; align-items:center; justify-content:center; gap:.5rem; border:1px solid var(--border); border-radius:999px; padding:.6rem .9rem; color:var(--ink); background:var(--surface-raised); font-size:.84rem; font-weight:650; text-decoration:none; transition:background var(--motion-fast),border-color var(--motion-fast); }
  .reader-tools .assistant-link:hover { border-color:var(--color-bronze); color:var(--accent); background:var(--surface-highlight); }
  .reader-tools .assistant-link:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  .reader-tools .share-button { background:transparent; }
  .reader-tools :global(.font-control) { margin-left:auto; }
  .share-status { display:block; min-height:1.2rem; margin-top:.45rem; color:var(--color-success); font-size:.78rem; }
  .verse-content { font-size:calc(1rem * var(--reader-scale, 1)); }
  .source-method { display:flex; gap:.7rem; margin-top:2rem; border-top:1px solid var(--border); padding-top:1rem; color:var(--ink-muted); }
  .source-method span { color:var(--color-bronze); }
  .source-method p { margin:0; font-size:.84rem; line-height:1.7; }
  .community-link { margin:1.3rem 0; text-align:center; }
  .community-link a { color:var(--color-bronze); font-size:.9rem; font-weight:700; text-decoration:none; }
  .community-link a:hover { text-decoration:underline; }
  .return-link { margin-top:1.6rem; text-align:center; }
  .return-link a { color:var(--color-bronze); font-size:.9rem; font-weight:650; text-decoration:none; }
  @media (max-width:520px) { .reading-article { padding-top:1.25rem; } .reader-tools { gap:.45rem; } .reader-tools button,.reader-tools .assistant-link { padding:.55rem .72rem; font-size:.78rem; } }
</style>
