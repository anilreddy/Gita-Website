<script lang="ts">
  import type { PageData } from './$types';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  import BookmarkCollections from '$lib/components/journey/BookmarkCollections.svelte';
  import PersonalBookmarksList from '$lib/components/journey/PersonalBookmarksList.svelte';

  export let data: PageData;
  $: locale = data.locale as Locale;
</script>

<Seo title={translate(locale, 'nav.bookmarks')} description={translate(locale, 'bookmarks.emptyBody')} {locale} path={`/${locale}/bookmarks`} />
<main id="main-content" class="page-surface bookmarks-page">
  <PageHero
    className="bookmarks-hero"
    eyebrow={translate(locale, 'nav.bookmarks')}
    title={translate(locale, 'bookmarks.emptyTitle')}
    description={translate(locale, 'bookmarks.emptyBody')}
  >
    <a class="my-gita-link" href={localizePath(locale, '/my-gita')}>{translate(locale, 'journey.open')} ↗</a>
  </PageHero>
  <section class="page-width bookmarks-content">
    <BookmarkCollections {locale} />
    <PersonalBookmarksList {locale} />
  </section>
</main>
<style>
  .bookmarks-page { min-height:65vh; padding-bottom:5rem; }
  .my-gita-link { display:inline-flex; color:var(--accent); font-size:.88rem; font-weight:650; text-decoration:none; }
  .my-gita-link:hover { text-decoration:underline; text-underline-offset:.2em; }
  .bookmarks-content { display:grid; gap:1rem; padding-top:2.5rem; }
</style>
