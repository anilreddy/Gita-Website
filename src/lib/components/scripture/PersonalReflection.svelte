<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { initializeBookmarks, privateVerseNotes, savePrivateNote } from '$lib/stores/bookmarks';
  import { markVerseAsRead, markVerseAsUnread, readingProgress } from '$lib/stores/reading-progress';
  import { Check, Circle, LockKeyhole } from '@lucide/svelte';

  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  let draft = '';
  let saved = false;
  let saving = false;
  let initialized = false;
  let progressSaving = false;
  let progressStatus = '';
  $: verseRead = $readingProgress.completedVerses.includes(`${chapter}:${verse}`);

  onMount(async () => {
    await initializeBookmarks();
    draft = get(privateVerseNotes).find((note) => note.id === `${chapter}:${verse}`)?.body ?? '';
    initialized = true;
  });

  async function saveNote() {
    saving = true;
    const result = await savePrivateNote(chapter, verse, draft);
    saved = !draft.trim() || Boolean(result);
    saving = false;
  }

  async function toggleRead() {
    progressSaving = true;
    progressStatus = '';
    try {
      if (verseRead) await markVerseAsUnread(chapter, verse);
      else await markVerseAsRead(chapter, verse);
    } catch {
      progressStatus = translate(locale, 'ui.contentUnavailable');
    } finally {
      progressSaving = false;
    }
  }
</script>

<section class="reflection-card" aria-labelledby="reflection-title" aria-busy={!initialized || saving}>
  <div class="reflection-heading">
    <div><p class="eyebrow"><LockKeyhole size={14} aria-hidden="true" /> {translate(locale, 'ui.reflection')}</p><h2 id="reflection-title">{translate(locale, 'ui.reflection')}</h2></div>
    {#if saved}<span class="saved-status"><Check size={14} aria-hidden="true" /> {translate(locale, 'ui.saved')}</span>{/if}
  </div>
  <div class="read-control">
    <button class:read={verseRead} type="button" aria-pressed={verseRead} aria-busy={progressSaving} disabled={progressSaving} onclick={toggleRead}>
      {#if verseRead}<Check size={16} aria-hidden="true" />{translate(locale, 'journey.markVerseUnread')}{:else}<Circle size={16} aria-hidden="true" />{translate(locale, 'journey.markVerseRead')}{/if}
    </button>
    <span class="progress-status" role="status" aria-live="polite">{progressStatus}</span>
  </div>
  <label class="sr-only" for="personal-reflection">{translate(locale, 'ui.reflection')}</label>
  <textarea id="personal-reflection" bind:value={draft} maxlength="10000" rows="5" disabled={!initialized}></textarea>
  <div class="reflection-footer">
    <p>{translate(locale, 'journey.privateOnly')}</p>
    <button type="button" disabled={!initialized || saving} onclick={saveNote}>{saving ? '…' : translate(locale, 'journey.saveNote')}</button>
  </div>
</section>

<style>
  .reflection-card { display:grid; gap:.8rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.15rem; background:var(--surface-raised); }
  .reflection-heading,.reflection-footer,.read-control { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.6rem 1rem; }
  .eyebrow { display:flex; align-items:center; gap:.4rem; margin:0 0 .35rem; color:var(--color-bronze); font-size:.78rem; }
  h2 { margin:0; font:600 1.25rem/1.25 var(--font-display),sans-serif; letter-spacing:0; }
  .saved-status { display:inline-flex; align-items:center; gap:.3rem; color:var(--color-success); font-size:.78rem; }
  textarea { width:100%; min-height:8rem; resize:vertical; border:1px solid var(--border); border-radius:.65rem; padding:.8rem; color:var(--ink); background:var(--surface); font:inherit; line-height:1.65; }
  textarea:focus-visible,button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  .reflection-footer p { margin:0; color:var(--ink-muted); font-size:.75rem; line-height:1.55; }
  button { display:inline-flex; min-height:2.5rem; align-items:center; justify-content:center; gap:.4rem; border:1px solid var(--color-bronze); border-radius:999px; padding:.55rem 1rem; color:var(--color-bronze); background:var(--surface); font-weight:650; cursor:pointer; }
  button.read { border-color:var(--color-success); color:var(--color-success); }
  button:disabled { opacity:.6; cursor:wait; }
  .progress-status { color:var(--color-error); font-size:.75rem; }
  .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
</style>
