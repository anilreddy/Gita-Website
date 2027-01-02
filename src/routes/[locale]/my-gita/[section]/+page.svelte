<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate, type MessageKey } from '$lib/i18n/messages';
  import { getChapter } from '$lib/data/chapters';
  import {
    allBookmarkEntries,
    bookmarkCollections,
    deletePersonalNote,
    initializeBookmarks,
    personalNotes,
  } from '$lib/stores/bookmarks';
  import { allRecentlyViewed, initializeReadingProgress, readingProgress, readingSessions } from '$lib/stores/reading-progress';
  import { initializeLearningPathProgress } from '$lib/stores/learning-paths';
  import type { PersonalBookmark, PersonalEntityType, RecentItem } from '$lib/services/personal/personalRepository';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import MyGitaNavigation from '$lib/components/journey/MyGitaNavigation.svelte';
  import BookmarkCollections from '$lib/components/journey/BookmarkCollections.svelte';
  import PersonalBookmarksList from '$lib/components/journey/PersonalBookmarksList.svelte';
  import ReadingProgress from '$lib/components/scripture/ReadingProgress.svelte';
  import LearningPaths from '$lib/components/learning/LearningPaths.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import { Trash2 } from '@lucide/svelte';

  export let data: PageData;
  let titleKey: MessageKey = 'nav.bookmarks';
  let descriptionKey: MessageKey = 'bookmarks.emptyBody';
  $: locale = data.locale as Locale;
  $: section = data.section;
  $: titleKey = section === 'bookmarks' ? 'nav.bookmarks'
    : section === 'collections' ? 'journey.collections'
      : section === 'notes' ? 'journey.notes'
        : section === 'reading-progress' ? 'journey.readingProgress'
          : 'journey.learningPaths';
  $: descriptionKey = section === 'bookmarks' ? 'bookmarks.emptyBody'
    : section === 'collections' ? 'journey.backupHint'
      : section === 'notes' ? 'journey.privateOnly'
        : 'home.journeyBody';

  onMount(() => {
    void initializeBookmarks();
    void initializeReadingProgress();
    void initializeLearningPathProgress();
  });

  function bookmarkHref(item: PersonalBookmark): string {
    return entityHref(item.entityType, item.entityId, item.chapter, item.verse);
  }

  function entityHref(entityType: PersonalEntityType, entityId: string, chapter?: number, verse?: number): string {
    switch (entityType) {
      case 'verse':
        return chapter && verse ? localizePath(locale, `/gita/chapter-${chapter}/verse-${verse}`) : localizePath(locale, '/gita');
      case 'topic':
        return localizePath(locale, `/wisdom/${encodeURIComponent(entityId)}`);
      case 'daily_wisdom':
        return localizePath(locale, `/daily-wisdom/archive?date=${encodeURIComponent(entityId)}`);
      case 'learning_path':
        return localizePath(locale, `/my-gita/learning-paths#${encodeURIComponent(entityId)}`);
    }
  }

  function bookmarkLabel(item: PersonalBookmark): string {
    if (item.entityType === 'verse') return `${translate(locale, 'ui.chapter')} ${item.chapter} · ${translate(locale, 'ui.verse')} ${item.verse}`;
    if (item.entityType === 'daily_wisdom') return `${translate(locale, 'nav.daily')} · ${item.entityId}`;
    if (item.entityType === 'topic') return `${translate(locale, 'nav.wisdom')} · ${item.entityId.replaceAll('-', ' ')}`;
    return `${translate(locale, 'journey.learningPaths')} · ${item.entityId.replaceAll('-', ' ')}`;
  }

  function noteHref(note: { entityType: PersonalEntityType; entityId: string; chapter?: number; verse?: number }): string {
    return entityHref(note.entityType, note.entityId, note.chapter, note.verse);
  }

  function noteLabel(note: { entityType: PersonalEntityType; entityId: string; chapter?: number; verse?: number }): string {
    if (note.entityType === 'verse') return `${translate(locale, 'ui.chapter')} ${note.chapter} · ${translate(locale, 'ui.verse')} ${note.verse}`;
    if (note.entityType === 'daily_wisdom') return `${translate(locale, 'nav.daily')} · ${note.entityId}`;
    return `${translate(locale, note.entityType === 'topic' ? 'nav.wisdom' : 'journey.learningPaths')} · ${note.entityId.replaceAll('-', ' ')}`;
  }

  function recentHref(item: RecentItem): string {
    if (item.entityType === 'chapter') return localizePath(locale, `/gita/chapter-${item.chapter ?? item.entityId}`);
    if (item.entityType === 'verse' && item.chapter && item.verse) return localizePath(locale, `/gita/chapter-${item.chapter}/verse-${item.verse}`);
    if (item.entityType === 'topic') return localizePath(locale, `/wisdom/${encodeURIComponent(item.entityId)}`);
    if (item.entityType === 'daily_wisdom') return localizePath(locale, `/daily-wisdom/archive?date=${encodeURIComponent(item.entityId)}`);
    return localizePath(locale, `/my-gita/learning-paths#${encodeURIComponent(item.entityId)}`);
  }

  function recentLabel(item: RecentItem): string {
    if (item.entityType === 'chapter') return `${translate(locale, 'ui.chapter')} ${item.chapter ?? item.entityId}`;
    if (item.entityType === 'verse') return `${translate(locale, 'ui.chapter')} ${item.chapter} · ${translate(locale, 'ui.verse')} ${item.verse}`;
    if (item.entityType === 'topic') return `${translate(locale, 'nav.wisdom')} · ${item.entityId.replaceAll('-', ' ')}`;
    if (item.entityType === 'daily_wisdom') return `${translate(locale, 'nav.daily')} · ${item.entityId}`;
    return `${translate(locale, 'journey.learningPaths')} · ${item.entityId.replaceAll('-', ' ')}`;
  }
</script>

<Seo title={translate(locale, titleKey)} description={translate(locale, descriptionKey)} {locale} path={`/${locale}/my-gita/${section}`} />
<main id="main-content" class="page-surface my-gita-section-page">
  <PageHero className="journey-section-hero" eyebrow={translate(locale, 'journey.myGita')} title={translate(locale, titleKey)} description={translate(locale, descriptionKey)} />
  <div class="page-width"><MyGitaNavigation {locale} active={section} /></div>
  <section class="page-width section-content" aria-label={translate(locale, titleKey)}>
    {#if section === 'bookmarks'}
      <PersonalBookmarksList {locale} />
    {:else if section === 'collections'}
      <BookmarkCollections {locale} />
      {#if $bookmarkCollections.length}
        <div class="collection-list">
          {#each $bookmarkCollections as collection (collection.id)}
            {@const entries = $allBookmarkEntries.filter((entry) => entry.collectionIds.includes(collection.id))}
            <section class="collection-card">
              <div class="collection-title"><h2>{collection.name}</h2><span>{entries.length} · {translate(locale, 'nav.bookmarks')}</span></div>
              {#if entries.length}
                <ul>{#each entries as entry (entry.id)}<li><a href={bookmarkHref(entry)}>{bookmarkLabel(entry)}</a></li>{/each}</ul>
              {:else}
                <p>{translate(locale, 'bookmarks.emptyBody')}</p>
              {/if}
            </section>
          {/each}
        </div>
      {:else}
        <EmptyState title={translate(locale, 'journey.collections')} description={translate(locale, 'bookmarks.emptyBody')} />
      {/if}
    {:else if section === 'notes'}
      {#if $personalNotes.length}
        <p class="privacy-note">{translate(locale, 'journey.privateOnly')}</p>
        <div class="note-list">
          {#each $personalNotes as note (note.id)}
            <article class="note-card">
              <a href={noteHref(note)}><strong>{noteLabel(note)}</strong><small>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(note.updatedAt))}</small></a>
              <p>{note.body}</p>
              <button type="button" aria-label={`${translate(locale, 'journey.deleteNote')}: ${noteLabel(note)}`} onclick={() => deletePersonalNote(note.id)}><Trash2 size={16} aria-hidden="true" />{translate(locale, 'journey.deleteNote')}</button>
            </article>
          {/each}
        </div>
      {:else}
        <EmptyState title={translate(locale, 'journey.notes')} description={translate(locale, 'journey.notesEmpty')} />
      {/if}
    {:else if section === 'reading-progress'}
      <div class="reading-summary">
        <ReadingProgress {locale} />
        <article><strong>{$readingProgress.totalVersesRead}</strong><span>{translate(locale, 'journey.versesRead')}</span></article>
        <article><strong>{$readingProgress.inProgressChapters.length}</strong><span>{translate(locale, 'journey.inProgressChapters')}</span></article>
        <article><strong>{$readingSessions.length}</strong><span>{translate(locale, 'journey.readingSessions')}</span></article>
      </div>
      <section class="history-section" aria-labelledby="recent-history-title">
        <div class="section-heading"><h2 id="recent-history-title">{translate(locale, 'journey.recentlyViewed')}</h2></div>
        {#if $allRecentlyViewed.length}
          <ol class="history-list">{#each $allRecentlyViewed as item, index (item.id)}<li><span>{String(index + 1).padStart(2, '0')}</span><a href={recentHref(item)}><strong>{recentLabel(item)}</strong><small>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.viewedAt))}</small></a></li>{/each}</ol>
        {:else}
          <EmptyState compact title={translate(locale, 'journey.recentlyViewed')} description={translate(locale, 'journey.noRecent')} />
        {/if}
      </section>
      <section class="chapter-list" aria-labelledby="chapter-progress-title">
        <h2 id="chapter-progress-title">{translate(locale, 'ui.chapters')}</h2>
        <div class="chapter-grid">{#each $readingProgress.completedChapters as chapter (chapter)}<a href={localizePath(locale, `/gita/chapter-${chapter}`)}>{translate(locale, 'ui.chapter')} {chapter} · {getChapter(chapter)?.sanskritTitle}</a>{/each}</div>
      </section>
    {:else if section === 'learning-paths'}
      <LearningPaths {locale} publishedTopics={data.publishedTopics} />
    {/if}
  </section>
</main>

<style>
  .my-gita-section-page { min-height:65vh; padding-bottom:5rem; }
  .section-content { display:grid; gap:1.25rem; padding-top:2.5rem; }
  .collection-list,.note-list { display:grid; gap:.8rem; }
  .collection-card,.note-card { border:1px solid var(--border); border-radius:var(--radius-card); padding:1rem; background:var(--surface-raised); }
  .collection-title { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:.5rem; }
  h2 { margin:0; font:600 1.2rem/1.3 var(--font-display),sans-serif; letter-spacing:0; }
  .collection-title span,.collection-card p,.note-card small { color:var(--ink-muted); font-size:.78rem; }
  .collection-card ul { display:grid; gap:.5rem; margin:1rem 0 0; padding-left:1.2rem; }
  .collection-card a,.chapter-grid a { color:var(--color-bronze); text-decoration:none; }
  .collection-card a:hover,.chapter-grid a:hover { text-decoration:underline; }
  .note-card { display:grid; gap:.55rem; }
  .note-card>a { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.35rem .8rem; color:var(--color-bronze); text-decoration:none; }
  .note-card p { margin:0; color:var(--ink); line-height:1.7; white-space:pre-wrap; overflow-wrap:anywhere; }
  .note-card button { display:inline-flex; min-height:2.4rem; align-items:center; justify-self:start; gap:.4rem; border:1px solid var(--border); border-radius:999px; padding:.45rem .75rem; color:var(--color-error); background:var(--surface); font-size:.75rem; cursor:pointer; }
  .note-card button:focus-visible,.collection-card a:focus-visible,.note-card>a:focus-visible,.chapter-grid a:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  .privacy-note { margin:0; color:var(--ink-muted); font-size:.82rem; line-height:1.65; }
  .reading-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.75rem; }
  .reading-summary :global(.progress-card) { grid-column:1 / -1; }
  .reading-summary article { display:grid; gap:.25rem; border:1px solid var(--border); border-radius:.75rem; padding:.85rem; background:var(--surface-raised); }
  .reading-summary article strong { color:var(--color-bronze); font:600 1.3rem var(--font-display),serif; }
  .reading-summary article span { color:var(--ink-muted); font-size:.74rem; }
  .history-section,.chapter-list { display:grid; gap:.8rem; margin-top:1.2rem; }
  .section-heading { display:flex; align-items:center; justify-content:space-between; }
  .history-list { display:grid; gap:.5rem; margin:0; padding:0; list-style:none; }
  .history-list li { display:flex; align-items:center; gap:.75rem; border:1px solid var(--border); border-radius:.7rem; padding:.7rem; background:var(--surface-raised); }
  .history-list li>span { color:var(--color-bronze); font:600 .8rem var(--font-display),serif; }
  .history-list a { display:grid; min-width:0; gap:.2rem; color:var(--ink); text-decoration:none; }
  .history-list a:hover strong { color:var(--color-bronze); }
  .history-list small { color:var(--ink-muted); font-size:.73rem; }
  .chapter-grid { display:flex; flex-wrap:wrap; gap:.45rem; }
  .chapter-grid a { border:1px solid var(--border); border-radius:999px; padding:.45rem .65rem; font-size:.75rem; }
  @media (max-width:640px) { .reading-summary { grid-template-columns:1fr; } }
</style>
