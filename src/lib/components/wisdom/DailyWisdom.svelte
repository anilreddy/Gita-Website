<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarDays, ArrowUpRight } from '@lucide/svelte';
  import type { DailyWisdomSelection } from '$lib/content/models';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';

  interface DailyQuoteDraft {
    dayIndex: number;
    chapter: number;
    verse: number;
    language: Locale;
    quote: string;
    reflection: string;
    verseText: string;
    sourceSanskrit: string;
    sourceIast: string;
    sourceReference: string;
    workflowStatus: string;
    reviewStatus: string;
    isAiAssisted: boolean;
    quoteType: string;
  }

  interface DailyQuoteAsset {
    language: string;
    records: DailyQuoteDraft[];
    editorialNotice?: string;
    source?: {
      sourceAttribution?: string;
      sourceUrl?: string;
      sourceLicense?: string;
      licenseUrl?: string;
      rightsReviewStatus?: string;
    };
  }

  export let locale: Locale;
  export let selection: DailyWisdomSelection | null = null;
  export let selectedDate: string | null = null;

  let loadedLocale = '';
  let clientReady = false;
  let draftRecords: DailyQuoteDraft[] = [];
  let draftAsset: DailyQuoteAsset | null = null;
  let todayLocal = '';

  function localDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function dayIndexForDate(value: string): number {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) return 1;
    const year = parsed.getUTCFullYear();
    const start = Date.UTC(year, 0, 1);
    const dayOfYear = Math.floor((parsed.getTime() - start) / 86_400_000) + 1;
    const leapYear = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
    const normalized = leapYear && dayOfYear > 60 ? dayOfYear - 1 : dayOfYear;
    return ((normalized - 1) % 365) + 1;
  }

  async function loadDrafts(requestedLocale: Locale): Promise<void> {
    draftRecords = [];
    draftAsset = null;
    try {
      const response = await fetch(`/data/daily-quotes/${requestedLocale}.json`);
      if (!response.ok) return;
      const asset = (await response.json()) as DailyQuoteAsset;
      if (asset.language !== requestedLocale || !Array.isArray(asset.records)) return;
      draftRecords = asset.records.filter((item) =>
        item.language === requestedLocale &&
        item.workflowStatus === 'draft' &&
        item.reviewStatus === 'pending' &&
        item.isAiAssisted === true &&
        item.quoteType === 'editorial_reflection_not_a_direct_scripture_quote' &&
        Number.isInteger(item.dayIndex) &&
        item.dayIndex >= 1 &&
        item.dayIndex <= 365 &&
        typeof item.quote === 'string' &&
        item.quote.trim().length > 0 &&
        typeof item.reflection === 'string' &&
        typeof item.verseText === 'string' &&
        typeof item.sourceSanskrit === 'string'
      );
      draftAsset = asset;
    } catch {
      // Keep the published-content empty state if the optional draft asset fails.
      draftRecords = [];
      draftAsset = null;
    }
  }

  onMount(() => {
    clientReady = true;
    todayLocal = localDateString(new Date());
    loadedLocale = locale;
    void loadDrafts(locale);
  });

  $: if (clientReady && locale !== loadedLocale) {
    loadedLocale = locale;
    void loadDrafts(locale);
  }

  $: displayDate = selection?.date ?? selectedDate ?? todayLocal ?? '';
  $: effectiveDate = displayDate || new Date().toISOString().slice(0, 10);
  $: parsedDate = new Date(`${effectiveDate}T00:00:00.000Z`);
  $: date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  $: formattedDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date);
  $: draftDayIndex = dayIndexForDate(effectiveDate);
  $: draftSelection = draftRecords.find((item) => item.dayIndex === draftDayIndex) ?? null;
</script>

<section class="daily-card" aria-labelledby="daily-title">
  <div class="daily-date"><CalendarDays size={17} aria-hidden="true" /><span>GITA · {formattedDate}</span></div>
  {#if selection && selection.language === locale}
    <h2 id="daily-title">{translate(locale, 'nav.daily')}</h2>
    <p class="sanskrit" lang="sa">{selection.sanskrit}</p>
    <blockquote class="translation" lang={selection.language}>{selection.translation}</blockquote>
    <p class="source"><span>{translate(locale, 'ui.source')}:</span> {selection.source}</p>
    <div class="reflection">
      <section><h3>{translate(locale, 'ui.explanation')}</h3><p>{selection.explanation}</p></section>
      <section><h3>{translate(locale, 'ui.reflection')}</h3><p>{selection.reflection}</p></section>
    </div>
    <a class="reference-link" href={localizePath(locale, `/gita/chapter-${selection.reference.chapter}/verse-${selection.reference.verse}`)}>
      {translate(locale, 'ui.chapter')} {selection.reference.chapter} · {translate(locale, 'ui.verse')} {selection.reference.verse}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  {:else if draftSelection}
    <div class="draft-notice">
      <span class="review-badge">AI-assisted draft · Pending review</span>
      <p>Editorial reflection inspired by the Bhagavad Gita; this is not a verbatim scripture quotation or an approved translation.</p>
    </div>
    <h2 id="daily-title">{translate(locale, 'nav.daily')}</h2>
    <blockquote class="translation daily-quote" lang={locale}>{draftSelection.quote}</blockquote>
    <p class="sanskrit" lang="sa">{draftSelection.sourceSanskrit}</p>
    <p class="verse-translation" lang={locale}>{draftSelection.verseText}</p>
    <p class="source"><span>{translate(locale, 'ui.source')}:</span> Bhagavad Gita {draftSelection.chapter}.{draftSelection.verse}</p>
    <div class="reflection">
      <section><h3>{translate(locale, 'ui.reflection')}</h3><p>{draftSelection.reflection}</p></section>
      <section><h3>Editorial status</h3><p>AI-assisted content. Editorial, theological, language and source-rights review are pending.</p></section>
    </div>
    <a class="reference-link" href={localizePath(locale, `/gita/chapter-${draftSelection.chapter}/verse-${draftSelection.verse}`)}>
      {translate(locale, 'ui.chapter')} {draftSelection.chapter} · {translate(locale, 'ui.verse')} {draftSelection.verse}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
    {#if draftAsset?.source?.sourceAttribution}
      <p class="attribution">{draftAsset.source.sourceAttribution} · <a href={draftAsset.source.licenseUrl ?? draftAsset.source.sourceUrl} target="_blank" rel="noreferrer">Source and licence</a></p>
    {/if}
  {:else}
    <h2 id="daily-title">{translate(locale, 'daily.emptyTitle')}</h2>
    <p>{translate(locale, 'daily.emptyBody')}</p>
    <span class="review-badge">{translate(locale, 'ui.notAvailable')}</span>
  {/if}
</section>

<style>
  .daily-card { position:relative; overflow:hidden; border:1px solid rgba(215,180,106,.28); border-radius:var(--radius-lg); padding:clamp(1.5rem,4vw,2.5rem); color:#f5efe4; background:linear-gradient(130deg,#111e30,#1c3045); box-shadow:var(--shadow-hero); }
  .daily-card::after { position:absolute; top:-5rem; right:-4rem; width:17rem; height:17rem; border:1px solid rgba(215,180,106,.22); border-radius:50%; content:''; box-shadow:0 0 0 1.4rem rgba(215,180,106,.035),0 0 0 3rem rgba(215,180,106,.025); pointer-events:none; }
  .daily-date { position:relative; z-index:1; display:flex; align-items:center; gap:.5rem; color:var(--color-gold); font-size:.74rem; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }
  h2 { position:relative; z-index:1; max-width:40rem; margin:1.3rem 0 .75rem; font:650 clamp(1.7rem,3.5vw,2.6rem)/1.16 var(--font-display),sans-serif; letter-spacing:-.04em; }
  .daily-card>p:not(.source) { position:relative; z-index:1; max-width:42rem; margin:0; color:rgba(245,239,228,.82); line-height:1.75; }
  .sanskrit { position:relative; z-index:1; margin:.8rem 0; font:400 clamp(1.4rem,3vw,2rem)/1.8 var(--font-sanskrit),serif; text-align:center; }
  .translation { position:relative; z-index:1; margin:1.1rem 0 .5rem; color:#fffaf0; font:500 clamp(1.1rem,2.2vw,1.4rem)/1.7 var(--font-display),sans-serif; }
  .translation:lang(en) { font-family:var(--font-editorial),Georgia,serif; }
  .daily-quote { margin-top:1.4rem; font-size:clamp(1.25rem,2.5vw,1.65rem); }
  .verse-translation { position:relative; z-index:1; margin:.7rem 0 1rem; color:rgba(245,239,228,.78); font-size:.9rem; line-height:1.7; }
  .source { position:relative; z-index:1; margin:.6rem 0 1.6rem; color:#e1d9ca; font-size:.8rem; }
  .source span { color:#f1d998; font-weight:700; }
  .reflection { position:relative; z-index:1; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1.2rem; margin-top:1.2rem; border-top:1px solid rgba(245,239,228,.16); padding-top:1rem; }
  .reflection h3 { margin:0 0 .35rem; color:#f1d998; font-size:.78rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase; }
  .reflection p { margin:0; color:rgba(245,239,228,.82); font-size:.88rem; line-height:1.7; }
  .review-badge { position:relative; z-index:1; display:inline-block; border:1px solid rgba(215,180,106,.55); border-radius:999px; padding:.42rem .72rem; color:#f1d998; font-size:.75rem; font-weight:700; }
  .draft-notice { position:relative; z-index:1; display:grid; justify-items:start; gap:.55rem; margin-top:1rem; }
  .draft-notice p { max-width:48rem; margin:0; color:rgba(245,239,228,.72); font-size:.8rem; line-height:1.6; }
  .attribution { position:relative; z-index:1; margin:1rem 0 0; color:rgba(245,239,228,.62); font-size:.7rem; line-height:1.5; }
  .attribution a { color:#f1d998; }
  .reference-link { position:relative; z-index:1; display:inline-flex; align-items:center; gap:.35rem; margin-top:1.3rem; color:#f1d998; font-size:.82rem; font-weight:700; text-decoration:none; }
  @media (max-width:640px) { .reflection { grid-template-columns:1fr; } }
</style>
