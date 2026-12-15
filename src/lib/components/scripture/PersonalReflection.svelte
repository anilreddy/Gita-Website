<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { initializeBookmarks, privateVerseNotes, savePrivateNote } from '$lib/stores/bookmarks';
  import { Check, LockKeyhole } from '@lucide/svelte';

  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  let draft = '';
  let saved = false;
  let saving = false;

  onMount(async () => {
    await initializeBookmarks();
    draft = get(privateVerseNotes).find((note) => note.id === `${chapter}:${verse}`)?.body ?? '';
  });

  async function saveNote() {
    saving = true;
    const result = await savePrivateNote(chapter, verse, draft);
    saved = !draft.trim() || Boolean(result);
    saving = false;
  }
</script>

<section class="reflection-card" aria-labelledby="reflection-title">
  <div class="reflection-heading">
    <div><p class="eyebrow"><LockKeyhole size={14} aria-hidden="true" /> {translate(locale, 'ui.reflection')}</p><h2 id="reflection-title">{translate(locale, 'ui.reflection')}</h2></div>
    {#if saved}<span class="saved-status"><Check size={14} aria-hidden="true" /> {translate(locale, 'ui.saved')}</span>{/if}
  </div>
  <label class="sr-only" for="personal-reflection">{translate(locale, 'ui.reflection')}</label>
  <textarea id="personal-reflection" bind:value={draft} maxlength="10000" rows="5"></textarea>
  <div class="reflection-footer">
    <p>{translate(locale, 'journey.noteSaved')}</p>
    <button type="button" disabled={saving} onclick={saveNote}>{saving ? '…' : translate(locale, 'journey.saveNote')}</button>
  </div>
</section>

<style>
  .reflection-card { display:grid; gap:.8rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.15rem; background:var(--surface-raised); }
  .reflection-heading,.reflection-footer { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
  .eyebrow { display:flex; align-items:center; gap:.4rem; margin:0 0 .35rem; color:var(--color-bronze); font-size:.78rem; }
  h2 { margin:0; font:650 1.25rem/1.25 var(--font-display),sans-serif; letter-spacing:-.03em; }
  .saved-status { display:inline-flex; align-items:center; gap:.3rem; color:var(--color-success); font-size:.78rem; }
  textarea { width:100%; min-height:8rem; resize:vertical; border:1px solid var(--border); border-radius:.65rem; padding:.8rem; color:var(--ink); background:var(--surface); font:inherit; line-height:1.65; }
  textarea:focus-visible,button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  .reflection-footer p { margin:0; color:var(--ink-muted); font-size:.75rem; }
  button { min-height:2.5rem; border:1px solid var(--color-bronze); border-radius:999px; padding:.55rem 1rem; color:var(--color-bronze); background:var(--surface); font-weight:650; cursor:pointer; }
  button:disabled { opacity:.6; cursor:wait; }
  .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
</style>
