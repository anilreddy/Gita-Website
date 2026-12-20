<script lang="ts">
  import type { DraftWordMeaning, DraftWordMeaningSource } from '$lib/server/draft-word-meanings';
  import type { Locale } from '$lib/types/locale';

  // Presentational only: the verse's draft word meanings arrive from the
  // server-side provisional gate in $lib/server/draft-word-meanings.ts via
  // the verse page load. This component never fetches a bundle in the
  // browser, so no other verse's draft content (or the whole 700-verse
  // file) is ever exposed to the client.
  export let locale: Locale;
  export let draft: { record: DraftWordMeaning; source: DraftWordMeaningSource } | null = null;

  $: record = draft?.record ?? null;
  $: source = draft?.source ?? null;

  $: labels = locale === 'hi'
    ? { heading: 'शब्द-दर-शब्द अर्थ', draft: 'AI-सहायता प्राप्त मसौदा · समीक्षा लंबित', meaning: 'अर्थ', notes: 'व्याकरण और संदर्भ', missing: 'इस श्लोक के लिए शब्दार्थ अभी उपलब्ध नहीं हैं।', source: 'स्रोत', license: 'लाइसेंस', review: 'समीक्षा स्थिति' }
    : locale === 'te'
      ? { heading: 'పదం-పదం అర్థం', draft: 'AI సహాయంతో రూపొందించిన ముసాయిదా · సమీక్ష పెండింగ్‌లో ఉంది', meaning: 'అర్థం', notes: 'వ్యాకరణం మరియు సందర్భం', missing: 'ఈ శ్లోకానికి పదార్థం ఇంకా అందుబాటులో లేదు.', source: 'మూలం', license: 'లైసెన్స్', review: 'సమీక్ష స్థితి' }
      : { heading: 'Word-by-word meaning', draft: 'AI-assisted draft · Pending review', meaning: 'Meaning', notes: 'Grammar and context', missing: 'Word-by-word meanings are not yet available for this verse.', source: 'Source', license: 'Licence', review: 'Review status' };
</script>

<section class="draft-word-section" aria-labelledby="draft-word-heading">
  <div class="draft-heading">
    <h2 id="draft-word-heading">{labels.heading}</h2>
    {#if record}
      <span class="review-badge">{labels.draft}</span>
    {/if}
  </div>
  {#if record}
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
    {#if source}
      <dl class="provenance">
        <div><dt>{labels.source}</dt><dd><a href={source.sourceUrl} target="_blank" rel="noreferrer">{source.editionTitle}</a></dd></div>
        <div><dt>{labels.license}</dt><dd>{source.sourceLicense}</dd></div>
        <div><dt>{labels.review}</dt><dd>{record.reviewStatus}</dd></div>
      </dl>
      <p class="attribution">{source.sourceAttribution}</p>
    {/if}
    <p class="draft-notice" role="note">{labels.draft}. These generated explanations may contain errors and have not been linguistically or rights reviewed. Please treat them as learning aids, not authoritative translations.</p>
  {:else}
    <p class="status">{labels.missing}</p>
  {/if}
</section>

<style>
  .draft-word-section { display:grid; gap:.8rem; }
  .draft-heading { display:grid; grid-template-columns:minmax(0,1fr) minmax(13rem,auto); align-items:start; gap:.75rem 1rem; }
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
    .draft-heading { grid-template-columns:minmax(0,1fr); gap:.55rem; }
    .review-badge { max-width:100%; justify-self:start; text-align:left; }
    .word-pair { grid-template-columns:1fr; gap:.15rem; }
    .word-notes { grid-column:auto; }
  }
</style>
