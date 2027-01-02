<script lang="ts">
  import { getChapter } from '$lib/data/chapters';
  import { translate } from '$lib/i18n/messages';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { allBookmarkEntries, bookmarkStorageAvailable, initializeBookmarks, removeBookmark, type PersonalBookmark } from '$lib/stores/bookmarks';
  import { Bookmark, Trash2 } from '@lucide/svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import BookmarkCollectionAssignment from '$lib/components/journey/BookmarkCollectionAssignment.svelte';
  import BookmarkLabelEditor from '$lib/components/journey/BookmarkLabelEditor.svelte';
  import { onMount } from 'svelte';

  export let locale: Locale;
  onMount(() => { void initializeBookmarks(); });

  function href(item: PersonalBookmark): string {
    switch (item.entityType) {
      case 'verse':
        return localizePath(locale, `/gita/chapter-${item.chapter}/verse-${item.verse}`);
      case 'topic':
        return localizePath(locale, `/wisdom/${encodeURIComponent(item.entityId)}`);
      case 'daily_wisdom':
        return localizePath(locale, `/daily-wisdom/archive?date=${encodeURIComponent(item.entityId)}`);
      case 'learning_path':
        return localizePath(locale, `/my-gita/learning-paths#${encodeURIComponent(item.entityId)}`);
    }
  }

  function label(item: PersonalBookmark): string {
    switch (item.entityType) {
      case 'verse': return `${translate(locale, 'ui.chapter')} ${item.chapter} · ${translate(locale, 'ui.verse')} ${item.verse}`;
      case 'topic': return `${translate(locale, 'nav.wisdom')} · ${item.entityId.replaceAll('-', ' ')}`;
      case 'daily_wisdom': return `${translate(locale, 'nav.daily')} · ${item.entityId}`;
      case 'learning_path': return `${translate(locale, 'journey.learningPaths')} · ${item.entityId.replaceAll('-', ' ')}`;
    }
  }

  function typeLabel(item: PersonalBookmark): string {
    switch (item.entityType) {
      case 'verse': return getChapter(item.chapter ?? 0)?.sanskritTitle ?? translate(locale, 'ui.verse');
      case 'topic': return translate(locale, 'nav.wisdom');
      case 'daily_wisdom': return translate(locale, 'daily.archive');
      case 'learning_path': return translate(locale, 'journey.learningPaths');
    }
  }
</script>

{#if !$bookmarkStorageAvailable}
  <EmptyState title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.offlineNote')} />
{:else if !$allBookmarkEntries.length}
  <EmptyState title={translate(locale, 'bookmarks.emptyTitle')} description={translate(locale, 'bookmarks.emptyBody')} />
{:else}
  <div class="saved-list" aria-live="polite">
    {#each $allBookmarkEntries as entry (entry.id)}
      <article class="saved-item">
        <a class="saved-link" href={href(entry)}>
          <span class="saved-icon"><Bookmark size={17} aria-hidden="true" /></span>
          <span class="saved-copy">
            <strong>{label(entry)}</strong>
            <small>{typeLabel(entry)} · {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(entry.savedAt))}</small>
            {#if entry.labels.length}<small>{translate(locale, 'journey.labels')}: {entry.labels.join(' · ')}</small>{/if}
            {#if entry.note}<span class="private-note">{entry.note}</span>{/if}
          </span>
        </a>
        <button class="remove-button motion-interactive motion-press" type="button" aria-label={`${translate(locale, 'journey.removeSavedItem')}: ${label(entry)}`} onclick={() => removeBookmark(entry.id)}><Trash2 size={17} aria-hidden="true" /></button>
        <BookmarkCollectionAssignment {locale} {entry} />
        <BookmarkLabelEditor {locale} {entry} />
      </article>
    {/each}
  </div>
{/if}

<style>
  .saved-list { display:grid; gap:.65rem; }
  .saved-item { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem .7rem; min-width:0; border:1px solid var(--border); border-radius:var(--radius-md); padding:.7rem; background:var(--surface-raised); }
  .saved-link { display:flex; flex:1 1 calc(100% - 3.5rem); min-width:0; align-items:center; gap:.8rem; color:inherit; text-decoration:none; }
  .saved-icon { display:grid; width:2.8rem; height:2.8rem; flex:none; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--surface-highlight); }
  .saved-copy { display:grid; min-width:0; gap:.18rem; }
  .saved-copy strong { overflow-wrap:anywhere; font-size:.87rem; }
  .saved-copy small { color:var(--ink-muted); font-size:.73rem; }
  .private-note { display:-webkit-box; overflow:hidden; color:var(--ink-soft); font-size:.78rem; line-height:1.55; line-clamp:2; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
  .remove-button { display:grid; width:2.7rem; height:2.7rem; flex:none; place-items:center; border:1px solid transparent; border-radius:50%; color:var(--ink-muted); background:transparent; cursor:pointer; }
  .remove-button:hover { border-color:var(--border); color:var(--color-error); background:var(--surface-highlight); }
  .remove-button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  .saved-item :global(.collection-assignment),.saved-item :global(.label-editor) { flex:1 1 100%; width:100%; }
</style>
