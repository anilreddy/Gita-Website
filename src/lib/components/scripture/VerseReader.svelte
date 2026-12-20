<script lang="ts">
  import SanskritVerse from './SanskritVerse.svelte';
  import TranslationPanel from './TranslationPanel.svelte';
  import VerseLanguageNavigation from './VerseLanguageNavigation.svelte';
  import ContentProvenance from './ContentProvenance.svelte';
  import type { ApiPublishedExplanation, ApiPublishedTranslation, ApiPublishedWordMeaningSet, ApiVerse } from '$lib/services/api';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import DraftWordMeanings from './DraftWordMeanings.svelte';
  import DraftSimpleExplanation from './DraftSimpleExplanation.svelte';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { communityText } from '$lib/i18n/community';
  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  export let publishedVerse: ApiVerse | null = null;
  export let provisionalVerse: { text: string; sanskrit: string; transliteration: string; sourceTitle: string; sourceUrl: string; sourceLicense: string; sourceRightsReviewStatus: string } | null = null;
  export let publishedTranslation: ApiPublishedTranslation | null = null;
  export let publishedWordMeanings: ApiPublishedWordMeaningSet | null = null;
  export let publishedExplanation: ApiPublishedExplanation | null = null;
  export let draftSimpleExplanation: { record: import('$lib/server/draft-explanations').DraftSimpleExplanation; source: import('$lib/server/draft-explanations').DraftExplanationSource } | null = null;
  export let draftWordMeanings: { record: import('$lib/server/draft-word-meanings').DraftWordMeaning; source: import('$lib/server/draft-word-meanings').DraftWordMeaningSource } | null = null;
  export let translationLanguages: Locale[] = [];
  $: translationText = publishedTranslation?.text ?? null;
  $: translationSource = publishedTranslation?.source.name ?? null;
  $: wordAttribution = mergeAttributions(publishedWordMeanings?.source?.attribution, publishedWordMeanings?.attribution);
  $: explanationAttribution = mergeAttributions(publishedExplanation?.source?.attribution, publishedExplanation?.attribution);

  function mergeAttributions(...values: (string | undefined)[]): string | undefined {
    const entries = values.map((value) => value?.trim()).filter((value): value is string => Boolean(value));
    return [...new Set(entries)].join(' · ') || undefined;
  }
</script>
<div class="reader-stack">
  <SanskritVerse {locale} sanskrit={publishedVerse?.sanskrit ?? provisionalVerse?.sanskrit ?? null} transliteration={publishedVerse?.transliteration ?? provisionalVerse?.transliteration ?? null} emptyMessage={translate(locale, 'ui.contentPending')} />
  <TranslationPanel
    {locale}
    text={translationText ?? provisionalVerse?.text ?? null}
    source={translationSource ?? provisionalVerse?.sourceTitle ?? null}
    translator={publishedTranslation?.translator ?? null}
    license={publishedTranslation?.source.license ?? null}
    attribution={publishedTranslation?.source.attribution ?? null}
    aiAssisted={publishedTranslation?.isAiAssisted ?? Boolean(provisionalVerse)}
    provisional={Boolean(!publishedTranslation && provisionalVerse)}
    provisionalNotice={provisionalVerse ? `${communityText(locale, 'provisionalNotice')} Source rights review: ${provisionalVerse.sourceRightsReviewStatus}. ${provisionalVerse.sourceLicense}. ${provisionalVerse.sourceUrl}` : null}
  />
  <VerseLanguageNavigation {locale} {chapter} {verse} publishedLanguages={translationLanguages} />
  {#if provisionalVerse && !publishedTranslation}
    <p class="provisional-contribution-link"><a href={`/${locale}/community?chapter=${chapter}&verse=${verse}`}>{communityText(locale, 'suggestCorrection')}</a></p>
  {/if}

  <section class="editorial-section" aria-label={translate(locale, 'ui.wordMeaning')}>
    {#if publishedWordMeanings?.items.length}
      <h2 id="word-meanings-heading">{translate(locale, 'ui.wordMeaning')}</h2>
      <ol class="word-list">
        {#each publishedWordMeanings.items as item (item.wordOrder)}
          <li>
            <div class="word-pair">
              <span class="sanskrit-term" lang="sa">{item.sanskritWord}</span>
              {#if item.transliteration}<span class="word-transliteration" lang="sa-Latn">{item.transliteration}</span>{/if}
              <span class="localized-meaning" lang={locale}>{item.localizedMeaning}</span>
            </div>
            {#if item.grammaticalNotes || item.contextualNotes}
              <p class="word-notes" lang={locale}>{[item.grammaticalNotes, item.contextualNotes].filter(Boolean).join(' · ')}</p>
            {/if}
          </li>
        {/each}
      </ol>
      <ContentProvenance
        {locale}
        source={publishedWordMeanings.source?.name}
        license={publishedWordMeanings.source?.license}
        attribution={wordAttribution}
      />
      {#if publishedWordMeanings.isAiAssisted}
        <p class="ai-note">{translate(locale, 'ui.aiAssisted')}</p>
      {/if}
    {:else}
      <DraftWordMeanings {locale} draft={draftWordMeanings} />
    {/if}
  </section>

  <section class="editorial-section explanation-section" aria-label={translate(locale, 'ui.explanation')}>
    {#if publishedExplanation || !draftSimpleExplanation}
      <h2 class="explanation-heading">{translate(locale, 'ui.explanation')}</h2>
    {/if}
    {#if publishedExplanation}
      <p class="explanation" lang={locale}>{publishedExplanation.text}</p>
      <p class="interpretation-meta" lang={locale}>
        {translate(locale, 'ui.author')}: {publishedExplanation.author}
      </p>
      <ContentProvenance
        {locale}
        source={publishedExplanation.source?.name}
        license={publishedExplanation.source?.license}
        attribution={explanationAttribution}
      />
      {#if publishedExplanation.isAiAssisted}
        <p class="ai-note">{translate(locale, 'ui.aiAssisted')}</p>
      {/if}
    {:else if draftSimpleExplanation}
      <DraftSimpleExplanation
        {locale}
        record={draftSimpleExplanation.record}
        source={draftSimpleExplanation.source}
      />
    {:else}
      <EmptyState compact title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} />
    {/if}
  </section>

  <section class="editorial-section"><h2>{translate(locale, 'ui.reflection')}</h2><p>{translate(locale, 'ui.contentPending')}</p></section>
  <p class="reference-note">{translate(locale, 'wisdom.referenceNote')} · {chapter}:{verse}</p>
</div>

<style>
  .reader-stack { display:grid; gap:1.5rem; }
  .editorial-section { display:grid; gap:.8rem; }
  .editorial-section h2 { margin:0; font:650 1.32rem/1.25 var(--font-display),sans-serif; letter-spacing:-.035em; }
  .explanation-heading { white-space:normal; overflow-wrap:anywhere; letter-spacing:-.035em; }
  .editorial-section p { margin:0; color:var(--ink-muted); line-height:1.8; }
  .word-list { display:grid; gap:.75rem; margin:0; padding-left:1.45rem; }
  .word-list li { padding:.55rem .4rem; border-bottom:1px solid var(--border); }
  .word-pair { display:grid; grid-template-columns:minmax(7rem,1fr) minmax(7rem,1fr); align-items:baseline; gap:.25rem 1rem; }
  .sanskrit-term { color:var(--ink); font-family:var(--font-sanskrit),serif; font-size:1.08rem; }
  .word-transliteration { color:var(--ink-soft); font-size:.83rem; }
  .localized-meaning { color:var(--ink); line-height:1.65; }
  .word-notes { grid-column:1 / -1; padding-top:.3rem; font-size:.82rem; }
  .explanation { color:var(--ink); font:400 1.13rem/1.85 var(--font-body),serif; white-space:pre-wrap; }
  .interpretation-meta { color:var(--ink-soft); font-size:.82rem; }
  .ai-note { color:var(--ink-soft); font-size:.8rem; }
  .provisional-contribution-link { margin: -.8rem 0 0; font-size: .86rem; }
  .provisional-contribution-link a { color: var(--color-bronze); font-weight: 650; text-underline-offset: .18em; }
  .reference-note { margin:0; border-left:2px solid var(--color-gold); padding-left:.85rem; color:var(--ink-soft); font-size:.85rem; line-height:1.7; }
  @media (max-width:540px) { .word-pair { grid-template-columns:1fr; gap:.15rem; } .word-notes { grid-column:auto; } }
</style>
