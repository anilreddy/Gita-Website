<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { chapters, getChapter } from '$lib/data/chapters';
  import { bookmarkEntries, bookmarkCollections, privateVerseNotes, initializeBookmarks } from '$lib/stores/bookmarks';
  import { recentlyViewed } from '$lib/stores/reading-progress';
  import ReadingProgress from '$lib/components/scripture/ReadingProgress.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  import PersonalDataControls from '$lib/components/journey/PersonalDataControls.svelte';
  import MyGitaNavigation from '$lib/components/journey/MyGitaNavigation.svelte';
  import { initializeReadingProgress } from '$lib/stores/reading-progress';
  import { initializeLearningPathProgress } from '$lib/stores/learning-paths';

  export let data: PageData;
  $: locale = data.locale as Locale;
  onMount(() => {
    void initializeBookmarks();
    void initializeReadingProgress();
    void initializeLearningPathProgress();
  });
  function referencePath(item: { chapter: number; verse?: number }): string {
    return localizePath(locale, item.verse
      ? '/gita/chapter-' + item.chapter + '/verse-' + item.verse
      : '/gita/chapter-' + item.chapter);
  }
</script>

<Seo title={translate(locale, 'journey.open')} description={translate(locale, 'home.journeyBody')} {locale} path={'/' + locale + '/my-gita'} />
<main id="main-content" class="page-surface my-gita-page">
  <PageHero
    className="journey-hero"
    eyebrow={`GITA · ${translate(locale, 'journey.open')}`}
    title={translate(locale, 'home.journeyTitle')}
    description={translate(locale, 'home.journeyBody')}
  />
  <div class="page-width"><MyGitaNavigation {locale} active="overview" /></div>
  <div class="page-width journey-layout">
    <aside class="journey-sidebar">
      <ReadingProgress {locale} />
      <div class="summary-card">
        <span>{translate(locale, 'nav.bookmarks')}</span>
        <strong>{$bookmarkEntries.length}</strong>
        <small>{translate(locale, 'ui.saved')}</small>
      </div>
      <a class="all-bookmarks" href={localizePath(locale, '/bookmarks')}>{translate(locale, 'ui.viewAll')} · {translate(locale, 'nav.bookmarks')} ↗</a>
    </aside>
    <div class="journey-main">
      <section class="journey-section">
        <div class="section-heading"><div><p class="eyebrow">01</p><h2>{translate(locale, 'journey.recentlyViewed')}</h2></div></div>
        {#if $recentlyViewed.length}
          <div class="journey-list">
            {#each $recentlyViewed as item, index (item.chapter + ':' + (item.verse ?? 'chapter'))}
              <a class="journey-item" href={referencePath(item)}>
                <span class="item-index">{String(index + 1).padStart(2, '0')}</span>
                <span class="item-copy"><strong>{translate(locale, 'ui.chapter')} {item.chapter}{#if item.verse} · {translate(locale, 'ui.verse')} {item.verse}{/if}</strong><small lang="sa">{getChapter(item.chapter)?.sanskritTitle}</small></span>
                <span class="item-arrow" aria-hidden="true">↗</span>
              </a>
            {/each}
          </div>
        {:else}
          <EmptyState compact title={translate(locale, 'journey.recentlyViewed')} description={translate(locale, 'journey.noRecent')} />
        {/if}
      </section>

      <section class="journey-section">
        <div class="section-heading"><div><p class="eyebrow">02</p><h2>{translate(locale, 'nav.bookmarks')}</h2></div><a href={localizePath(locale, '/bookmarks')}>{translate(locale, 'ui.viewAll')} ↗</a></div>
        {#if $bookmarkEntries.length}
          <div class="journey-list">
            {#each $bookmarkEntries.slice(0, 5) as item (item.id)}
              <a class="journey-item" href={referencePath(item)}>
                <span class="item-index">{item.chapter}:{item.verse}</span>
                <span class="item-copy"><strong>{translate(locale, 'ui.chapter')} {item.chapter} · {getChapter(item.chapter)?.sanskritTitle}</strong><small>{item.labels.length ? item.labels.join(' · ') : translate(locale, 'ui.saved')}</small></span>
                <span class="item-arrow" aria-hidden="true">↗</span>
              </a>
            {/each}
          </div>
        {:else}
          <EmptyState compact title={translate(locale, 'bookmarks.emptyTitle')} description={translate(locale, 'bookmarks.emptyBody')} />
        {/if}
      </section>

      <section class="journey-section">
        <div class="section-heading"><div><p class="eyebrow">03</p><h2>{translate(locale, 'journey.collections')}</h2></div></div>
        {#if $bookmarkCollections.length}
          <div class="collection-grid">
            {#each $bookmarkCollections as collection (collection.id)}
              <article class="collection-card"><strong>{collection.name}</strong><small>{$bookmarkEntries.filter((item) => item.collectionIds.includes(collection.id)).length} · {translate(locale, 'nav.bookmarks')}</small></article>
            {/each}
          </div>
        {:else}
          <p class="quiet-note">{translate(locale, 'bookmarks.emptyBody')}</p>
        {/if}
      </section>

      <section class="journey-section">
        <div class="section-heading"><div><p class="eyebrow">04</p><h2>{translate(locale, 'journey.notes')}</h2></div></div>
        {#if $privateVerseNotes.length}
          <div class="note-grid">
            {#each $privateVerseNotes.slice(0, 4) as note (note.id)}
              <a class="note-card" href={referencePath(note)}><strong>{note.chapter}:{note.verse}</strong><p>{note.body}</p></a>
            {/each}
          </div>
        {:else}
          <p class="quiet-note">{translate(locale, 'journey.noRecent')}</p>
        {/if}
      </section>
    </div>
  </div>
  <section class="chapter-map page-width">
    <div class="section-heading"><div><p class="eyebrow">05</p><h2>{translate(locale, 'ui.chapters')}</h2></div><a href={localizePath(locale, '/gita')}>{translate(locale, 'ui.viewAll')} ↗</a></div>
    <div class="chapter-pills">
      {#each chapters as chapter (chapter.number)}
        <a href={localizePath(locale, '/gita/chapter-' + chapter.number)}><span>{String(chapter.number).padStart(2, '0')}</span><small lang="sa">{chapter.sanskritTitle}</small></a>
      {/each}
    </div>
  </section>
  <div class="page-width"><PersonalDataControls {locale} /></div>
</main>

<style>
  .my-gita-page { min-height:65vh; padding-bottom:5rem; }
  .journey-layout { display:grid; grid-template-columns:17rem minmax(0,1fr); align-items:start; gap:2rem; padding-top:2.5rem; }
  .journey-sidebar { position:sticky; top:1rem; display:grid; gap:.8rem; }
  .summary-card { display:grid; grid-template-columns:1fr auto; align-items:center; gap:.25rem .8rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1rem; background:var(--surface-raised); }
  .summary-card span,.summary-card small { color:var(--ink-muted); font-size:.78rem; }
  .summary-card strong { grid-column:2; grid-row:1 / span 2; color:var(--color-bronze); font:500 2rem var(--font-display),serif; }
  .all-bookmarks { color:var(--color-bronze); font-size:.82rem; font-weight:650; text-decoration:none; }
  .journey-main { min-width:0; display:grid; gap:2.5rem; }
  .journey-section { display:grid; gap:1rem; }
  .section-heading { display:flex; flex-wrap:wrap; align-items:end; justify-content:space-between; gap:.5rem 1rem; }
  .section-heading > div { min-width:0; }
  .section-heading > a { min-width:0; white-space:normal; text-align:right; overflow-wrap:anywhere; }
  .section-heading .eyebrow { margin:0 0 .3rem; color:var(--color-bronze); font-size:.75rem; }
  h2 { margin:0; font:600 1.5rem/1.2 var(--font-display),sans-serif; letter-spacing:0; }
  .section-heading>a { color:var(--color-bronze); font-size:.82rem; font-weight:650; text-decoration:none; }
  .journey-list { display:grid; gap:.55rem; }
  .journey-item { display:flex; align-items:center; gap:.85rem; min-width:0; border:1px solid var(--border); border-radius:.8rem; padding:.75rem; color:inherit; background:var(--surface-raised); text-decoration:none; }
  .item-index { display:grid; min-width:2.8rem; min-height:2.8rem; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--surface-highlight); font-family:var(--font-display),serif; font-size:.82rem; }
  .item-copy { display:grid; min-width:0; flex:1; gap:.18rem; }
  .item-copy strong { overflow:hidden; font-size:.86rem; text-overflow:ellipsis; white-space:nowrap; }
  .item-copy small { overflow:hidden; color:var(--ink-muted); font-size:.76rem; text-overflow:ellipsis; white-space:nowrap; }
  .item-arrow { color:var(--color-bronze); }
  .collection-grid,.note-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.7rem; }
  .collection-card,.note-card { display:grid; gap:.35rem; border:1px solid var(--border); border-radius:.8rem; padding:1rem; color:inherit; background:var(--surface-raised); text-decoration:none; }
  .collection-card strong,.note-card strong { font-size:.9rem; }
  .collection-card small { color:var(--ink-muted); font-size:.75rem; }
  .note-card p { display:-webkit-box; overflow:hidden; margin:0; color:var(--ink-muted); font-size:.8rem; line-height:1.6; -webkit-box-orient:vertical; line-clamp:3; -webkit-line-clamp:3; }
  .quiet-note { margin:0; color:var(--ink-muted); font-size:.85rem; line-height:1.7; }
  .chapter-map { padding-top:3rem; }
  .chapter-map .section-heading { margin-bottom:1rem; }
  .chapter-pills { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:.55rem; }
  .chapter-pills a { display:grid; gap:.25rem; border:1px solid var(--border); border-radius:.7rem; padding:.65rem; color:inherit; background:var(--surface-raised); text-decoration:none; }
  .chapter-pills a span { color:var(--color-bronze); font:500 1.1rem var(--font-display),serif; }
  .chapter-pills a small { overflow:hidden; font-family:var(--font-sanskrit),serif; font-size:.7rem; text-overflow:ellipsis; white-space:nowrap; }
  @media (max-width:900px) { .journey-layout { grid-template-columns:1fr; } .journey-sidebar { position:static; grid-template-columns:1fr 1fr; align-items:start; } .all-bookmarks { grid-column:1 / -1; } }
  @media (max-width:620px) { .journey-sidebar,.collection-grid,.note-grid { grid-template-columns:1fr; } .chapter-pills { grid-template-columns:repeat(3,minmax(0,1fr)); } }
</style>
