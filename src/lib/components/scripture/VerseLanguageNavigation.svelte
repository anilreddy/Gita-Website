<script lang="ts">
  import { LOCALE_NATIVE_NAMES, localizePath, SUPPORTED_LOCALES, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  export let publishedLanguages: Locale[] = [];
  $: published = new Set(publishedLanguages);
</script>
<nav class="language-nav" aria-label={translate(locale, 'ui.verseLanguage')}>
  <h2>{translate(locale, 'ui.verseLanguage')}</h2>
  <ul>
    {#each SUPPORTED_LOCALES as language (language)}
      {@const available = published.has(language)}
      <li>
        <a
          class="motion-interactive"
          class:current={language === locale}
          class:available
          aria-current={language === locale ? 'page' : undefined}
          aria-label={`${LOCALE_NATIVE_NAMES[language]}: ${translate(locale, available ? 'ui.available' : 'ui.notAvailable')}`}
          href={localizePath(language, `/gita/chapter-${chapter}/verse-${verse}`)}
        >
          <span lang={language}>{LOCALE_NATIVE_NAMES[language]}</span>
          <small>{translate(locale, available ? 'ui.available' : 'ui.notAvailable')}</small>
        </a>
      </li>
    {/each}
  </ul>
</nav>
<style>
  .language-nav { border-top:1px solid var(--border); padding-top:1.15rem; }
  h2 { margin:0 0 .65rem; color:var(--ink-soft); font-size:.74rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase; }
  ul { display:flex; flex-wrap:wrap; gap:.45rem; margin:0; padding:0; list-style:none; }
  a { display:grid; gap:.12rem; border:1px solid var(--border); border-radius:.65rem; padding:.45rem .65rem; color:var(--ink-muted); background:var(--surface-raised); text-decoration:none; }
  a.current { border-color:var(--color-bronze); color:var(--ink); box-shadow:0 0 0 2px rgba(166,107,50,.12); }
  a.available:not(.current) { border-color:rgba(54,112,86,.38); }
  a:hover { border-color:var(--color-bronze); }
  small { color:var(--ink-soft); font-size:.63rem; }
</style>
