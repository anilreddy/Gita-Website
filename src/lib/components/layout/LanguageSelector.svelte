<script lang="ts">
  import { goto } from '$app/navigation';
  import { CONTENT_AVAILABLE_LOCALES, LOCALE_NATIVE_NAMES, localizePath, SUPPORTED_LOCALES, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { Globe2 } from '@lucide/svelte';
  export let locale: Locale;
  export let currentPath: string;
  export let dark = false;
  export let onSelect: (() => void) | undefined = undefined;

  async function switchLocale(next: string) {
    const target = SUPPORTED_LOCALES.includes(next as Locale) ? next as Locale : locale;
    const query = typeof window === 'undefined' ? '' : window.location.search;
    onSelect?.();
    await goto(`${localizePath(target, currentPath)}${query}`);
  }
</script>
<label class={`language-select ${dark ? 'language-select--dark' : ''}`}>
  <Globe2 size={16} aria-hidden="true" />
  <span class="sr-only">{translate(locale, 'ui.language')}</span>
  <select class="motion-interactive" aria-label={translate(locale, 'ui.language')} value={locale} onchange={(event) => switchLocale(event.currentTarget.value)}>
    {#each SUPPORTED_LOCALES as code}
      <option value={code} disabled={!CONTENT_AVAILABLE_LOCALES.includes(code as (typeof CONTENT_AVAILABLE_LOCALES)[number])}>
        {LOCALE_NATIVE_NAMES[code]}{CONTENT_AVAILABLE_LOCALES.includes(code as (typeof CONTENT_AVAILABLE_LOCALES)[number]) ? '' : ' — Coming soon'}
      </option>
    {/each}
  </select>
</label>
<style>
  .language-select { display:inline-flex; min-height:2.75rem; align-items:center; gap:.38rem; border:1px solid var(--border); border-radius:999px; padding:.25rem .65rem; color:var(--ink-muted); background:var(--surface-raised); }
  select { max-width:7.5rem; min-height:2.35rem; border:0; outline:0; color:inherit; background:transparent; cursor:pointer; font-size:.84rem; }
  select:focus-visible { outline:2px solid var(--focus-ring); outline-offset:3px; border-radius:.25rem; }
  option { color:var(--ink); background:var(--surface-raised); }
  .language-select--dark { border-color:rgba(245,239,228,.24); color:rgba(245,239,228,.86); background:rgba(17,30,48,.52); }
  .language-select--dark option { color:var(--ink); background:var(--surface-raised); }
</style>
