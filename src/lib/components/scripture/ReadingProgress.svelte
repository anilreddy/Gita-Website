<script lang="ts">
  import { readChapters } from '$lib/stores/reading-progress';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let currentChapter: number | undefined = undefined;
  const total = 18;
  $: count = $readChapters.length;
  $: percent = Math.round((count / total) * 100);
</script>
<section class="progress-card" aria-label={translate(locale, 'ui.progress')}>
  <div class="progress-heading"><span>{translate(locale, 'ui.progress')}</span><strong>{count}/{total}</strong></div>
  <progress value={count} max={total}>{percent}%</progress>
  {#if currentChapter}<p>{translate(locale, 'ui.chapter')} {currentChapter} · {percent}%</p>{:else}<p>{percent}%</p>{/if}
</section>
<style>
  .progress-card { border:1px solid var(--border); border-radius:var(--radius-card); padding:1.1rem 1.2rem; background:var(--surface-raised); }
  .progress-heading { display:flex; justify-content:space-between; gap:.8rem; color:var(--ink); font-size:.88rem; font-weight:650; }
  strong { color:var(--color-bronze); }
  progress { width:100%; height:.45rem; margin:.85rem 0 .2rem; overflow:hidden; border:0; border-radius:999px; background:var(--surface-track); accent-color:var(--color-bronze); }
  progress::-webkit-progress-bar { border-radius:999px; background:var(--surface-track); }
  progress::-webkit-progress-value { border-radius:999px; background:linear-gradient(90deg,#b89856,#d7b46a); }
  p { margin:0; color:var(--ink-muted); font-size:.78rem; }
</style>
