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

  const links = [
    { key: 'nav.gita', href: '/gita' },
    { key: 'nav.wisdom', href: '/wisdom' },
    { key: 'nav.daily', href: '/daily-wisdom' },
    { key: 'nav.learn', href: '/learn' },
    { key: 'nav.community', href: '/community' },
    { key: 'journey.open', href: '/my-gita' },
    { key: 'nav.about', href: '/about' },
  ] as const;

  function active(path: string): boolean {
    const current = currentPath.replace(/^\/(en|te|hi|kn|ta|ml)/, '') || '/';
    return path === '/gita' ? current === '/gita' || current.startsWith('/gita/') : current === path || current.startsWith(`${path}/`);
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') menuOpen = false;
  }
</script>

<svelte:window onkeydown={closeOnEscape} />
<header class:header--home={isHome} class="site-header">
  <div class="header-inner page-width">
    <Brand {locale} inverted={isHome} />
    <nav class="desktop-nav" aria-label={translate(locale, 'ui.primaryNavigation')}>
      {#each links as item}
        <a class:active={active(item.href)} aria-current={active(item.href) ? 'page' : undefined} href={localizePath(locale, item.href)}>{translate(locale, item.key)}</a>
      {/each}
    </nav>
    <div class="header-tools">
      <a class="search-link" aria-label={translate(locale, 'nav.search')} href={localizePath(locale, '/search')}><Search size={18} /><span>{translate(locale, 'nav.search')}</span></a>
      <LanguageSelector {locale} {currentPath} dark={isHome} />
      <Button href={localizePath(locale, '/gita')} variant={isHome ? 'primary' : 'outline'} size="small" className="header-cta">
        {translate(locale, 'ui.readGita')}
      </Button>
    </div>
    <button class="menu-toggle" type="button" aria-label={translate(locale, menuOpen ? 'ui.close' : 'ui.menu')} aria-expanded={menuOpen} aria-controls="mobile-navigation" onclick={() => menuOpen = !menuOpen}>
      {#if menuOpen}<X size={21} />{:else}<Menu size={21} />{/if}
    </button>
  </div>
  {#if menuOpen}
    <nav id="mobile-navigation" class="mobile-navigation" aria-label={translate(locale, 'ui.primaryNavigation')}>
      <a class="mobile-home" href={localizePath(locale, '/')}>{translate(locale, 'nav.home')}</a>
      {#each links as item}
        <a class:active={active(item.href)} aria-current={active(item.href) ? 'page' : undefined} href={localizePath(locale, item.href)}>{translate(locale, item.key)}</a>
      {/each}
      <a href={localizePath(locale, '/search')}>{translate(locale, 'nav.search')}</a>
      <a href={localizePath(locale, '/bookmarks')}>{translate(locale, 'nav.bookmarks')}</a>
      <a href={localizePath(locale, '/settings')}>{translate(locale, 'nav.settings')}</a>
      <LanguageSelector {locale} {currentPath} dark={isHome} />
      <Button href={localizePath(locale, '/gita')} variant={isHome ? 'primary' : 'outline'}>{translate(locale, 'ui.readGita')}</Button>
    </nav>
  {/if}
</header>

<style>
  .site-header { position:relative; z-index:30; border-bottom:1px solid var(--border); color:var(--ink); background:var(--header-surface); backdrop-filter:blur(14px); }
  .header--home { border-color:rgba(245,239,228,.12); color:var(--color-ivory); background:rgba(17,30,48,.92); }
  .header-inner { display:flex; min-height:var(--header-height); align-items:center; justify-content:space-between; gap:1.5rem; }
  .desktop-nav { display:flex; align-items:center; gap:clamp(.85rem,1.6vw,1.55rem); margin-left:auto; }
  .desktop-nav a,.search-link { position:relative; display:inline-flex; min-height:2.75rem; align-items:center; color:inherit; text-decoration:none; font-size:.86rem; font-weight:600; white-space:nowrap; opacity:.82; }
  .desktop-nav a::after { position:absolute; right:0; bottom:.3rem; left:0; height:1px; content:''; background:var(--color-gold); transform:scaleX(0); transform-origin:left; transition:transform var(--motion-base) var(--motion-ease); }
  .desktop-nav a:hover,.desktop-nav a.active,.search-link:hover { opacity:1; }
  .desktop-nav a.active::after,.desktop-nav a:hover::after { transform:scaleX(1); }
  .header-tools { display:flex; align-items:center; gap:.8rem; }
  .search-link { gap:.35rem; }
  .menu-toggle { display:none; width:2.8rem; height:2.8rem; place-items:center; border:1px solid var(--border); border-radius:50%; color:inherit; background:transparent; cursor:pointer; }
  .header--home .menu-toggle { border-color:rgba(245,239,228,.25); }
  .mobile-navigation { display:none; }
  @media (max-width:1500px) {
    .desktop-nav { gap:.85rem; }
    .desktop-nav a,.search-link { font-size:.8rem; }
    .header-tools { gap:.55rem; }
    :global(.button.header-cta) { display:none; }
    :global(.brand-line) { display:none; }
  }
  @media (max-width:1150px) {
    .desktop-nav,.header-tools { display:none; }
    .menu-toggle { display:grid; }
    .mobile-navigation { position:absolute; top:100%; right:0; left:0; display:grid; gap:.2rem; padding:.75rem max(1rem,calc((100vw - 80rem)/2)); border-bottom:1px solid var(--border); color:var(--ink); background:var(--surface-raised); box-shadow:var(--shadow-lift); animation:menu-in .18s var(--motion-ease) both; }
    .header--home .mobile-navigation { border-color:rgba(245,239,228,.12); color:var(--color-ivory); background:#17263a; }
    .mobile-navigation a { min-height:2.8rem; display:flex; align-items:center; border-bottom:1px solid var(--border); text-decoration:none; font-weight:600; }
    .mobile-navigation a.active { color:var(--accent); }
    .mobile-navigation :global(.language-select) { justify-self:start; margin-block:.6rem; }
    .mobile-navigation :global(.button) { justify-self:start; margin-block:.25rem .75rem; }
    @keyframes menu-in { from { opacity:0; transform:translateY(-8px); } to { opacity:1; transform:translateY(0); } }
  }
  @media (max-width:480px) { .header-inner { min-height:4.5rem; } }
</style>
