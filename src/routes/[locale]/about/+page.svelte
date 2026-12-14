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
  .method-section { border:1px solid var(--border); border-radius:var(--radius-card); padding:1.5rem; background:rgba(255,253,248,.72); }
  .method-section ul { display:grid; gap:.65rem; margin:.6rem 0 0; padding-left:1.25rem; color:var(--ink-muted); line-height:1.7; }
  .localized-empty { gap:1.5rem; }
  @media (max-width:700px) { .yoga-grid { grid-template-columns:1fr; } .about-content { gap:2.3rem; } }
</style>
