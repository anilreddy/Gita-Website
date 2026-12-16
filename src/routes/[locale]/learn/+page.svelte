<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { assistantText } from '$lib/i18n/assistant';
  import { Bot, ArrowRight } from '@lucide/svelte';
  import { chapters } from '$lib/data/chapters';
  import ChapterGrid from '$lib/components/chapters/ChapterGrid.svelte';
  import WisdomCategoryGrid from '$lib/components/wisdom/WisdomCategoryGrid.svelte';
  import ReadingProgress from '$lib/components/scripture/ReadingProgress.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.learn')} description={translate(locale, 'learn.body')} {locale} path={`/${locale}/learn`} />
<main id="main-content" class="page-surface learn-page">
  <PageHero
    className="learn-hero"
    eyebrow={`GITA · ${translate(locale, 'nav.learn')}`}
    title={translate(locale, 'learn.title')}
    description={translate(locale, 'learn.body')}
  >
    <a class="my-gita-link" href={localizePath(locale, '/my-gita')}>{translate(locale, 'journey.open')} ↗</a>
  </PageHero>
  <div class="page-width learning-layout">
    <section class="learning-main">
      <a class="assistant-promo" href={localizePath(locale, '/assistant')}>
        <span class="assistant-promo-icon"><Bot size={21} aria-hidden="true" /></span>
        <span class="assistant-promo-copy">
          <strong>{assistantText(locale, 'title')}</strong>
          <span>{assistantText(locale, 'intro')}</span>
        </span>
        <span class="assistant-promo-arrow"><ArrowRight size={18} aria-hidden="true" /></span>
      </a>
      <div class="section-title"><div><p class="eyebrow">01 · {translate(locale, 'ui.chapters')}</p><h2>{translate(locale, 'ui.exploreAll')}</h2></div><a href={localizePath(locale, '/gita')}>{translate(locale, 'ui.viewAll')} ↗</a></div><ChapterGrid chapters={chapters.slice(0,6)} {locale} compact />
      <div class="section-title concepts-title"><div><p class="eyebrow">02 · {translate(locale, 'nav.wisdom')}</p><h2>{translate(locale, 'home.topicsTitle')}</h2></div><a href={localizePath(locale, '/wisdom')}>{translate(locale, 'ui.viewAll')} ↗</a></div><WisdomCategoryGrid categories={data.categories.slice(0,6)} {locale} />
      <div class="section-title concepts-title"><div><p class="eyebrow">03 · {translate(locale, 'nav.learn')}</p><h2>{translate(locale, 'ui.notAvailable')}</h2></div></div><EmptyState title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} />
    </section>
    <aside class="learning-aside"><ReadingProgress {locale} /><div class="quiz-card"><span aria-hidden="true">✧</span><h2>{translate(locale, 'nav.learn')}</h2><p>{translate(locale, 'ui.contentPending')}</p><button type="button" disabled aria-disabled="true">{translate(locale, 'ui.notAvailable')}</button></div></aside>
  </div>
</main>
<style>
  .learn-page { min-height:65vh; padding-bottom:5rem; }
  .my-gita-link { display:inline-flex; color:var(--accent); font-size:.88rem; font-weight:650; text-decoration:none; }
  .my-gita-link:hover { text-decoration:underline; text-underline-offset:.2em; }
  .learning-layout { display:grid; grid-template-columns:minmax(0,1fr) 17rem; align-items:start; gap:2rem; padding-top:2.7rem; }
  .learning-layout,.learning-main,.learning-aside { min-width:0; }
  .learning-main { min-width:0; }
  .assistant-promo { display:flex; min-width:0; align-items:center; gap:.8rem; margin-bottom:2.2rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:.9rem 1rem; color:var(--ink); background:var(--surface-raised); text-decoration:none; transition:transform var(--motion-fast),border-color var(--motion-fast),background var(--motion-fast); }
  .assistant-promo:hover { transform:translateY(-1px); border-color:var(--color-bronze); background:var(--surface-highlight); }
  .assistant-promo:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  .assistant-promo-icon { display:grid; width:2.65rem; height:2.65rem; flex:none; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--surface-highlight); }
  .assistant-promo-copy { display:grid; min-width:0; gap:.2rem; }
  .assistant-promo-copy strong { font:650 1rem/1.25 var(--font-display),Georgia,serif; }
  .assistant-promo-copy span { color:var(--ink-muted); font-size:.78rem; line-height:1.45; }
  .assistant-promo-arrow { flex:none; margin-left:auto; color:var(--color-bronze); }
  .section-title { display:flex; min-width:0; align-items:end; justify-content:space-between; gap:1rem; margin-bottom:1rem; }
  .section-title > div { min-width:0; }
  .section-title h2 { overflow-wrap:anywhere; }
  .section-title .eyebrow { margin:0 0 .35rem; color:var(--color-bronze); }
  h2 { margin:0; font:650 1.55rem/1.2 var(--font-display),sans-serif; letter-spacing:-.04em; }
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
