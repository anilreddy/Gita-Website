<script lang="ts">
  import { page } from '$app/state';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { onlineStatus, readerScale, reducedMotionPreference, setReaderScale, setReducedMotionPreference, setThemePreference, themePreference, type ReaderScale, type ThemePreference } from '$lib/stores/preferences';
  import LanguageSelector from '$lib/components/layout/LanguageSelector.svelte';
  import FontSizeControl from '$lib/components/accessibility/FontSizeControl.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  import { Moon, Sun, Monitor, Wifi, WifiOff, Download, Accessibility } from '@lucide/svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
  const themes: { value: ThemePreference; key: 'ui.themeSystem' | 'ui.themeLight' | 'ui.themeDark'; icon: typeof Monitor }[] = [
    { value: 'system', key: 'ui.themeSystem', icon: Monitor },
    { value: 'light', key: 'ui.themeLight', icon: Sun },
    { value: 'dark', key: 'ui.themeDark', icon: Moon }
  ];
  const sizes: ReaderScale[] = ['small', 'medium', 'large'];
  function themeChanged(value: ThemePreference) { setThemePreference(value); }
</script>
<Seo title={translate(locale, 'nav.settings')} description={translate(locale, 'settings.saved')} {locale} path={`/${locale}/settings`} />
<main id="main-content" class="page-surface settings-page">
  <PageHero
    className="settings-hero"
    width="page"
    eyebrow={`GITA · ${translate(locale, 'nav.settings')}`}
    title={translate(locale, 'nav.settings')}
    description={translate(locale, 'settings.saved')}
  />
  <div class="page-width settings-content">
    <section class="setting-card"><div class="setting-heading"><span class="setting-icon"><span lang="und">文</span></span><div><h2>{translate(locale, 'ui.language')}</h2><p>{translate(locale, 'home.languageBody')}</p></div></div><LanguageSelector {locale} currentPath={page.url.pathname} /></section>
    <section class="setting-card"><div class="setting-heading"><span class="setting-icon"><Sun size={18} /></span><div><h2>{translate(locale, 'ui.theme')}</h2><p>{translate(locale, 'settings.themeHint')}</p></div></div><div class="theme-options" role="radiogroup" aria-label={translate(locale, 'ui.theme')}>{#each themes as theme (theme.value)}<label class:chosen={$themePreference === theme.value}><input type="radio" name="theme" value={theme.value} checked={$themePreference === theme.value} onchange={() => themeChanged(theme.value)} /><theme.icon size={16} aria-hidden="true" />{translate(locale, theme.key)}</label>{/each}</div></section>
    <section class="setting-card font-size-card"><div class="setting-heading"><span class="setting-icon"><span aria-hidden="true">Aa</span></span><div><h2>{translate(locale, 'ui.fontSize')}</h2><p>{translate(locale, 'settings.saved')}</p></div></div><div class="reading-size-controls"><div class="size-options" role="group" aria-label={translate(locale, 'ui.fontSize')}>{#each sizes as scale}<button class:chosen={$readerScale === scale} type="button" aria-pressed={$readerScale === scale} onclick={() => setReaderScale(scale)}><span class={`size-sample size-${scale}`}>Aa</span><span class="size-label">{scale === 'small' ? 'A' : scale === 'medium' ? 'A+' : 'A++'}</span></button>{/each}</div><FontSizeControl {locale} /></div></section>
    <section class="setting-card"><div class="setting-heading"><span class="setting-icon"><Accessibility size={18} /></span><div><h2>{translate(locale, 'settings.accessibility')}</h2><p>{translate(locale, 'settings.reducedMotionHint')}</p></div></div><label class="toggle-row"><span><strong>{translate(locale, 'settings.reduceMotion')}</strong><small>{translate(locale, 'settings.reducedMotionHint')}</small></span><input type="checkbox" checked={$reducedMotionPreference} onchange={(event) => setReducedMotionPreference(event.currentTarget.checked)} /><span class="toggle-ui" aria-hidden="true"></span></label><p class="system-note">{translate(locale, 'settings.systemMotion')}</p></section>
    <section class="setting-card status-card"><div class="setting-heading"><span class="setting-icon">{#if $onlineStatus}<Wifi size={18} />{:else}<WifiOff size={18} />{/if}</span><div><h2>{translate(locale, 'settings.offlineTitle')}</h2><p>{$onlineStatus ? translate(locale, 'settings.online') : translate(locale, 'ui.offline')}</p></div></div><div class="offline-note"><Download size={17} aria-hidden="true" /><p>{translate(locale, 'ui.offlineNote')}</p></div><EmptyState compact title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} /></section>
    <p class="settings-footnote">{translate(locale, 'settings.saved')}</p>
  </div>
</main>
<style>
  .settings-page { min-height:65vh; padding-bottom:5rem; }
  .settings-content { display:grid; gap:1rem; padding-top:2.5rem; }
  .setting-card { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:1.5rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.35rem; background:var(--surface-raised); }
  .setting-heading { display:flex; align-items:flex-start; gap:.9rem; }
  .setting-icon { display:grid; width:2.5rem; height:2.5rem; flex:0 0 auto; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--accent-soft); font-size:1.1rem; }
  .setting-heading h2 { margin:0 0 .2rem; font:550 1.15rem/1.3 var(--font-display),Georgia,serif; }
  .setting-heading p { max-width:30rem; margin:0; color:var(--ink-muted); font-size:.82rem; line-height:1.55; }
  .theme-options { display:flex; flex-wrap:wrap; gap:.45rem; }
  .theme-options label { display:flex; min-height:2.65rem; align-items:center; gap:.4rem; border:1px solid var(--border); border-radius:999px; padding:.5rem .75rem; color:var(--ink-muted); font-size:.78rem; cursor:pointer; }
  .theme-options label.chosen { border-color:var(--color-bronze); color:var(--color-bronze); background:var(--accent-soft); }
  .theme-options input { position:absolute; width:1px; height:1px; opacity:0; }
  .theme-options label:focus-within { outline:3px solid var(--focus-ring); outline-offset:3px; }
  .reading-size-controls { display:flex; align-items:center; justify-content:flex-end; gap:.65rem; }
  .size-options { display:flex; align-items:center; gap:.45rem; }
  .size-options button { display:flex; width:3.4rem; height:3.2rem; flex-direction:column; align-items:center; justify-content:center; gap:.12rem; border:1px solid var(--border); border-radius:.7rem; color:var(--ink-muted); background:var(--surface); cursor:pointer; }
  .size-options button.chosen { border-color:var(--color-bronze); color:var(--color-bronze); background:var(--accent-soft); }
  .size-sample { display:block; font-weight:650; line-height:1; }.size-small { font-size:.82rem; }.size-medium { font-size:.96rem; }.size-large { font-size:1.08rem; }
  .size-label { display:block; min-height:.9rem; font-size:.72rem; font-weight:650; line-height:.9rem; white-space:nowrap; }
  .font-size-card :global(.font-control) { flex:0 0 auto; gap:.3rem; }
  .font-size-card :global(.font-control button) { width:2.35rem; height:2.35rem; }
  .setting-card :global(.language-select) { justify-self:end; }
  .setting-card :global(.font-control) { grid-column:2; justify-self:end; }
  .font-size-card { grid-template-columns:minmax(0,1fr) auto; }
  .toggle-row { display:flex; align-items:center; gap:1rem; cursor:pointer; }
  .toggle-row>span:first-child { display:grid; gap:.15rem; }
  .toggle-row strong { font-size:.85rem; }
  .toggle-row small { color:var(--ink-muted); font-size:.75rem; }
  .toggle-row input { position:absolute; width:1px; height:1px; opacity:0; }
  .toggle-ui { position:relative; width:2.8rem; height:1.55rem; flex:0 0 auto; border-radius:999px; background:#bbb; transition:background var(--motion-fast); }
  .toggle-ui::after { position:absolute; top:.2rem; left:.2rem; width:1.15rem; height:1.15rem; border-radius:50%; content:''; background:white; transition:transform var(--motion-fast); }
  .toggle-row input:checked+.toggle-ui { background:var(--color-success); }
  .toggle-row input:checked+.toggle-ui::after { transform:translateX(1.25rem); }
  .toggle-row input:focus-visible+.toggle-ui { outline:3px solid var(--focus-ring); outline-offset:3px; }
  @media (prefers-reduced-motion:reduce) { .toggle-ui,.toggle-ui::after { transition:none; } }
  :global(html[data-reduced-motion='true']) .toggle-ui,:global(html[data-reduced-motion='true']) .toggle-ui::after { transition:none; }
  .system-note { grid-column:2; margin:-.8rem 0 0; color:var(--ink-soft); font-size:.75rem; }
  .offline-note { display:flex; align-items:flex-start; gap:.6rem; color:var(--ink-muted); }
  .offline-note p { margin:0; font-size:.82rem; line-height:1.7; }
  .status-card { grid-template-columns:1fr; }
  .settings-footnote { margin:.5rem 0; color:var(--ink-soft); font-size:.8rem; text-align:center; }
  @media (max-width:680px) {
    .setting-card,.font-size-card { grid-template-columns:minmax(0,1fr); justify-items:start; }
    .setting-card :global(.language-select),.setting-card :global(.font-control) { grid-column:auto; justify-self:start; }
    .reading-size-controls { width:100%; flex-wrap:wrap; justify-content:flex-start; }
    .theme-options { display:grid; width:100%; grid-template-columns:repeat(3,minmax(0,1fr)); }
    .theme-options label { justify-content:center; min-width:0; padding-inline:.45rem; text-align:center; }
    .setting-heading>div { min-width:0; }
    .system-note { grid-column:1; margin:0; }
  }
  @media (min-width:380px) and (max-width:680px) {
    .font-size-card { grid-template-columns:minmax(0,1fr) auto; column-gap:.75rem; }
    .font-size-card .setting-heading { grid-column:1 / -1; }
  }
</style>
