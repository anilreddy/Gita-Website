<script lang="ts">
  import { Minus, Plus, Type } from '@lucide/svelte';
  import { readerScale, setReaderScale, type ReaderScale } from '$lib/stores/preferences';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  const order: ReaderScale[] = ['small', 'medium', 'large'];
  function change(direction: -1 | 1) {
    const current = order.indexOf($readerScale);
    setReaderScale(order[Math.max(0, Math.min(order.length - 1, current + direction))]);
  }
</script>
<div class="font-control" role="group" aria-label={translate(locale, 'ui.fontSize')}>
  <Type size={17} aria-hidden="true" />
  <button type="button" aria-label={`${translate(locale, 'ui.fontSize')} −`} onclick={() => change(-1)} disabled={$readerScale === 'small'}><Minus size={15} /></button>
  <button type="button" aria-label={`${translate(locale, 'ui.fontSize')} +`} onclick={() => change(1)} disabled={$readerScale === 'large'}><Plus size={15} /></button>
</div>
<style>
  .font-control { display:flex; align-items:center; gap:.35rem; color:var(--ink-muted); }
  button { display:grid; width:2.35rem; height:2.35rem; place-items:center; border:1px solid var(--border); border-radius:50%; background:var(--surface-raised); cursor:pointer; }
  button:disabled { opacity:.45; cursor:not-allowed; }
</style>
