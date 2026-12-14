<script lang="ts">
  import type { PageData } from './$types';
  import { translate } from '$lib/i18n/messages';
  import { LOCALE_NATIVE_NAMES, localizePath, type Locale } from '$lib/types/locale';
  import { chapters } from '$lib/data/chapters';
  import Button from '$lib/components/ui/Button.svelte';
  import ChapterGrid from '$lib/components/chapters/ChapterGrid.svelte';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import DailyWisdom from '$lib/components/wisdom/DailyWisdom.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';

  export let data: PageData;
  $: locale = data.locale as Locale;
  const chapterPreview = chapters.slice(0, 6);
  $: categoryPreview = data.wisdomCategories.slice(0, 6);
</script>

<Seo title={translate(locale, 'nav.home')} description={translate(locale, 'home.subtitle')} {locale} path={`/${locale}`} />

<main id="main-content">
  <section class="home-hero" aria-labelledby="hero-title">
    <picture class="hero-art-frame"><source srcset="/images/krishna-arjuna-hero.webp" type="image/webp" /><img class="hero-art" src="/images/krishna-arjuna-hero.png" alt="Original Indian miniature-inspired painting of Krishna guiding Arjuna on a golden chariot at dawn" fetchpriority="high" /></picture>
    <div class="hero-wash" aria-hidden="true"></div>
    <div class="hero-grain" aria-hidden="true"></div>
    <div class="page-width hero-content">
      <div class="hero-copy">
        <div class="hero-kicker"><span class="kicker-line"></span><p>{translate(locale, 'home.kicker')}</p></div>
        <h1 id="hero-title">{translate(locale, 'home.title')}</h1>
        <p class="hero-description">{translate(locale, 'home.subtitle')}</p>
        <div class="hero-actions">
          <Button href={localizePath(locale, '/gita')} variant="primary" size="large">{translate(locale, 'home.readCta')} <span aria-hidden="true">↗</span></Button>
          <Button href={localizePath(locale, '/wisdom')} variant="outline" size="large" className="hero-secondary">{translate(locale, 'home.wisdomCta')}</Button>
        </div>
        <div class="hero-footnote"><span class="footnote-mark" aria-hidden="true">✦</span><span>{translate(locale, 'brand.tagline')}</span></div>
      </div>
      <div class="art-caption"><span>Śrī Kṛṣṇa · Arjuna</span><span class="caption-rule"></span><span>Kurukṣetra</span></div>
    </div>
    <div class="hero-scroll" aria-hidden="true"><span></span></div>
  </section>

  <section class="intro-section page-section" aria-labelledby="intro-title">
    <div class="page-width intro-layout">
      <div class="intro-ornament" aria-hidden="true"><span></span><b>ॐ</b><span></span></div>
      <div class="intro-copy">
        <p class="eyebrow">GITA · THE WISDOM OF KRISHNA</p>
        <h2 id="intro-title" class="section-heading">{translate(locale, 'home.introTitle')}</h2>
        <p class="section-copy">{translate(locale, 'home.introBody')}</p>
      </div>
      <div class="intro-stats" aria-label={translate(locale, 'ui.gitaAtGlance')}>
        <div><strong>18</strong><span>{translate(locale, 'ui.chapters')}</span></div>
        <div><strong>700</strong><span>{translate(locale, 'ui.verses')}</span></div>
        <div><strong>6</strong><span>{translate(locale, 'ui.language')}</span></div>
      </div>
    </div>
  </section>

  <section class="chapters-section page-section" aria-labelledby="chapters-title">
    <div class="page-width">
      <div class="section-head">
        <div><p class="eyebrow">THE BOOK · 18 CHAPTERS</p><h2 id="chapters-title" class="section-heading">{translate(locale, 'home.chaptersTitle')}</h2><p class="section-copy">{translate(locale, 'home.chaptersBody')}</p></div>
        <Button href={localizePath(locale, '/gita')} variant="outline">{translate(locale, 'ui.exploreAll')} <span aria-hidden="true">↗</span></Button>
      </div>
      <ChapterGrid chapters={chapterPreview} {locale} compact />
      <div class="chapter-progression" role="group" aria-label={translate(locale, 'ui.chapterNavigation')}>
        {#each chapters as chapter (chapter.number)}<a href={localizePath(locale, `/gita/chapter-${chapter.number}`)} aria-label={`${String(chapter.number).padStart(2, '0')} · ${translate(locale, 'ui.chapter')} ${chapter.number}`} title={`${translate(locale, 'ui.chapter')} ${chapter.number}`} class:previewed={chapter.number <= 6}>{String(chapter.number).padStart(2, '0')}</a>{/each}
      </div>
    </div>
  </section>

  <section class="daily-section page-section" aria-labelledby="daily-section-title">
    <div class="page-width daily-layout">
      <div class="daily-intro"><p class="eyebrow">A SMALL, STEADY PRACTICE</p><h2 id="daily-section-title" class="section-heading">{translate(locale, 'home.dailyTitle')}</h2><p class="section-copy">{translate(locale, 'home.dailyBody')}</p><a class="text-link" href={localizePath(locale, '/daily-wisdom')}>{translate(locale, 'nav.daily')} <span aria-hidden="true">↗</span></a></div>
      <DailyWisdom {locale} selection={data.dailyWisdom} />
    </div>
  </section>

  <section class="wisdom-section page-section" aria-labelledby="wisdom-title">
    <div class="page-width">
      <div class="section-head">
        <div><p class="eyebrow">{translate(locale, 'nav.wisdom')}</p><h2 id="wisdom-title" class="section-heading">{translate(locale, 'home.topicsTitle')}</h2><p class="section-copy">{translate(locale, 'home.topicsBody')}</p></div>
        <Button href={localizePath(locale, '/wisdom')} variant="outline">{translate(locale, 'ui.viewAll')} <span aria-hidden="true">↗</span></Button>
      </div>
      <WisdomCategoryGrid categories={categoryPreview} {locale} />
    </div>
  </section>

  <section class="journey-section page-section" aria-labelledby="journey-title">
    <div class="page-width journey-layout">
      <div class="journey-copy"><p class="eyebrow">READ · REFLECT · RETURN</p><h2 id="journey-title" class="section-heading">{translate(locale, 'home.journeyTitle')}</h2><p class="section-copy">{translate(locale, 'home.journeyBody')}</p><Button href={localizePath(locale, '/learn')} variant="primary">{translate(locale, 'nav.learn')} <span aria-hidden="true">↗</span></Button></div>
      <div class="journey-steps">
        <a href={localizePath(locale, '/gita')}><span>01</span><div><strong>{translate(locale, 'ui.exploreAll')}</strong><small>{translate(locale, 'home.chaptersBody')}</small></div><b aria-hidden="true">↗</b></a>
        <a href={localizePath(locale, '/search')}><span>02</span><div><strong>{translate(locale, 'nav.search')}</strong><small>{translate(locale, 'search.placeholder')}</small></div><b aria-hidden="true">↗</b></a>
        <a href={localizePath(locale, '/bookmarks')}><span>03</span><div><strong>{translate(locale, 'nav.bookmarks')}</strong><small>{translate(locale, 'bookmarks.emptyBody')}</small></div><b aria-hidden="true">↗</b></a>
      </div>
    </div>
  </section>

  <section class="language-section page-section" aria-labelledby="language-title">
    <div class="page-width language-layout">
      <div><p class="eyebrow">SIX LANGUAGE PATHS</p><h2 id="language-title" class="section-heading">{translate(locale, 'home.languageTitle')}</h2><p class="section-copy">{translate(locale, 'home.languageBody')}</p></div>
      <div class="language-list" role="group" aria-label={translate(locale, 'ui.availableLanguages')}>
        {#each Object.entries(LOCALE_NATIVE_NAMES) as [code, nativeName]}
          <a href={localizePath(code as Locale, '/')} lang={code} class:current={code === locale}><span>{nativeName}</span><span aria-hidden="true">↗</span></a>
        {/each}
      </div>
    </div>
  </section>

  <section class="about-strip page-section" aria-labelledby="about-title">
    <div class="page-width about-layout"><span class="about-emblem" aria-hidden="true">✦</span><div><p class="eyebrow">AN INDEPENDENT LEARNING SPACE</p><h2 id="about-title" class="section-heading">{translate(locale, 'home.aboutTitle')}</h2><p class="section-copy">{translate(locale, 'home.aboutBody')}</p></div><a class="text-link" href={localizePath(locale, '/about')}>{translate(locale, 'nav.about')} <span aria-hidden="true">↗</span></a></div>
    <div class="page-width publication-note"><span aria-hidden="true">i</span><p>{translate(locale, 'home.notice')}</p></div>
  </section>
</main>

<style>
  .home-hero { position:relative; display:flex; min-height:min(780px,calc(100svh - var(--header-height))); align-items:center; overflow:hidden; isolation:isolate; color:var(--color-ivory); background:var(--color-midnight); }
  .hero-art-frame { position:absolute; z-index:-3; inset:0; display:block; }
  .hero-art { width:100%; height:100%; object-fit:cover; object-position:center 52%; }
  .hero-wash { position:absolute; z-index:-2; inset:0; background:linear-gradient(90deg,#111e30 0%,rgba(17,30,48,.96) 31%,rgba(17,30,48,.74) 49%,rgba(17,30,48,.12) 82%),linear-gradient(0deg,rgba(17,30,48,.82) 0%,transparent 31%); }
  .hero-grain { position:absolute; z-index:-1; inset:0; pointer-events:none; opacity:.15; background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.12'/%3E%3C/svg%3E"); mix-blend-mode:soft-light; }
  .hero-content { position:relative; display:grid; min-height:inherit; grid-template-columns:minmax(0,1fr) minmax(15rem,.72fr); align-items:center; padding-block:4.5rem 5rem; }
  .hero-copy { max-width:47rem; padding:1.5rem 0; animation:hero-enter .75s var(--motion-ease) both; }
  .hero-kicker { display:flex; align-items:center; gap:.8rem; color:var(--color-gold); }
  .hero-kicker p { margin:0; font-size:.78rem; font-weight:700; letter-spacing:.15em; text-transform:uppercase; }
  .kicker-line { width:2.4rem; height:1px; background:var(--color-gold); }
  h1 { max-width:50rem; margin:1.45rem 0 1.3rem; font:500 clamp(3.15rem,6vw,4.75rem)/1.04 var(--font-display),Georgia,serif; letter-spacing:-.045em; text-wrap:balance; }
  .hero-description { max-width:39rem; margin:0; color:rgba(245,239,228,.78); font-size:clamp(1rem,1.5vw,1.15rem); line-height:1.8; }
  .hero-actions { display:flex; flex-wrap:wrap; gap:.8rem; margin-top:2rem; }
  :global(.hero-secondary) { color:var(--color-ivory)!important; border-color:rgba(245,239,228,.43)!important; }
  :global(.hero-secondary:hover) { background:rgba(245,239,228,.1)!important; }
  .hero-footnote { display:flex; align-items:center; gap:.55rem; margin-top:2.6rem; color:rgba(245,239,228,.62); font-size:.78rem; letter-spacing:.03em; }
  .footnote-mark { color:var(--color-gold); }
  .art-caption { display:flex; align-items:center; justify-self:end; align-self:end; gap:.7rem; margin:0 1rem .5rem 0; color:rgba(245,239,228,.74); font:italic .8rem/1.4 var(--font-display),Georgia,serif; text-shadow:0 2px 8px #111e30; }
  .caption-rule { width:2.5rem; height:1px; background:var(--color-gold); }
  .hero-scroll { position:absolute; bottom:1.8rem; left:50%; display:grid; width:1.5rem; height:2.45rem; place-items:start center; border:1px solid rgba(245,239,228,.35); border-radius:999px; padding-top:.42rem; }
  .hero-scroll span { width:3px; height:6px; border-radius:999px; background:var(--color-gold); animation:scroll-dot 1.5s ease-in-out infinite; }
  @keyframes hero-enter { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
  @keyframes scroll-dot { 50% { transform:translateY(8px); opacity:.35; } }
  .intro-section { position:relative; overflow:hidden; background:var(--surface-parchment); }
  .intro-layout { display:grid; grid-template-columns:5rem minmax(0,1.25fr) minmax(15rem,.7fr); align-items:center; gap:2rem; }
  .intro-ornament { display:grid; justify-items:center; gap:.65rem; color:var(--color-bronze); font-size:1.4rem; }
  .intro-ornament span { width:1px; height:3rem; background:rgba(118,83,60,.3); }
  .intro-copy .eyebrow { margin:0 0 1rem; }
  .intro-copy .section-copy { margin:1rem 0 0; }
  .intro-stats { display:grid; grid-template-columns:1fr; border-left:1px solid var(--border-strong); padding-left:2rem; }
  .intro-stats div { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; border-bottom:1px solid var(--border); padding:.7rem 0; }
  .intro-stats div:last-child { border-bottom:0; }
  .intro-stats strong { color:var(--color-bronze); font:500 2rem/1 var(--font-display),Georgia,serif; }
  .intro-stats span { color:var(--ink-muted); font-size:.82rem; }
  .chapters-section { background:var(--surface-raised); }
  .section-head { display:flex; align-items:end; justify-content:space-between; gap:2rem; margin-bottom:2.3rem; }
  .section-head .eyebrow { margin:0 0 .8rem; }
  .section-head .section-copy { margin:.85rem 0 0; }
  .chapter-progression { display:grid; grid-template-columns:repeat(18,minmax(0,1fr)); gap:.45rem; margin-top:1.2rem; }
  .chapter-progression a { display:grid; min-height:2.35rem; place-items:center; border:1px solid var(--border); border-radius:.55rem; color:var(--ink-soft); background:var(--surface-raised); font-size:.7rem; text-decoration:none; transition:background var(--motion-fast),color var(--motion-fast),border-color var(--motion-fast); }
  .chapter-progression a:hover,.chapter-progression a.previewed { border-color:var(--color-bronze); color:var(--accent); background:var(--surface-highlight); }
  .daily-section { color:#f5efe4; background:var(--color-midnight); }
  .daily-layout { display:grid; grid-template-columns:minmax(13rem,.65fr) minmax(0,1.35fr); align-items:center; gap:3rem; }
  .daily-intro .eyebrow { color:var(--color-gold); }
  .daily-intro .section-copy { color:rgba(245,239,228,.69); }
  .text-link { display:inline-flex; align-items:center; gap:.4rem; margin-top:1.3rem; color:var(--color-bronze); font-size:.9rem; font-weight:700; text-decoration:none; }
  .daily-intro .text-link { color:var(--color-gold); }
  .wisdom-section { background:var(--surface-parchment); }
  .journey-section { background:var(--surface-sand); }
  .journey-layout { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1fr); align-items:center; gap:clamp(2rem,7vw,7rem); }
  .journey-copy .section-copy { margin:1rem 0 1.5rem; }
  .journey-steps { display:grid; border-top:1px solid var(--border-strong); }
  .journey-steps a { display:grid; grid-template-columns:2.5rem 1fr auto; align-items:center; gap:1rem; border-bottom:1px solid var(--border-strong); padding:1.15rem .3rem; color:inherit; text-decoration:none; transition:padding var(--motion-base),background var(--motion-base); }
  .journey-steps a:hover { padding-inline:.75rem; background:var(--surface-highlight); }
  .journey-steps a>span { color:var(--color-bronze); font:500 1.3rem/1 var(--font-display),Georgia,serif; }
  .journey-steps div { display:grid; gap:.2rem; }
  .journey-steps strong { font:550 1.1rem/1.3 var(--font-display),Georgia,serif; }
  .journey-steps small { color:var(--ink-muted); font-size:.8rem; line-height:1.5; }
  .journey-steps b { color:var(--color-bronze); font-size:1.1rem; font-weight:400; }
  .language-section { background:var(--surface-raised); }
  .language-layout { display:grid; grid-template-columns:minmax(0,.9fr) minmax(0,1fr); align-items:center; gap:clamp(2rem,7vw,7rem); }
  .language-layout .section-copy { margin-top:1rem; }
  .language-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.65rem; }
  .language-list a { display:flex; min-height:3.6rem; align-items:center; justify-content:space-between; gap:.6rem; border:1px solid var(--border); border-radius:.75rem; padding:.75rem .9rem; color:var(--ink); background:var(--surface-raised); text-decoration:none; transition:border-color var(--motion-base),background var(--motion-base); }
  .language-list a:hover,.language-list a.current { border-color:var(--color-bronze); background:var(--surface-highlight); }
  .language-list a span:last-child { color:var(--color-bronze); }
  .about-strip { background:var(--surface-parchment); }
  .about-layout { display:grid; grid-template-columns:4rem minmax(0,1fr) auto; align-items:center; gap:1.5rem; }
  .about-emblem { display:grid; width:3.5rem; height:3.5rem; place-items:center; border:1px solid rgba(118,83,60,.3); border-radius:50%; color:var(--color-bronze); font-size:1.5rem; }
  .about-layout .eyebrow { margin:0 0 .6rem; }
  .about-layout .section-copy { margin:.8rem 0 0; }
  .publication-note { display:flex; align-items:flex-start; gap:.8rem; margin-top:3.2rem; border-top:1px solid var(--border); padding-top:1.2rem; color:var(--ink-soft); }
  .publication-note span { display:grid; width:1.3rem; height:1.3rem; flex:0 0 auto; place-items:center; border:1px solid var(--border-strong); border-radius:50%; font-family:var(--font-display),Georgia,serif; font-size:.78rem; }
  .publication-note p { margin:0; font-size:.82rem; line-height:1.7; }
  @media (min-width:1600px) { .home-hero { min-height:820px; } }
  @media (max-width:900px) { .hero-content { grid-template-columns:1fr .45fr; } .intro-layout { grid-template-columns:3rem minmax(0,1fr) minmax(12rem,.6fr); gap:1.3rem; } .daily-layout { grid-template-columns:1fr; gap:1.6rem; } .journey-layout,.language-layout { gap:3rem; } }
  @media (max-width:720px) {
    .home-hero { min-height:650px; min-height:min(760px,calc(100svh - 4.5rem)); align-items:stretch; }
    .hero-art { object-position:64% center; }
    .hero-wash { background:linear-gradient(90deg,rgba(17,30,48,.95),rgba(17,30,48,.72) 58%,rgba(17,30,48,.36)),linear-gradient(0deg,rgba(17,30,48,.84),transparent 55%); }
    .hero-content { grid-template-columns:1fr; align-content:center; padding-block:3rem 4.5rem; }
    .hero-copy { max-width:40rem; }
    h1 { max-width:38rem; font-size:clamp(2.55rem,10.5vw,3.35rem); }
    .art-caption { position:absolute; right:0; bottom:2rem; margin:0; font-size:.68rem; }
    .hero-scroll { display:none; }
    .intro-layout { grid-template-columns:2rem 1fr; align-items:start; }
    .intro-stats { grid-column:2; grid-template-columns:repeat(3,1fr); border-left:0; border-top:1px solid var(--border-strong); padding:1rem 0 0; }
    .intro-stats div { flex-direction:column; align-items:flex-start; border:0; padding:.35rem; }
    .intro-stats strong { font-size:1.7rem; }
    .section-head { align-items:flex-start; flex-direction:column; }
    .section-head :global(.button) { align-self:flex-start; }
    .chapter-progression { grid-template-columns:repeat(9,minmax(0,1fr)); }
    .journey-layout,.language-layout { grid-template-columns:1fr; gap:2rem; }
    .about-layout { grid-template-columns:3rem 1fr; gap:1rem; }
    .about-emblem { width:2.7rem; height:2.7rem; }
    .about-layout>.text-link { grid-column:2; margin-top:0; }
  }
  @media (max-width:430px) {
    .hero-actions { align-items:stretch; flex-direction:column; }
    .hero-actions :global(.button) { width:100%; }
    .hero-footnote { margin-top:1.8rem; }
    .chapter-progression { gap:.3rem; }
    .chapter-progression a { min-height:2rem; font-size:.63rem; }
    .language-list { grid-template-columns:1fr; }
  }
  @media (prefers-reduced-motion:reduce) { .hero-copy,.hero-scroll span { animation:none; } }
</style>
