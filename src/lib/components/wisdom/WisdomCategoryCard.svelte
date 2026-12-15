<script lang="ts">
  import { ArrowUpRight } from '@lucide/svelte';
  import type { ApiWisdomCategory } from '$lib/services/api';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let category: ApiWisdomCategory;
  export let locale: Locale;
  $: titleLanguage = category.titleLanguage ?? locale;
</script>
<a class="category-card" href={localizePath(locale, `/wisdom/category/${category.slug}`)}>
  <span class="category-number">{String(category.topicCount).padStart(2, '0')}</span>
  <span class="symbol" aria-hidden="true">✺</span>
  <h3 lang={titleLanguage}>{category.title ?? translate(locale, 'ui.contentUnavailable')}</h3>
  <p lang={category.contentPublished ? locale : undefined}>{category.description ?? translate(locale, 'ui.contentUnavailable')}</p>
  <span class="category-meta">
    {#if category.publishedTopicCount > 0}{category.publishedTopicCount} {translate(locale, 'ui.available')}{:else if category.topics.some((topic) => topic.contentStatus === "provisional")}{category.topics.filter((topic) => topic.contentStatus === "provisional").length} provisional drafts{:else}{translate(locale, 'ui.notAvailable')}{/if}
    <ArrowUpRight size={16} aria-hidden="true" />
  </span>
</a>
<style>
  .category-card { position:relative; display:flex; min-height:17rem; flex-direction:column; overflow:hidden; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.4rem; color:inherit; background:var(--surface-raised); text-decoration:none; transition:transform var(--motion-base) var(--motion-ease),border-color var(--motion-base),box-shadow var(--motion-base); }
  .category-card:focus-visible { border-color:var(--accent); }
  @media (hover: hover) { .category-card:hover { transform:translateY(-3px); border-color:var(--border-strong); box-shadow:var(--shadow-soft); } }
  .category-number { position:absolute; top:1rem; right:1.15rem; color:var(--ink-soft); font:500 1.2rem/1 var(--font-display),Georgia,serif; }
  .symbol { color:var(--color-bronze); font-size:1.6rem; line-height:1; }
  h3 { max-width:15rem; margin:1.2rem 0 .5rem; font:650 1.2rem/1.28 var(--font-display),sans-serif; letter-spacing:-.035em; }
  p { margin:0 0 1.25rem; color:var(--ink-muted); font-size:.88rem; line-height:1.65; }
  .category-meta { display:flex; align-items:center; justify-content:space-between; gap:.8rem; margin-top:auto; border-top:1px solid var(--border); padding-top:.9rem; color:var(--color-bronze); font-size:.79rem; font-weight:700; }
  @media (prefers-reduced-motion:reduce) { .category-card:hover { transform:none; } }
</style>
