<script lang="ts">
  import type { ApiWisdomCategory } from '$lib/services/api';
  import type { Locale } from '$lib/types/locale';
  import WisdomCategoryCard from './WisdomCategoryCard.svelte';
  export let categories: ApiWisdomCategory[];
  export let locale: Locale;
</script>
<div class="category-grid">{#each categories as category (category.slug)}<WisdomCategoryCard {category} {locale} />{/each}</div>
<style>
  .category-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:1rem; }
  @media (max-width:1050px) { .category-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:620px) { .category-grid { grid-template-columns:1fr; } }
</style>
