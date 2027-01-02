<script lang="ts">
  import { onMount } from 'svelte';
  import { Bookmark, BookMarked } from '@lucide/svelte';
  import type { PersonalEntityType } from '$lib/services/personal/personalRepository';
  import { translate } from '$lib/i18n/messages';
  import type { Locale } from '$lib/types/locale';
  import { allBookmarkEntries, bookmarkStorageAvailable, initializeBookmarks, toggleEntityBookmark } from '$lib/stores/bookmarks';

  export let locale: Locale;
  export let entityType: PersonalEntityType;
  export let entityId: string;
  export let itemLabel: string;
  let busy = false;
  let status = '';

  onMount(() => { void initializeBookmarks(); });
  $: saved = $allBookmarkEntries.some((item) => item.entityType === entityType && item.entityId === entityId);

  async function toggle() {
    if (busy || !$bookmarkStorageAvailable) return;
    busy = true;
    status = '';
    await toggleEntityBookmark(entityType, entityId);
    if (!$bookmarkStorageAvailable) status = translate(locale, 'ui.contentUnavailable');
    busy = false;
  }
</script>

<div class="saved-action">
  <button class="motion-interactive motion-press" class:saved type="button" aria-pressed={saved} aria-busy={busy} aria-label={`${translate(locale, saved ? 'journey.removeSavedItem' : 'journey.saveItem')}: ${itemLabel}`} disabled={busy || !$bookmarkStorageAvailable} onclick={toggle}>
    {#if saved}<BookMarked size={17} aria-hidden="true" />{translate(locale, 'ui.saved')}{:else}<Bookmark size={17} aria-hidden="true" />{translate(locale, 'journey.saveItem')}{/if}
  </button>
  <span role="status" aria-live="polite">{status}</span>
</div>

<style>
  .saved-action { display:flex; flex-wrap:wrap; align-items:center; gap:.45rem .65rem; margin-block:.75rem; }
  button { display:inline-flex; min-height:2.55rem; align-items:center; gap:.45rem; border:1px solid var(--border); border-radius:999px; padding:.55rem .85rem; color:var(--ink); background:var(--surface-raised); font-size:.8rem; font-weight:650; cursor:pointer; }
  button:hover,button.saved { border-color:var(--color-bronze); color:var(--color-bronze); background:var(--surface-highlight); }
  button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  button:disabled { opacity:.55; cursor:wait; }
  span { color:var(--color-error); font-size:.75rem; }
</style>
