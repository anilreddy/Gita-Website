<script lang="ts">
  import { translate } from '$lib/i18n/messages';
  import type { Locale } from '$lib/types/locale';

  type DraftWordItem = {
    wordOrder: number;
    sanskritWord: string;
    transliteration?: string;
    localizedMeaning: string;
    grammaticalNotes?: string;
    contextualNotes?: string;
  };

  type DraftWordRecord = {
    chapter: number;
    verse: number;
    language: Locale;
    items: DraftWordItem[];
    sourceReference: string;
    workflowStatus: 'draft';
    reviewStatus: 'pending';
    isAiAssisted: true;
  };

  type DraftBundle = {
    source: {
      editionTitle: string;
      sourceUrl: string;
      sourceLicense: string;
      sourceAttribution: string;
      rightsReviewStatus: string;
    };
    records: DraftWordRecord[];
  };

  export let locale: Locale;
  export let chapter: number;
  export let verse: number;

  let record: DraftWordRecord | null = null;
  let bundle: DraftBundle | null = null;
  let loading = true;
  let requestSequence = 0;

  $: if (locale && chapter && verse) {
    void loadDraft(locale, chapter, verse);
  }

  async function loadDraft(currentLocale: Locale, currentChapter: number, currentVerse: number) {
    if (typeof window === 'undefined') return;
    const sequence = ++requestSequence;
    loading = true;
    record = null;
    try {
      const response = await fetch(`/data/word-meanings/${currentLocale}.json`);
      if (!response.ok) throw new Error(`Word-meaning draft bundle unavailable: ${response.status}`);
      const data = (await response.json()) as DraftBundle;
      if (sequence !== requestSequence) return;
      bundle = data;
      record = data.records.find((item) =>
        item.chapter === currentChapter && item.verse === currentVerse && item.language === currentLocale
      ) ?? null;
    } catch {
      if (sequence === requestSequence) {
        bundle = null;
        record = null;
      }
    } finally {
      if (sequence === requestSequence) loading = false;
    }
  }

  $: labels = locale === 'hi'
    ? { heading: 'शब्द-दर-शब्द अर्थ', draft: 'AI-सहायता प्राप्त मसौदा · समीक्षा लंबित', meaning: 'अर्थ', notes: 'व्याकरण और संदर्भ', missing: 'इस श्लोक के लिए शब्दार्थ अभी उपलब्ध नहीं हैं।', source: 'स्रोत', license: 'लाइसेंस', review: 'समीक्षा स्थिति' }
    : locale === 'te'
      ? { heading: 'పదం-పదం అర్థం', draft: 'AI సహాయంతో రూపొందించిన ముసాయిదా · సమీక్ష పెండింగ్‌లో ఉంది', meaning: 'అర్థం', notes: 'వ్యాకరణం మరియు సందర్భం', missing: 'ఈ శ్లోకానికి పదార్థం ఇంకా అందుబాటులో లేదు.', source: 'మూలం', license: 'లైసెన్స్', review: 'సమీక్ష స్థితి' }
      : { heading: 'Word-by-word meaning', draft: 'AI-assisted draft · Pending review', meaning: 'Meaning', notes: 'Grammar and context', missing: 'Word-by-word meanings are not yet available for this verse.', source: 'Source', license: 'Licence', review: 'Review status' };
</script>

<section class="draft-word-section" aria-labelledby="draft-word-heading">
  <div class="section-heading">
    <h2 id="draft-word-heading">{labels.heading}</h2>
    {#if record}
      <span class="review-badge">{labels.draft}</span>
    {/if}
  </div>
  {#if loading}
    <p class="status" aria-live="polite">{translate(locale, 'ui.contentPending')}</p>
  {:else if record}
    <ol class="word-list">
      {#each record.items as item (item.wordOrder)}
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
    {#if bundle}
      <dl class="provenance">
        <div><dt>{labels.source}</dt><dd><a href={bundle.source.sourceUrl} target="_blank" rel="noreferrer">{bundle.source.editionTitle}</a></dd></div>
        <div><dt>{labels.license}</dt><dd>{bundle.source.sourceLicense}</dd></div>
        <div><dt>{labels.review}</dt><dd>{record.reviewStatus}</dd></div>
      </dl>
      <p class="attribution">{bundle.source.sourceAttribution}</p>
    {/if}
    <p class="draft-notice" role="note">{labels.draft}. These generated explanations may contain errors and have not been linguistically or rights reviewed. Please treat them as learning aids, not authoritative translations.</p>
  {:else}
    <p class="status">{labels.missing}</p>
  {/if}
</section>

<style>
  .draft-word-section { display:grid; gap:.8rem; }
  .section-heading { display:grid; grid-template-columns:minmax(0,1fr) minmax(13rem,auto); align-items:start; gap:.75rem 1rem; }
  h2 { margin:0; font:650 1.32rem/1.25 var(--font-display),sans-serif; letter-spacing:-.035em; }
  .review-badge { max-width:18rem; justify-self:end; border:1px solid var(--border); border-radius:999px; padding:.38rem .7rem; color:var(--ink-muted); background:var(--surface-highlight); font-size:.78rem; line-height:1.45; text-align:center; overflow-wrap:anywhere; }
  .word-list { display:grid; gap:.75rem; margin:0; padding-left:1.45rem; }
  .word-list li { padding:.55rem .4rem; border-bottom:1px solid var(--border); }
  .word-pair { display:grid; grid-template-columns:minmax(7rem,1fr) minmax(7rem,1fr); align-items:baseline; gap:.25rem 1rem; }
  .sanskrit-term { color:var(--ink); font-family:var(--font-sanskrit),serif; font-size:1.08rem; }
  .word-transliteration { color:var(--ink-soft); font-size:.83rem; }
  .localized-meaning { color:var(--ink); line-height:1.65; }
  .word-notes { grid-column:1 / -1; margin:.3rem 0 0; color:var(--ink-muted); font-size:.82rem; line-height:1.7; }
  .provenance { display:grid; gap:.35rem; margin:0; color:var(--ink-soft); font-size:.77rem; }
  .provenance div { display:flex; flex-wrap:wrap; gap:.3rem .5rem; }
  .provenance dt { font-weight:700; }
  .provenance dd { margin:0; }
  .provenance a { color:var(--color-bronze); }
  .attribution,.status { margin:0; color:var(--ink-muted); font-size:.8rem; line-height:1.65; }
  .draft-notice { margin:0; border-left:2px solid var(--color-gold); padding:.55rem .75rem; color:var(--ink-muted); background:var(--surface-highlight); font-size:.8rem; line-height:1.65; }
  @media (max-width:540px) {
    .section-heading { grid-template-columns:minmax(0,1fr); gap:.55rem; }
    .review-badge { max-width:100%; justify-self:start; text-align:left; }
    .word-pair { grid-template-columns:1fr; gap:.15rem; }
    .word-notes { grid-column:auto; }
  }
</style>
