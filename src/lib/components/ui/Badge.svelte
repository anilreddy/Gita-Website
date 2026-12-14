<script lang="ts">
  export let tone: 'gold' | 'quiet' | 'success' = 'gold';
  export let className = '';
</script>
<span class={`badge badge--${tone} ${className}`}><slot /></span>
<style>
  .badge { display:inline-flex; align-items:center; width:max-content; border-radius:999px; padding:.3rem .65rem; font-size:.72rem; font-weight:700; letter-spacing:.04em; line-height:1.3; }
  .badge--gold { color:#58421f; background:#f0e4c8; }
  .badge--quiet { color:var(--ink-muted); background:rgba(127,127,127,.1); }
  .badge--success { color:var(--status-success-ink); background:var(--surface-status-success); }
</style>
