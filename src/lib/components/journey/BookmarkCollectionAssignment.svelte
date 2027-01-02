<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { bookmarkCollections, updateBookmarkDetails, type PersonalBookmark } from '$lib/stores/bookmarks';

  export let locale: Locale;
  export let entry: PersonalBookmark;

  async function toggleCollection(id: string, checked: boolean) {
    const ids = checked
      ? [...new Set([...entry.collectionIds, id])]
      : entry.collectionIds.filter((value) => value !== id);
    await updateBookmarkDetails(entry.id, { collectionIds: ids, labels: entry.labels, note: entry.note });
  }
</script>

{#if $bookmarkCollections.length}
  <fieldset class="collection-assignment">
    <legend>{translate(locale, 'journey.assignCollection')}</legend>
    {#each $bookmarkCollections as collection (collection.id)}
      <label><input type="checkbox" checked={entry.collectionIds.includes(collection.id)} onchange={(event) => toggleCollection(collection.id, event.currentTarget.checked)} />{collection.name}</label>
    {/each}
  </fieldset>
{/if}

<style>
  .collection-assignment { display:flex; flex-wrap:wrap; gap:.45rem .75rem; margin:.5rem 0 0; border:0; padding:0; }
  legend { margin-bottom:.35rem; color:var(--ink-muted); font-size:.72rem; }
  label { display:inline-flex; align-items:center; gap:.3rem; color:var(--ink-soft); font-size:.74rem; }
  input { accent-color:var(--color-bronze); }
</style>
