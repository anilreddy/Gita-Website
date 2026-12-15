<script lang="ts">
  import { ArrowUpRight } from '@lucide/svelte';
  import type { ApiWisdomTopic } from '$lib/services/api';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let topic: ApiWisdomTopic;
  export let locale: Locale;
  export let compact = false;
  $: titleLanguage = topic.titleLanguage ?? locale;
</script>
<a class={`wisdom-card ${compact ? 'compact' : ''}`} href={localizePath(locale, `/wisdom/${topic.slug}`)}>
  <span class="symbol" aria-hidden="true">✺</span>
  <h3 lang={titleLanguage}>{topic.title ?? translate(locale, 'ui.contentUnavailable')}</h3>
  {#if !compact}
    <p lang={topic.contentPublished ? locale : undefined}>{topic.summary ?? translate(locale, 'ui.contentUnavailable')}</p>
  {/if}
  <span class="topic-meta">
    {#if topic.contentPublished}{topic.references.length} {translate(locale, 'ui.references')}{:else if topic.contentStatus === "provisional"}Provisional draft · AI-assisted{:else}{translate(locale, 'ui.notAvailable')}{/if}
    <ArrowUpRight size={15} />
  </span>
</a>
<style>
  .wisdom-card { display:flex; min-height:15.5rem; flex-direction:column; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.4rem; color:inherit; background:var(--surface-raised); box-shadow:var(--shadow-soft); text-decoration:none; transition:transform var(--motion-base) var(--motion-ease),box-shadow var(--motion-base); }
  .wisdom-card:hover { transform:translateY(-4px); box-shadow:var(--shadow-lift); }
  .symbol { color:var(--color-bronze); font-size:1.45rem; line-height:1; }
  h3 { margin:.95rem 0 .45rem; font:500 1.3rem/1.25 var(--font-display),Georgia,serif; }
  p { margin:0 0 1.1rem; color:var(--ink-muted); font-size:.89rem; line-height:1.65; }
  .topic-meta { display:flex; align-items:center; gap:.4rem; margin-top:auto; color:var(--color-bronze); font-size:.78rem; font-weight:700; }
  .compact { min-height:11rem; }
  .compact h3 { margin:.75rem 0 1rem; }
  @media (prefers-reduced-motion:reduce) { .wisdom-card:hover { transform:none; } }
</style>
