<script lang="ts">
  import { Menu, X, Search } from '@lucide/svelte';
  import Brand from './Brand.svelte';
  import LanguageSelector from './LanguageSelector.svelte';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import Button from '$lib/components/ui/Button.svelte';

  export let locale: Locale;
  export let currentPath = '/';
  export let isHome = false;
  let menuOpen = false;
  let menuButton: HTMLButtonElement;

  const links = [
    { key: 'nav.gita', href: '/gita' },
    { key: 'nav.wisdom', href: '/wisdom' },
    { key: 'nav.daily', href: '/daily-wisdom' },
    { key: 'nav.learn', href: '/learn' },
    { key: 'nav.assistant', href: '/assistant' },
    { key: 'nav.community', href: '/community' },
    { key: 'journey.open', href: '/my-gita' },
    { key: 'nav.about', href: '/about' },
  ] as const;

  function active(path: string): boolean {
    const current = currentPath.replace(/^\/(en|te|hi|kn|ta|ml)/, '') || '/';
    return path === '/gita' ? current === '/gita' || current.startsWith('/gita/') : current === path || current.startsWith(`${path}/`);
  }

  function closeMenu() {
    menuOpen = false;
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && menuOpen) {
      closeMenu();
      menuButton?.focus();
    }
  }
</script>

<svelte:window onkeydown={closeOnEscape} />
<header class:header--home={isHome} class="site-header">
  <div class="header-inner page-width">
    <Brand {locale} inverted={isHome} />
    <nav class="desktop-nav" aria-label={translate(locale, 'ui.primaryNavigation')}>
      {#each links as item}
        <a class="motion-interactive" class:active={active(item.href)} aria-current={active(item.href) ? 'page' : undefined} href={localizePath(locale, item.href)}>{translate(locale, item.key)}</a>
      {/each}
    </nav>
    <div class="header-tools">
      <a class="search-link motion-interactive" aria-label={translate(locale, 'nav.search')} href={localizePath(locale, '/search')}><Search size={18} /><span>{translate(locale, 'nav.search')}</span></a>
      <LanguageSelector {locale} {currentPath} dark={isHome} />
      <Button href={localizePath(locale, '/gita')} variant={isHome ? 'primary' : 'outline'} size="small" className="header-cta">
        {translate(locale, 'ui.readGita')}
      </Button>
    </div>
    <button bind:this={menuButton} class="menu-toggle motion-interactive motion-press" type="button" aria-label={translate(locale, menuOpen ? 'ui.close' : 'ui.menu')} aria-expanded={menuOpen} aria-controls="mobile-navigation" onclick={() => menuOpen = !menuOpen}>
      {#if menuOpen}<X size={21} />{:else}<Menu size={21} />{/if}
    </button>
  </div>
  {#if menuOpen}
    <nav id="mobile-navigation" class="mobile-navigation" aria-label={translate(locale, 'ui.primaryNavigation')}>
      <a class="mobile-home motion-interactive" href={localizePath(locale, '/')} onclick={closeMenu}>{translate(locale, 'nav.home')}</a>
      {#each links as item}
        <a class="motion-interactive" class:active={active(item.href)} aria-current={active(item.href) ? 'page' : undefined} href={localizePath(locale, item.href)} onclick={closeMenu}>{translate(locale, item.key)}</a>
      {/each}
      <a class="motion-interactive" href={localizePath(locale, '/search')} onclick={closeMenu}>{translate(locale, 'nav.search')}</a>
      <a class="motion-interactive" href={localizePath(locale, '/bookmarks')} onclick={closeMenu}>{translate(locale, 'nav.bookmarks')}</a>
      <a class="motion-interactive" href={localizePath(locale, '/settings')} onclick={closeMenu}>{translate(locale, 'nav.settings')}</a>
      <LanguageSelector {locale} {currentPath} dark={isHome} onSelect={closeMenu} />
      <Button href={localizePath(locale, '/gita')} variant={isHome ? 'primary' : 'outline'} className="mobile-cta" onClick={closeMenu}>{translate(locale, 'ui.readGita')}</Button>
    </nav>
  {/if}
</header>

<style>
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    border-bottom: 1px solid var(--border);
    color: var(--ink);
    background: var(--header-surface);
    -webkit-backdrop-filter: saturate(1.5) blur(18px);
    backdrop-filter: saturate(1.5) blur(18px);
  }
  .header--home { border-color: rgba(245, 239, 228, 0.13); color: var(--color-ivory); background: rgba(17, 30, 48, 0.9); }
  .header-inner { display:flex; min-height:var(--header-height); align-items:center; justify-content:space-between; gap:1.25rem; }
  .desktop-nav { display:flex; align-items:center; gap:clamp(.65rem,1.2vw,1.2rem); margin-left:auto; }
  .desktop-nav a,.search-link { position:relative; display:inline-flex; min-height:2.75rem; align-items:center; color:inherit; text-decoration:none; font-size:.82rem; font-weight:600; white-space:nowrap; opacity:.78; transition:opacity var(--motion-fast); }
  .desktop-nav a::after { position:absolute; right:0; bottom:.3rem; left:0; height:2px; border-radius:999px; content:''; background:var(--color-gold); transform:scaleX(0); transform-origin:left; transition:transform var(--motion-base) var(--motion-ease); }
  .desktop-nav a:hover,.desktop-nav a.active,.search-link:hover { opacity:1; }
  .desktop-nav a.active::after,.desktop-nav a:hover::after { transform:scaleX(1); }
  .header-tools { display:flex; align-items:center; gap:.55rem; }
  :global(.button.header-cta) { flex:0 0 auto; white-space:nowrap; }
  .search-link { gap:.35rem; }
  .menu-toggle { display:none; width:2.8rem; height:2.8rem; place-items:center; border:1px solid var(--border-strong); border-radius:50%; color:inherit; background:transparent; cursor:pointer; }
  .header--home .menu-toggle { border-color:rgba(245,239,228,.25); }
  .mobile-navigation { display:none; }
  @media (max-width:1500px) {
    .desktop-nav { gap:.75rem; }
    .desktop-nav a,.search-link { font-size:.78rem; }
    .header-tools { gap:.45rem; }
    :global(.button.header-cta) { display:none; }
    :global(.brand-line) { display:none; }
  }
  @media (max-width:1500px) {
    .desktop-nav { display:none; }
    .menu-toggle { display:grid; }
    .mobile-navigation {
      position:absolute;
      top:calc(100% + 0.45rem);
      right:max(0.75rem,calc((100vw - var(--content-width))/2));
      left:max(0.75rem,calc((100vw - var(--content-width))/2));
      display:grid;
      gap:.15rem;
      max-height:min(72svh,42rem);
      overflow-y:auto;
      border:1px solid var(--border);
      border-radius:0 0 1.25rem 1.25rem;
      padding:.6rem .85rem .85rem;
      color:var(--ink);
      background:var(--surface-raised);
      box-shadow:var(--shadow-lift);
      animation:menu-in var(--motion-fast) var(--motion-ease) both;
    }
    .header--home .mobile-navigation { border-color:rgba(245,239,228,.16); color:var(--color-ivory); background:#17263a; }
    .mobile-navigation a { display:flex; min-height:2.85rem; align-items:center; border-bottom:1px solid var(--border); padding-inline:.4rem; text-decoration:none; font-size:.94rem; font-weight:600; }
    .mobile-navigation a:hover { color:var(--accent); background:var(--surface-highlight); }
    .header--home .mobile-navigation a:hover { color:var(--color-gold); background:rgba(245,239,228,.08); }
    .mobile-navigation a.active { color:var(--accent); }
    .header--home .mobile-navigation a.active { color:var(--color-gold); }
    .mobile-navigation :global(.language-select) { justify-self:start; margin-block:.65rem; }
    .mobile-navigation :global(.button) { justify-self:start; margin-block:.25rem .2rem; }
    @keyframes menu-in { from { opacity:0; transform:translateY(-6px); } to { opacity:1; transform:translateY(0); } }
    @media (prefers-reduced-motion:reduce) { .mobile-navigation { animation:none; } }
    :global(html[data-reduced-motion='true']) .mobile-navigation { animation:none; }
  }
  @media (max-width:1150px) { .header-tools { display:none; } }
  @media (max-width:480px) { .header-inner { min-height:4.25rem; } }
  @media (prefers-reduced-transparency: reduce) {
    .site-header { -webkit-backdrop-filter:none; backdrop-filter:none; background:var(--surface-raised); }
    .header--home { background:var(--color-midnight); }
  }
</style>
