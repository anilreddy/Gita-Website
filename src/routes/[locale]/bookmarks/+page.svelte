<script lang="ts">
  import type { PageData } from './$types';
  import { onMount } from 'svelte';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { bookmarkEntries, bookmarkStorageAvailable, initializeBookmarks, removeBookmark } from '$lib/stores/bookmarks';
  import { getChapter } from '$lib/data/chapters';
  import { Bookmark, Trash2 } from '@lucide/svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import BookmarkCollections from '$lib/components/journey/BookmarkCollections.svelte';
  import BookmarkCollectionAssignment from '$lib/components/journey/BookmarkCollectionAssignment.svelte';
  import BookmarkLabelEditor from '$lib/components/journey/BookmarkLabelEditor.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
  onMount(() => { void initializeBookmarks(); });
</script>
<Seo title={translate(locale, 'nav.bookmarks')} description={translate(locale, 'bookmarks.emptyBody')} {locale} path={`/${locale}/bookmarks`} />
<main id="main-content" class="page-surface bookmarks-page">
  <section class="bookmarks-hero"><div class="page-width"><p class="eyebrow"><Bookmark size={15} aria-hidden="true" /> {translate(locale, 'nav.bookmarks')}</p><h1>{translate(locale, 'bookmarks.emptyTitle')}</h1><p>{translate(locale, 'bookmarks.emptyBody')}</p><a class="my-gita-link" href={`/${locale}/my-gita`}>{translate(locale, 'journey.open')} ↗</a></div></section>
  <section class="reading-width bookmarks-content">
    <BookmarkCollections {locale} />
    {#if !$bookmarkStorageAvailable}<EmptyState title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.offlineNote')} />
    {:else if $bookmarkEntries.length === 0}<EmptyState title={translate(locale, 'bookmarks.emptyTitle')} description={translate(locale, 'bookmarks.emptyBody')} />
    {:else}<div class="saved-list" aria-live="polite">{#each $bookmarkEntries as entry (entry.id)}<article class="saved-item"><a href={`/${locale}/gita/chapter-${entry.chapter}/verse-${entry.verse}`}><span class="saved-ref">{entry.chapter}:{entry.verse}</span><span class="saved-copy"><strong>{translate(locale, 'ui.chapter')} {entry.chapter} · {getChapter(entry.chapter)?.sanskritTitle}</strong><small>{entry.labels.length ? entry.labels.join(' · ') : translate(locale, 'ui.contentPending')}</small></span></a><button type="button" aria-label={`${translate(locale, 'ui.removeBookmark')} ${entry.chapter}:${entry.verse}`} onclick={() => removeBookmark(entry.id)}><Trash2 size={17} /></button><BookmarkCollectionAssignment {locale} {entry} /><BookmarkLabelEditor {locale} {entry} /></article>{/each}</div>{/if}
  </section>
</main>
<style>
  .bookmarks-page { min-height:65vh; padding-bottom:5rem; }
  .bookmarks-hero { padding:clamp(4rem,8vw,6rem) 0 3rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .eyebrow { display:flex; align-items:center; gap:.45rem; color:var(--color-gold); }
  h1 { max-width:50rem; margin:.7rem 0 .8rem; font:500 clamp(2.35rem,5vw,3.75rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; }
  .bookmarks-hero p:last-of-type { max-width:44rem; color:rgba(245,239,228,.76); line-height:1.75; }
  .my-gita-link { display:inline-flex; margin-top:.7rem; color:var(--color-gold); font-size:.86rem; font-weight:650; text-decoration:none; }
  .bookmarks-content { display:grid; gap:1rem; padding-top:2.5rem; }
  .saved-list { display:grid; gap:.6rem; }
  .saved-item { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem .7rem; border:1px solid var(--border); border-radius:var(--radius-md); padding:.65rem; background:var(--surface-raised); }
  .saved-item>a { display:flex; flex:1 1 calc(100% - 3.5rem); min-width:0; align-items:center; gap:.9rem; color:inherit; text-decoration:none; }
  .saved-item :global(.collection-assignment),.saved-item :global(.label-editor) { flex:1 1 100%; width:100%; }
  .saved-ref { display:grid; width:3rem; height:3rem; flex:0 0 auto; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--surface-highlight); font-family:var(--font-display),Georgia,serif; }
  .saved-copy { display:grid; gap:.15rem; min-width:0; }
  .saved-copy strong { overflow:hidden; font-size:.9rem; text-overflow:ellipsis; white-space:nowrap; }
  .saved-copy small { color:var(--ink-muted); font-size:.78rem; }
  .saved-item button { display:grid; width:2.7rem; height:2.7rem; flex:0 0 auto; place-items:center; border:1px solid transparent; border-radius:50%; color:var(--ink-muted); background:transparent; cursor:pointer; }
  .saved-item button:hover { border-color:var(--border); color:var(--color-error); background:rgba(163,68,68,.08); }
  @media (max-width:500px) { .saved-copy small { display:none; } .saved-item { gap:.3rem; } }
</style>
