<script lang="ts">
  import { ArrowUpRight } from '@lucide/svelte';
  import Brand from './Brand.svelte';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
</script>
<footer class="site-footer">
  <div class="page-width footer-top">
    <div class="footer-brand"><Brand {locale} inverted /><p>{translate(locale, 'brand.tagline')}</p><p class="footer-note">{translate(locale, 'home.aboutBody')}</p></div>
    <div class="footer-links">
      <div><h2>{translate(locale, 'nav.gita')}</h2><a href={localizePath(locale, '/gita')}>{translate(locale, 'ui.exploreAll')} <ArrowUpRight size={14} /></a><a href={localizePath(locale, '/learn')}>{translate(locale, 'nav.learn')}</a></div>
      <div><h2>{translate(locale, 'nav.community')}</h2><a href={localizePath(locale, '/community')}>{translate(locale, 'nav.community')} <ArrowUpRight size={14} /></a></div>
      <div><h2>{translate(locale, 'nav.wisdom')}</h2><a href={localizePath(locale, '/wisdom')}>{translate(locale, 'ui.explore')}</a><a href={localizePath(locale, '/daily-wisdom')}>{translate(locale, 'nav.daily')}</a></div>
      <div><h2>{translate(locale, 'nav.about')}</h2><a href={localizePath(locale, '/about')}>{translate(locale, 'ui.sourceMethodology')}</a><a href={localizePath(locale, '/settings')}>{translate(locale, 'nav.settings')}</a></div>
    </div>
  </div>
  <div class="page-width footer-bottom"><span>© {new Date().getFullYear()} GITA · The Wisdom of Krishna</span><span>{translate(locale, 'brand.tagline')}</span></div>
</footer>
<style>
  .site-footer { padding:4rem 0 6.25rem; color:var(--color-ivory); background:var(--color-midnight); }
  .footer-top { display:grid; grid-template-columns:minmax(15rem,.85fr) 1.5fr; gap:clamp(2rem,5vw,4rem); padding-bottom:3rem; }
  .footer-brand p { max-width:19rem; color:rgba(245,239,228,.75); font-size:.9rem; }
  .footer-brand .footer-note { color:rgba(245,239,228,.58); font-size:.82rem; line-height:1.7; }
  .footer-links { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:1.25rem; }
  h2 { margin:0 0 .85rem; color:var(--color-gold); font-size:.72rem; font-weight:700; letter-spacing:.12em; text-transform:uppercase; }
  .footer-links a { display:flex; width:max-content; max-width:100%; min-height:2.25rem; align-items:center; gap:.2rem; color:rgba(245,239,228,.8); font-size:.86rem; text-decoration:none; transition:color var(--motion-fast); }
  .footer-links a:hover { color:#fff; text-decoration:underline; text-underline-offset:.2em; }
  .footer-bottom { display:flex; justify-content:space-between; gap:1rem; border-top:1px solid rgba(245,239,228,.16); padding-top:1.15rem; color:rgba(245,239,228,.62); font-size:.78rem; }
  @media (max-width:900px) { .footer-top { grid-template-columns:1fr; gap:2.5rem; } .footer-links { grid-template-columns:repeat(4,minmax(0,1fr)); } }
  @media (max-width:680px) { .footer-links { grid-template-columns:repeat(2,minmax(0,1fr)); row-gap:1rem; } }
  @media (max-width:480px) { .site-footer { padding-bottom:4.75rem; } .footer-bottom { flex-direction:column; } .footer-links { gap:1rem; } }
</style>
