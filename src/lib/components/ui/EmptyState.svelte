<script lang="ts">
  import { Sparkles } from '@lucide/svelte';
  export let title: string;
  export let description: string;
  export let compact = false;
</script>
<div class:compact class="empty-state" role="status">
  <span class="empty-mark" aria-hidden="true"><Sparkles size={19} strokeWidth={1.6} /></span>
  <div><h2>{title}</h2><p>{description}</p><slot /></div>
</div>
<style>
  .empty-state { display:flex; gap:1rem; align-items:flex-start; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.4rem 1.5rem; background:var(--surface-inset); }
  .empty-state.compact { padding:1rem 1.1rem; }
  .empty-mark { display:grid; width:2.4rem; height:2.4rem; flex:0 0 auto; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--accent-soft); }
  h2 { margin:0 0 .35rem; font-family:var(--font-display),sans-serif; font-size:1.12rem; font-weight:650; letter-spacing:-.02em; line-height:1.3; }
  p { margin:0; color:var(--ink-muted); line-height:1.7; }
</style>
