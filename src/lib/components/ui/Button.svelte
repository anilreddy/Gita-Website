<script lang="ts">
  export let href: string | undefined = undefined;
  export let variant: 'primary' | 'secondary' | 'quiet' | 'outline' = 'primary';
  export let size: 'small' | 'medium' | 'large' = 'medium';
  export let type: 'button' | 'submit' | 'reset' = 'button';
  export let disabled = false;
  export let ariaLabel: string | undefined = undefined;
  export let className = '';
</script>

{#if href}
  <a class={`button button--${variant} button--${size} ${className}`} {href} aria-label={ariaLabel}>
    <slot />
  </a>
{:else}
  <button class={`button button--${variant} button--${size} ${className}`} {type} {disabled} aria-label={ariaLabel}>
    <slot />
  </button>
{/if}

<style>
  .button { display:inline-flex; min-height:2.875rem; align-items:center; justify-content:center; gap:.55rem; border:1px solid transparent; border-radius:999px; padding:.72rem 1.2rem; font-weight:650; line-height:1.2; text-align:center; text-decoration:none; cursor:pointer; transition:transform var(--motion-base) var(--motion-ease),background var(--motion-base),border-color var(--motion-base),color var(--motion-base),box-shadow var(--motion-base); }
  .button:hover:not(:disabled) { transform:translateY(-2px); }
  .button:disabled { cursor:not-allowed; opacity:.6; }
  .button--primary { color:#172233; background:var(--color-gold); box-shadow:0 8px 24px rgba(215,180,106,.2); }
  .button--primary:hover:not(:disabled) { background:#e3c57f; box-shadow:0 12px 30px rgba(215,180,106,.28); }
  .button--secondary { color:var(--color-midnight); background:var(--color-ivory); }
  .button--quiet { color:inherit; background:transparent; }
  .button--quiet:hover:not(:disabled) { background:rgba(127,127,127,.12); }
  .button--outline { color:inherit; border-color:currentColor; background:transparent; }
  .button--outline:hover:not(:disabled) { background:rgba(127,127,127,.1); }
  .button--small { min-height:2.5rem; padding:.58rem .95rem; font-size:.9rem; }
  .button--large { min-height:3.25rem; padding:.95rem 1.5rem; }
</style>
