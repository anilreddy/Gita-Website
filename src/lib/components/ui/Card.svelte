<script lang="ts">
  export let className = '';
  export let interactive = false;
</script>
<article class={`surface-card card ${interactive ? 'card--interactive motion-interactive motion-hover-lift' : ''} ${className}`}><slot /></article>
<style>
  .card {
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .card--interactive:focus-within { border-color: var(--accent); }
  @media (hover: hover) {
    .card--interactive:hover { border-color: var(--border-strong); box-shadow: var(--shadow-lift); }
  }
</style>
