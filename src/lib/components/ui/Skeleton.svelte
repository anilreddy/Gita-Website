<script lang="ts">
  export let lines = 3;
</script>
<div class="skeleton" aria-hidden="true">
  {#each Array(lines) as _, i}<span class:short={i === lines - 1}></span>{/each}
</div>
<style>
  .skeleton { display:grid; gap:.75rem; padding:1rem; }
  span { height:.85rem; border-radius:999px; background:linear-gradient(90deg,rgba(32,43,54,.06),rgba(32,43,54,.13),rgba(32,43,54,.06)); background-size:200% 100%; animation:shimmer 1.6s linear infinite; }
  .short { width:65%; }
  @keyframes shimmer { to { background-position:-200% 0; } }
  @media (prefers-reduced-motion:reduce) { span { animation:none; } }
</style>
