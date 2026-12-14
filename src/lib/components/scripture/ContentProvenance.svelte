<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let source: string | undefined = undefined;
  export let license: string | undefined = undefined;
  export let attribution: string | undefined = undefined;
</script>
{#if source || license || attribution}
  <dl class="editorial-provenance">
    {#if source}<div><dt>{translate(locale, 'ui.source')}</dt><dd>{source}</dd></div>{/if}
    {#if license}<div><dt>{translate(locale, 'ui.license')}</dt><dd>{license}</dd></div>{/if}
    {#if attribution}<div><dt>{translate(locale, 'ui.attribution')}</dt><dd>{attribution}</dd></div>{/if}
  </dl>
{/if}
<style>
  .editorial-provenance { display:flex; flex-wrap:wrap; gap:.4rem 1rem; margin:0; color:var(--ink-soft); font-size:.77rem; }
  .editorial-provenance div { display:flex; gap:.3rem; }
  .editorial-provenance dt { font-weight:700; }
  .editorial-provenance dd { margin:0; }
</style>
