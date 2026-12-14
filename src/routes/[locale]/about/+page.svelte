<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { chapters } from '$lib/data/chapters';
  import ChapterGrid from '$lib/components/chapters/ChapterGrid.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'about.title')} description={translate(locale, 'about.body')} {locale} path={`/${locale}/about`} />
<main id="main-content" class="page-surface about-page">
  <section class="about-hero"><div class="page-width"><p class="eyebrow">GITA · {translate(locale, 'nav.about')}</p><h1>{translate(locale, 'about.title')}</h1><p>{translate(locale, 'about.body')}</p></div></section>
  {#if locale === 'en'}
    <div class="reading-width about-content">
      <section><p class="eyebrow">CONTEXT</p><h2>The dialogue within the Mahabharata</h2><p>The Bhagavad Gita is a dialogue presented within the Mahabharata, in the Bhishma Parva. Its narrative setting is Kurukshetra, where Arjuna pauses before battle and turns to Krishna, his charioteer, for guidance. This describes the text’s literary setting; it does not claim a particular date of composition or settle historical questions.</p></section>
      <section><p class="eyebrow">THE CONVERSATION</p><h2>Krishna and Arjuna</h2><p>In the narrative, Arjuna faces a moral crisis about taking part in a conflict involving people he knows and respects. Krishna responds as a guide, and their conversation ranges across action, knowledge, devotion, discipline, and liberation. Readers and traditions interpret these teachings in different ways.</p></section>
      <section><p class="eyebrow">THREE OF MANY LENSES</p><h2>Karma Yoga · Bhakti Yoga · Jñāna Yoga</h2><div class="yoga-grid"><article><h3>Karma Yoga</h3><p>A path concerned with action, responsibility, and the way one approaches work.</p></article><article><h3>Bhakti Yoga</h3><p>A path of devotion and a relationship with the divine.</p></article><article><h3>Jñāna Yoga</h3><p>A path that emphasizes knowledge, inquiry, and discernment.</p></article></div><p class="caveat">These are useful entry points, not mutually exclusive categories or a complete account of every commentary tradition.</p></section>
      <section><p class="eyebrow">THE TEXT</p><h2>Eighteen chapters</h2><p>The Gita is commonly presented as 18 chapters and 700 verses. Verse numbering and readings can vary across editions; this site will identify the source edition used for each published text.</p><ChapterGrid chapters={chapters} {locale} compact /></section>
      <section class="method-section"><p class="eyebrow">EDITORIAL COMMITMENT</p><h2>{translate(locale, 'ui.sourceMethodology')}</h2><ul><li>Original Sanskrit, transliteration, translation, commentary, and editorial explanation are kept distinct.</li><li>Every published translation will identify its source and attribution; no translation is presented as the only interpretation.</li><li>Scripture is not automatically translated. A language edition appears only after language-specific review.</li><li>References without reviewed source text remain visible as references, not as quotations.</li><li>At this launch stage, no verse text or translation has been approved for publication.</li></ul></section>
      <section class="creator-section" aria-labelledby="creator-title">
        <div class="creator-mark" aria-hidden="true">AR</div>
        <div class="creator-copy">
          <p class="eyebrow">ABOUT THE CREATOR</p>
          <h2 id="creator-title">Anil Reddy</h2>
          <p class="creator-role">Senior Software Development Engineer in Test · Independent Builder</p>
          <p>I work in software quality engineering, building automation frameworks and reliable software experiences. I created GITA as an independent project to make the timeless teachings of the Bhagavad Gita easier to explore through a thoughtful, multilingual, and accessible digital experience.</p>
          <p>The project brings together my interest in technology, careful content practices, and the belief that meaningful knowledge should be approachable to everyone. Its focus is on clear source attribution, editorial review, and respect for the many traditions through which the Gita is studied and understood.</p>
          <a class="creator-link" href="https://my-website.ganilreddy.workers.dev" target="_blank" rel="noopener noreferrer" aria-label="Visit Anil Reddy’s personal website (opens in a new tab)">Visit my personal website <span aria-hidden="true">↗</span></a>
        </div>
      </section>
    </div>
  {:else}
    <div class="reading-width about-content localized-empty"><EmptyState title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} /><h2>{translate(locale, 'ui.chapters')}</h2><ChapterGrid chapters={chapters} {locale} compact /></div>
  {/if}
</main>
<style>
  .about-page { min-height:65vh; padding-bottom:5rem; }
  .about-hero { padding:clamp(4rem,8vw,6.5rem) 0 3.5rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .eyebrow { color:var(--color-gold); }
  h1 { max-width:46rem; margin:.65rem 0 .8rem; font:500 clamp(2.5rem,5vw,4rem)/1.08 var(--font-display),Georgia,serif; letter-spacing:-.04em; }
  .about-hero p:last-child { max-width:48rem; color:rgba(245,239,228,.76); font-size:1.05rem; line-height:1.75; }
  .about-content { display:grid; gap:3rem; padding-top:3.5rem; }
  .about-content section { display:grid; gap:.7rem; }
  .about-content .eyebrow { margin:0; color:var(--color-bronze); }
  h2 { margin:0; font:500 clamp(1.55rem,3vw,2rem)/1.2 var(--font-display),Georgia,serif; }
  .about-content section>p:not(.eyebrow) { margin:0; color:var(--ink-muted); line-height:1.85; }
  .yoga-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.8rem; }
  .yoga-grid article { border:1px solid var(--border); border-radius:var(--radius-md); padding:1rem; background:var(--surface-raised); }
  h3 { margin:0 0 .4rem; color:var(--color-bronze); font:550 1.1rem/1.3 var(--font-display),Georgia,serif; }
  .yoga-grid p { margin:0; color:var(--ink-muted); font-size:.88rem; line-height:1.65; }
  .caveat { border-left:2px solid var(--color-gold); padding-left:.8rem; font-size:.86rem; }
  .method-section { border:1px solid var(--border); border-radius:var(--radius-card); padding:1.5rem; background:var(--surface-inset); }
  .method-section ul { display:grid; gap:.65rem; margin:.6rem 0 0; padding-left:1.25rem; color:var(--ink-muted); line-height:1.7; }
  .creator-section { display:grid; grid-template-columns:5rem minmax(0,1fr); align-items:start; gap:1.5rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:clamp(1.25rem,4vw,2.25rem); background:linear-gradient(135deg,var(--surface-raised),var(--surface-inset)); }
  .creator-mark { display:grid; width:4.5rem; aspect-ratio:1; place-items:center; border:1px solid var(--color-gold); border-radius:50%; color:var(--color-bronze); font:500 1.2rem/1 var(--font-display),Georgia,serif; letter-spacing:.04em; }
  .creator-copy { display:grid; justify-items:start; gap:.75rem; }
  .creator-copy h2 { font-size:clamp(1.8rem,3.5vw,2.35rem); }
  .creator-role { margin:0; color:var(--color-bronze); font-size:.86rem; font-weight:650; letter-spacing:.025em; }
  .creator-copy>p:not(.eyebrow) { margin:0; color:var(--ink-muted); line-height:1.8; }
  .creator-link { display:inline-flex; align-items:center; gap:.55rem; margin-top:.35rem; color:var(--color-bronze); font-weight:700; text-decoration:none; border-bottom:1px solid currentColor; padding-bottom:.25rem; }
  .creator-link:hover { color:var(--ink); }
  .creator-link:focus-visible { outline:2px solid var(--color-bronze); outline-offset:4px; border-radius:2px; }
  .localized-empty { gap:1.5rem; }
  @media (max-width:700px) { .yoga-grid { grid-template-columns:1fr; } .about-content { gap:2.3rem; } .creator-section { grid-template-columns:1fr; gap:1rem; } }
</style>
