<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { updateBookmarkDetails, type PersonalBookmark } from '$lib/stores/bookmarks';

  export let locale: Locale;
  export let entry: PersonalBookmark;
  let labels = entry.labels.join(', ');

  async function saveLabels() {
    const next = [...new Set(labels.split(',').map((label) => label.trim()).filter(Boolean))].slice(0, 20);
    await updateBookmarkDetails(entry.id, { collectionIds: entry.collectionIds, labels: next, note: entry.note });
    labels = next.join(', ');
  }
</script>

<div class="label-editor">
  <label for={'labels-' + entry.id}>{translate(locale, 'journey.labels')}</label>
  <div><input id={'labels-' + entry.id} bind:value={labels} maxlength="300" /><button type="button" onclick={saveLabels}>{translate(locale, 'journey.saveLabels')}</button></div>
</div>

<style>
  .label-editor { display:grid; gap:.25rem; margin-top:.45rem; }
  label { color:var(--ink-muted); font-size:.72rem; }
  .label-editor>div { display:flex; gap:.4rem; }
  input { min-width:0; flex:1; min-height:2.25rem; border:1px solid var(--border); border-radius:.5rem; padding:.4rem .55rem; color:var(--ink); background:var(--surface); font:inherit; font-size:.75rem; }
  button { border:1px solid var(--border); border-radius:.5rem; padding:.35rem .55rem; color:var(--color-bronze); background:var(--surface); font-size:.72rem; font-weight:650; cursor:pointer; }
  input:focus-visible,button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
</style>
