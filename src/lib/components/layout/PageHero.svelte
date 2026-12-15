<script lang="ts">
  export let eyebrow: string;
  export let title: string;
  export let description: string | undefined = undefined;
  export let width: 'page' | 'reading' = 'page';
  export let tone: 'surface' | 'ink' = 'surface';
  export let className = '';
  export let headingId = 'page-title';
  export let titleLanguage: string | undefined = undefined;
</script>

<section class={`page-hero page-hero--${tone} ${className}`} aria-labelledby={headingId}>
  <div class={`${width === 'reading' ? 'reading-width' : 'page-width'} page-hero__inner`}>
    {#if $$slots.leading}<div class="page-hero__leading"><slot name="leading" /></div>{/if}
    <p class="page-hero__eyebrow">{eyebrow}</p>
    <h1 id={headingId} lang={titleLanguage}>{title}</h1>
    {#if description}<p class="page-hero__description">{description}</p>{/if}
    {#if $$slots.default}<div class="page-hero__extras"><slot /></div>{/if}
  </div>
</section>

<style>
  .page-hero {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-bottom: 1px solid var(--border);
    background: radial-gradient(ellipse at 88% 16%, var(--surface-hero-glow), transparent 25rem), var(--surface-hero);
  }
  .page-hero__inner {
    position: relative;
    padding-block: clamp(3.5rem, 7vw, 5.6rem) clamp(2.8rem, 5vw, 3.8rem);
  }
  .page-hero__leading { margin: 0 0 1.15rem; }
  :global(.page-hero__breadcrumb) { display:flex; flex-wrap:wrap; align-items:center; gap:.6rem; color:var(--ink-soft); font-size:.82rem; line-height:1.5; }
  :global(.page-hero__breadcrumb a) { color:var(--color-bronze); text-decoration:none; text-underline-offset:.18em; }
  :global(.page-hero__breadcrumb a:hover) { text-decoration:underline; }
  :global(.page-hero__breadcrumb [aria-current="page"]) { color:var(--ink-muted); overflow-wrap:anywhere; }
  .page-hero__eyebrow {
    margin: 0 0 0.8rem;
    color: var(--accent);
    font-size: 0.76rem;
    font-weight: 720;
    letter-spacing: 0.14em;
    line-height: 1.4;
    text-transform: uppercase;
  }
  h1 {
    max-width: 58rem;
    margin: 0;
    color: var(--ink);
    font-family: var(--font-display), -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: clamp(2.7rem, 6.1vw, 5rem);
    font-weight: 670;
    letter-spacing: -0.065em;
    line-height: 1.01;
    text-wrap: balance;
  }
  .page-hero__description {
    max-width: 46rem;
    margin: 1.1rem 0 0;
    color: var(--ink-muted);
    font-size: clamp(1rem, 1.6vw, 1.125rem);
    line-height: 1.75;
    text-wrap: pretty;
  }
  .page-hero__extras {
    display: grid;
    justify-items: start;
    gap: 1rem;
    max-width: 56rem;
    margin-top: 1.5rem;
  }
  .page-hero--ink {
    color: var(--color-ivory);
    background: radial-gradient(ellipse at 88% 16%, rgba(215, 180, 106, 0.13), transparent 28rem), var(--color-midnight);
  }
  .page-hero--ink .page-hero__eyebrow { color: var(--color-gold); }
  .page-hero--ink h1 { color: var(--color-ivory); }
  .page-hero--ink .page-hero__description { color: rgba(245, 239, 228, 0.78); }
  @media (max-width: 767px) {
    .page-hero__inner { padding-block: 3.25rem 2.7rem; }
    .page-hero__eyebrow { margin-bottom: 0.65rem; }
    h1 { font-size: clamp(2.45rem, 10vw, 3.7rem); }
    .page-hero__description { margin-top: 0.9rem; }
    .page-hero__extras { margin-top: 1.2rem; }
  }
</style>
