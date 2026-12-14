<script lang="ts">
  import type { ApiWisdomTopic } from '$lib/services/api';
  import type { Locale } from '$lib/types/locale';
  import WisdomCard from './WisdomCard.svelte';
  export let topics: ApiWisdomTopic[];
  export let locale: Locale;
  export let compact = false;
</script>
<div class:compact class="wisdom-grid">{#each topics as topic (topic.slug)}<WisdomCard {topic} {locale} {compact} />{/each}</div>
<style>
  .wisdom-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:1rem; }
  @media (max-width:1000px) { .wisdom-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:620px) { .wisdom-grid { grid-template-columns:1fr; } }
</style>
