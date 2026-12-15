<script lang="ts">
  export let href: string | undefined = undefined;
  export let variant: 'primary' | 'secondary' | 'quiet' | 'outline' = 'primary';
  export let size: 'small' | 'medium' | 'large' = 'medium';
  export let type: 'button' | 'submit' | 'reset' = 'button';
  export let disabled = false;
  export let ariaLabel: string | undefined = undefined;
  export let className = '';
  export let onClick: ((event: MouseEvent) => void) | undefined = undefined;
</script>

{#if href}
  <a class={`button button--${variant} button--${size} ${className}`} {href} aria-label={ariaLabel} onclick={onClick}>
    <slot />
  </a>
{:else}
  <button class={`button button--${variant} button--${size} ${className}`} {type} {disabled} aria-label={ariaLabel} onclick={onClick}>
    <slot />
  </button>
{/if}

<style>
  .button {
    display: inline-flex;
    min-height: 2.875rem;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    border: 1px solid transparent;
    border-radius: 999px;
    padding: 0.7rem 1.15rem;
    font-size: 0.9rem;
    font-weight: 650;
    line-height: 1.2;
    text-align: center;
    text-decoration: none;
    cursor: pointer;
    transition: transform var(--motion-fast) var(--motion-ease), background var(--motion-base), border-color var(--motion-base), color var(--motion-base), box-shadow var(--motion-base);
  }
  .button:active:not(:disabled) { transform: scale(0.98); }
  .button:disabled { cursor: not-allowed; opacity: 0.58; }
  .button--primary { color: var(--button-foreground); background: var(--color-gold); box-shadow: 0 2px 8px rgba(17, 30, 48, 0.1); }
  .button--primary:hover:not(:disabled) { background: #e3c57f; box-shadow: 0 5px 16px rgba(17, 30, 48, 0.16); }
  .button--secondary { border-color: var(--border); color: var(--ink); background: var(--surface-raised); }
  .button--secondary:hover:not(:disabled) { border-color: var(--border-strong); background: var(--surface-sand); }
  .button--quiet { color: inherit; background: transparent; }
  .button--quiet:hover:not(:disabled) { background: var(--surface-sand); }
  .button--outline { border-color: var(--border-strong); color: var(--ink); background: transparent; }
  .button--outline:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); background: var(--surface-highlight); }
  .button--small { min-height: 2.625rem; padding: 0.55rem 0.9rem; font-size: 0.86rem; }
  .button--large { min-height: 3.25rem; padding: 0.88rem 1.4rem; font-size: 0.96rem; }
  @media (hover: hover) {
    .button:hover:not(:disabled) { transform: translateY(-1px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .button:active:not(:disabled), .button:hover:not(:disabled) { transform: none; }
  }
</style>
