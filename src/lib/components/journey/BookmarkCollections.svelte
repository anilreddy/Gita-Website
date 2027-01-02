<script lang="ts">
  import { translate } from '$lib/i18n/messages';
  import type { Locale } from '$lib/types/locale';
  import { bookmarkCollections, deleteCollection, saveCollection } from '$lib/stores/bookmarks';
  import { FolderPlus, Trash2 } from '@lucide/svelte';

  export let locale: Locale;
  let name = '';
  let creating = false;

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    creating = true;
    const result = await saveCollection(name);
    if (result) name = '';
    creating = false;
  }
</script>

<section class="collection-manager" aria-labelledby="collections-heading">
  <div class="manager-heading"><div><p class="eyebrow">{translate(locale, 'journey.collections')}</p><h2 id="collections-heading">{translate(locale, 'journey.collections')}</h2></div></div>
  <form onsubmit={create}>
    <label class="sr-only" for="collection-name">{translate(locale, 'journey.createCollection')}</label>
    <input id="collection-name" bind:value={name} maxlength="60" placeholder={translate(locale, 'journey.createCollection')} />
    <button type="submit" disabled={creating || !name.trim()}><FolderPlus size={16} aria-hidden="true" />{translate(locale, 'journey.createCollection')}</button>
  </form>
  {#if $bookmarkCollections.length}
    <ul>
      {#each $bookmarkCollections as collection (collection.id)}
        <li><span>{collection.name}</span><button class="motion-interactive motion-press" type="button" aria-label={translate(locale, 'journey.deleteCollection') + ': ' + collection.name} onclick={() => deleteCollection(collection.id)}><Trash2 size={15} aria-hidden="true" /></button></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .collection-manager { display:grid; gap:.8rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1rem; background:var(--surface-raised); }
  .eyebrow { margin:0 0 .25rem; color:var(--color-bronze); font-size:.75rem; }
  h2 { margin:0; font:600 1.1rem/1.3 var(--font-display),sans-serif; letter-spacing:0; }
  form { display:flex; flex-wrap:wrap; gap:.5rem; }
  input { min-width:12rem; flex:1; min-height:2.6rem; border:1px solid var(--border); border-radius:.6rem; padding:.55rem .7rem; color:var(--ink); background:var(--surface); font:inherit; font-size:.82rem; }
  button { display:inline-flex; min-height:2.6rem; align-items:center; gap:.4rem; border:1px solid var(--border); border-radius:999px; padding:.5rem .75rem; color:var(--color-bronze); background:var(--surface); font-size:.78rem; font-weight:650; cursor:pointer; }
  button:disabled { opacity:.5; cursor:not-allowed; }
  button:focus-visible,input:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  ul { display:flex; flex-wrap:wrap; gap:.45rem; margin:0; padding:0; list-style:none; }
  li { display:flex; align-items:center; gap:.4rem; border:1px solid var(--border); border-radius:999px; padding:.25rem .3rem .25rem .7rem; color:var(--ink); font-size:.78rem; }
  li button { width:1.8rem; min-height:1.8rem; justify-content:center; border:0; padding:0; color:var(--ink-muted); }
  .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
</style>
