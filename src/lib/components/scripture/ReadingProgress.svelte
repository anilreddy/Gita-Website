<script lang="ts">
  import { onMount } from 'svelte';
  import { readChapters, markChapterComplete, reopenChapter, initializeReadingProgress } from '$lib/stores/reading-progress';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';

  export let locale: Locale;
  export let currentChapter: number | undefined = undefined;
  const total = 18;
  let initialized = false;
  let saving = false;
  let status = '';
  $: count = $readChapters.length;
  $: percent = Math.round((count / total) * 100);
  $: currentComplete = currentChapter !== undefined && $readChapters.includes(currentChapter);

  onMount(async () => {
    await initializeReadingProgress();
    initialized = true;
  });

  async function toggleChapterCompletion() {
    if (!currentChapter || saving) return;
    saving = true;
    status = '';
    try {
      if (currentComplete) await reopenChapter(currentChapter);
      else await markChapterComplete(currentChapter);
    } catch {
      status = translate(locale, 'ui.contentUnavailable');
    } finally {
      saving = false;
    }
  }
</script>
<section class="progress-card" aria-label={translate(locale, 'journey.readingProgress')}>
  <div class="progress-heading"><span>{translate(locale, 'journey.readingProgress')}</span><strong>{count}/{total}</strong></div>
  <progress value={count} max={total} aria-label={`${translate(locale, 'journey.readingProgress')} · ${percent}%`}>{percent}%</progress>
  <p>{percent}% · {translate(locale, 'journey.completed')}</p>
  {#if currentChapter}
    <button class:completed={currentComplete} type="button" aria-pressed={currentComplete} aria-busy={!initialized || saving} disabled={!initialized || saving} onclick={toggleChapterCompletion}>
      {currentComplete ? translate(locale, 'journey.reopenChapter') : translate(locale, 'journey.markChapterComplete')}
    </button>
  {/if}
  <p class="status" aria-live="polite">{status}</p>
</section>
<style>
  .progress-card { display:grid; gap:.45rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.1rem 1.2rem; background:var(--surface-raised); }
  .progress-heading { display:flex; justify-content:space-between; gap:.8rem; color:var(--ink); font-size:.88rem; font-weight:650; }
  strong { color:var(--color-bronze); }
  progress { width:100%; height:.45rem; margin:.45rem 0 .2rem; overflow:hidden; border:0; border-radius:999px; background:var(--surface-track); accent-color:var(--color-bronze); }
  progress::-webkit-progress-bar { border-radius:999px; background:var(--surface-track); }
  progress::-webkit-progress-value { border-radius:999px; background:linear-gradient(90deg,#b89856,#d7b46a); }
  p { margin:0; color:var(--ink-muted); font-size:.78rem; }
  button { min-height:2.4rem; justify-self:start; border:1px solid var(--color-bronze); border-radius:999px; padding:.45rem .75rem; color:var(--color-bronze); background:var(--surface); font-size:.75rem; font-weight:650; cursor:pointer; }
  button.completed { border-color:var(--color-success); color:var(--color-success); }
  button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  button:disabled { opacity:.6; cursor:wait; }
  .status { min-height:1rem; color:var(--color-error); }
</style>
