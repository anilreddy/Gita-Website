<script lang="ts">
  import { ArrowUpRight, BookOpen, Compass, Sparkles } from '@lucide/svelte';
  import type { SearchResult } from '$lib/content/models';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let results: SearchResult[];
  export let query: string;
</script>
{#if query}
  {#if results.length}
    <div class="results-list" aria-live="polite">
      {#each results as result, index (result.type + ':' + result.href)}
        <a class="result" href={result.href}>
          <span class="result-icon" aria-hidden="true">{#if result.type === 'chapter'}<BookOpen size={18} />{:else if result.type === 'topic' || result.type === 'category'}<Compass size={18} />{:else}<Sparkles size={18} />{/if}</span>
          <span class="result-copy"><span class="result-type">{result.type === 'chapter' ? translate(locale, 'ui.chapter') : result.type === 'topic' || result.type === 'category' ? translate(locale, 'nav.wisdom') : result.type === 'word_meaning' ? translate(locale, 'ui.wordMeaning') : result.type === 'verse_explanation' ? translate(locale, 'ui.explanation') : translate(locale, 'ui.verse')}</span><strong lang={result.titleLanguage ?? locale}>{result.title}</strong><small lang={result.descriptionLanguage ?? locale}>{result.description}</small>{#if result.translator}<small>{translate(locale, 'ui.translator')}: {result.translator}</small>{/if}{#if result.source}<small class="result-source">{translate(locale, 'ui.source')}: {result.source}{#if result.license} · {result.license}{/if}</small>{/if}</span>
          <ArrowUpRight size={18} class="result-arrow" aria-hidden="true" />
        </a>
      {/each}
    </div>
  {:else}
    <p class="no-results" role="status">{translate(locale, 'search.empty')}</p>
  {/if}
{/if}
<style>
  .results-list { display:grid; gap:.65rem; }
  .result { display:flex; min-height:4rem; align-items:center; gap:1rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1rem 1.15rem; color:inherit; background:var(--surface-raised); text-decoration:none; transition:border-color var(--motion-base),transform var(--motion-base),box-shadow var(--motion-base); }
  .result:focus-visible { border-color:var(--accent); }
  @media (hover:hover) { .result:hover { transform:translateY(-2px); border-color:var(--border-strong); box-shadow:var(--shadow-soft); } }
  .result-icon { display:grid; width:2.6rem; height:2.6rem; flex:0 0 auto; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--accent-soft); }
  .result-copy { display:grid; flex:1; gap:.15rem; min-width:0; }
  .result-type { color:var(--color-bronze); font-size:.7rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase; }
  strong { font:650 1.04rem/1.35 var(--font-display),sans-serif; letter-spacing:-.025em; }
  small { color:var(--ink-muted); font-size:.84rem; line-height:1.5; }
  small.result-source { font-size:.72rem; }
  :global(.result-arrow) { flex:0 0 auto; color:var(--color-bronze); }
  .no-results { border:1px dashed var(--border-strong); border-radius:var(--radius-card); padding:1.4rem; color:var(--ink-muted); text-align:center; }
</style>
