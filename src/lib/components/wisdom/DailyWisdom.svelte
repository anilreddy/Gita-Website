<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarDays, ArrowUpRight } from '@lucide/svelte';
  import type { DailyWisdomSelection } from '$lib/content/models';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { recordPersonalEntityViewed } from '$lib/stores/reading-progress';
  import SavedContentAction from '$lib/components/journey/SavedContentAction.svelte';

  export let locale: Locale;
  export let selection: DailyWisdomSelection | null = null;
  export let selectedDate: string | null = null;

  $: displayDate = selection?.date ?? selectedDate ?? '1970-01-01';
  $: parsedDate = new Date(`${displayDate}T00:00:00.000Z`);
  $: formattedDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(parsedDate);
  $: selectionIsPublished = Boolean(selection && selection.language === locale && selection.date === displayDate);

  onMount(() => {
    if (selectionIsPublished && selection) void recordPersonalEntityViewed('daily_wisdom', selection.date);
  });
</script>

<section class="daily-card" aria-labelledby="daily-title">
  <div class="daily-date"><CalendarDays size={17} aria-hidden="true" /><span>GITA · {formattedDate}</span></div>
  {#if selection && selectionIsPublished}
    <h2 id="daily-title">{translate(locale, 'nav.daily')}</h2>
    <p class="sanskrit" lang="sa">{selection.sanskrit}</p>
    <blockquote class="translation" lang={selection.language}>{selection.translation}</blockquote>
    <p class="source"><span>{translate(locale, 'ui.source')}:</span> {selection.source}</p>
    <div class="reflection">
      <section><h3>{translate(locale, 'ui.explanation')}</h3><p>{selection.explanation}</p></section>
      <section><h3>{translate(locale, 'ui.reflection')}</h3><p>{selection.reflection}</p></section>
    </div>
    <SavedContentAction {locale} entityType="daily_wisdom" entityId={selection.date} itemLabel={`${translate(locale, 'nav.daily')} · ${formattedDate}`} />
    <a class="reference-link" href={localizePath(locale, `/gita/chapter-${selection.reference.chapter}/verse-${selection.reference.verse}`)}>
      {translate(locale, 'ui.chapter')} {selection.reference.chapter} · {translate(locale, 'ui.verse')} {selection.reference.verse}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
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
  h2 { position:relative; z-index:1; max-width:40rem; margin:1.3rem 0 .75rem; font:600 clamp(1.7rem,3.5vw,2.6rem)/1.16 var(--font-display),sans-serif; letter-spacing:0; }
  .daily-card>p:not(.source) { position:relative; z-index:1; max-width:42rem; margin:0; color:rgba(245,239,228,.82); line-height:1.75; }
  .sanskrit { position:relative; z-index:1; margin:.8rem 0; font:400 clamp(1.4rem,3vw,2rem)/1.8 var(--font-sanskrit),serif; text-align:center; }
  .translation { position:relative; z-index:1; margin:1.1rem 0 .5rem; color:#fffaf0; font:500 clamp(1.1rem,2.2vw,1.4rem)/1.7 var(--font-display),sans-serif; }
  .translation:lang(en) { font-family:var(--font-editorial),Georgia,serif; }
  .source { position:relative; z-index:1; margin:.6rem 0 1.6rem; color:#e1d9ca; font-size:.8rem; }
  .source span { color:#f1d998; font-weight:700; }
  .reflection { position:relative; z-index:1; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1.2rem; margin-top:1.2rem; border-top:1px solid rgba(245,239,228,.16); padding-top:1rem; }
  .reflection h3 { margin:0 0 .35rem; color:#f1d998; font-size:.78rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase; }
  .reflection p { margin:0; color:rgba(245,239,228,.82); font-size:.88rem; line-height:1.7; }
  .review-badge { position:relative; z-index:1; display:inline-block; border:1px solid rgba(215,180,106,.55); border-radius:999px; padding:.42rem .72rem; color:#f1d998; font-size:.75rem; font-weight:700; }
  .reference-link { position:relative; z-index:1; display:inline-flex; align-items:center; gap:.35rem; margin-top:1.3rem; color:#f1d998; font-size:.82rem; font-weight:700; text-decoration:none; }
  .reference-link:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  @media (max-width:640px) { .reflection { grid-template-columns:1fr; } }
</style>
