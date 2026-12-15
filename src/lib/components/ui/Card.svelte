<script lang="ts">
  export let className = '';
  export let interactive = false;
</script>
<article class={`surface-card card ${interactive ? 'card--interactive' : ''} ${className}`}><slot /></article>
<style>
  .card {
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .card--interactive { transition: transform var(--motion-base) var(--motion-ease), box-shadow var(--motion-base), border-color var(--motion-base); }
  .card--interactive:focus-within { border-color: var(--accent); }
  @media (hover: hover) {
    .card--interactive:hover { transform: translateY(-3px); border-color: var(--border-strong); box-shadow: var(--shadow-lift); }
  }
  @media (prefers-reduced-motion: reduce) {
    .card--interactive:hover { transform: none; }
  }
</style>
