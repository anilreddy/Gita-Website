<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';

  export let locale: Locale;
  export let active = 'overview';

  const sections = [
    { id: 'overview', href: '/my-gita', labelKey: 'journey.myGita' },
    { id: 'bookmarks', href: '/my-gita/bookmarks', labelKey: 'nav.bookmarks' },
    { id: 'collections', href: '/my-gita/collections', labelKey: 'journey.collections' },
    { id: 'notes', href: '/my-gita/notes', labelKey: 'journey.notes' },
    { id: 'reading-progress', href: '/my-gita/reading-progress', labelKey: 'journey.readingProgress' },
    { id: 'learning-paths', href: '/my-gita/learning-paths', labelKey: 'journey.learningPaths' },
  ] as const;
</script>

<nav class="my-gita-nav" aria-label={translate(locale, 'journey.myGita')}>
  <ul>
    {#each sections as section (section.id)}
      <li><a class:active={active === section.id} href={localizePath(locale, section.href)} aria-current={active === section.id ? 'page' : undefined}>{translate(locale, section.labelKey)}</a></li>
    {/each}
  </ul>
</nav>

<style>
  .my-gita-nav { margin:1.6rem auto 0; }
  ul { display:flex; flex-wrap:wrap; gap:.45rem; margin:0; padding:0; list-style:none; }
  a { display:inline-flex; min-height:2.55rem; align-items:center; border:1px solid var(--border); border-radius:999px; padding:.55rem .85rem; color:var(--ink-muted); background:var(--surface-raised); font-size:.78rem; font-weight:650; text-decoration:none; }
  a:hover,a.active { border-color:var(--color-bronze); color:var(--color-bronze); background:var(--surface-highlight); }
  a:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  @media (max-width:480px) { ul { gap:.35rem; } a { min-height:2.4rem; padding:.45rem .65rem; font-size:.74rem; } }
</style>
