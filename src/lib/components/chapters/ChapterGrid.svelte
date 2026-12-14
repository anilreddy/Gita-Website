<script lang="ts">
  import type { Chapter } from '$lib/data/chapters';
  import type { Locale } from '$lib/types/locale';
  import ChapterCard from './ChapterCard.svelte';
  export let chapters: Chapter[];
  export let locale: Locale;
  export let compact = false;
</script>
<div class:compact class="chapter-grid">
  {#each chapters as chapter (chapter.number)}<ChapterCard {chapter} {locale} {compact} />{/each}
</div>
<style>
  .chapter-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:1rem; }
  .chapter-grid.compact { grid-template-columns:repeat(3,minmax(0,1fr)); }
  @media (max-width:1000px) { .chapter-grid,.chapter-grid.compact { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:620px) { .chapter-grid,.chapter-grid.compact { grid-template-columns:minmax(0,1fr); } }
</style>
