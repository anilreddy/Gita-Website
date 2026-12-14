<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { chapters } from '$lib/data/chapters';
  import ChapterGrid from '$lib/components/chapters/ChapterGrid.svelte';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import ReadingProgress from '$lib/components/scripture/ReadingProgress.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.learn')} description={translate(locale, 'learn.body')} {locale} path={`/${locale}/learn`} />
<main id="main-content" class="page-surface learn-page">
  <section class="learn-hero"><div class="page-width"><p class="eyebrow">GITA · {translate(locale, 'nav.learn')}</p><h1>{translate(locale, 'learn.title')}</h1><p>{translate(locale, 'learn.body')}</p><a class="my-gita-link" href={localizePath(locale, '/my-gita')}>{translate(locale, 'journey.open')} ↗</a></div></section>
  <div class="page-width learning-layout">
    <section class="learning-main"><div class="section-title"><div><p class="eyebrow">01 · {translate(locale, 'ui.chapters')}</p><h2>{translate(locale, 'ui.exploreAll')}</h2></div><a href={localizePath(locale, '/gita')}>{translate(locale, 'ui.viewAll')} ↗</a></div><ChapterGrid chapters={chapters.slice(0,6)} {locale} compact />
      <div class="section-title concepts-title"><div><p class="eyebrow">02 · {translate(locale, 'nav.wisdom')}</p><h2>{translate(locale, 'home.topicsTitle')}</h2></div><a href={localizePath(locale, '/wisdom')}>{translate(locale, 'ui.viewAll')} ↗</a></div><WisdomCategoryGrid categories={data.categories.slice(0,6)} {locale} />
      <div class="section-title concepts-title"><div><p class="eyebrow">03 · {translate(locale, 'nav.learn')}</p><h2>{translate(locale, 'ui.notAvailable')}</h2></div></div><EmptyState title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} />
    </section>
    <aside class="learning-aside"><ReadingProgress {locale} /><div class="quiz-card"><span aria-hidden="true">✧</span><h2>{translate(locale, 'nav.learn')}</h2><p>{translate(locale, 'ui.contentPending')}</p><button type="button" disabled aria-disabled="true">{translate(locale, 'ui.notAvailable')}</button></div></aside>
  </div>
</main>
<style>
  .learn-page { min-height:65vh; padding-bottom:5rem; }
  .learn-hero { padding:clamp(4rem,8vw,6rem) 0 3.5rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .eyebrow { color:var(--color-gold); }
  h1 { max-width:50rem; margin:.7rem 0 .8rem; font:500 clamp(2.4rem,5vw,3.8rem)/1.1 var(--font-display),Georgia,serif; letter-spacing:-.04em; }
  .learn-hero p:last-of-type { max-width:45rem; color:rgba(245,239,228,.76); font-size:1.05rem; line-height:1.75; }
  .my-gita-link { display:inline-flex; margin-top:.75rem; color:var(--color-gold); font-size:.86rem; font-weight:650; text-decoration:none; }
  .learning-layout { display:grid; grid-template-columns:minmax(0,1fr) 17rem; align-items:start; gap:2rem; padding-top:2.7rem; }
  .learning-main { min-width:0; }
  .section-title { display:flex; align-items:end; justify-content:space-between; gap:1rem; margin-bottom:1rem; }
  .section-title .eyebrow { margin:0 0 .35rem; color:var(--color-bronze); }
  h2 { margin:0; font:500 1.6rem/1.2 var(--font-display),Georgia,serif; }
  .section-title>a { color:var(--color-bronze); font-size:.83rem; font-weight:700; text-decoration:none; white-space:nowrap; }
  .concepts-title { margin-top:3rem; }
  .learning-aside { position:sticky; top:1rem; display:grid; gap:1rem; }
  .quiz-card { border:1px solid var(--border); border-radius:var(--radius-card); padding:1.2rem; background:var(--surface-raised); }
  .quiz-card>span { color:var(--color-bronze); font-size:1.4rem; }
  .quiz-card h2 { margin:.6rem 0; font-size:1.2rem; }
  .quiz-card p { color:var(--ink-muted); font-size:.85rem; line-height:1.65; }
  .quiz-card button { width:100%; min-height:2.6rem; border:1px solid var(--border); border-radius:999px; color:var(--ink-soft); background:var(--surface); }
  @media (max-width:950px) { .learning-layout { grid-template-columns:1fr; } .learning-aside { position:static; grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (max-width:640px) { .learning-aside { grid-template-columns:1fr; } .section-title { align-items:flex-start; } }
</style>
