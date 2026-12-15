<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { readChapters } from '$lib/stores/reading-progress';

  export let locale: Locale;
  const paths = [
    { id: 'foundations', titleKey: 'path.foundation.title', bodyKey: 'path.foundation.body', chapters: [1, 2, 3] },
    { id: 'mind', titleKey: 'path.mind.title', bodyKey: 'path.mind.body', chapters: [2, 6, 13] },
    { id: 'work', titleKey: 'path.work.title', bodyKey: 'path.work.body', chapters: [3, 5, 18] },
    { id: 'devotion', titleKey: 'path.devotion.title', bodyKey: 'path.devotion.body', chapters: [7, 9, 12] },
    { id: 'living', titleKey: 'path.choices.title', bodyKey: 'path.choices.body', chapters: [14, 16, 17, 18] }
  ] as const;
</script>

<section class="paths-section" aria-labelledby="paths-title">
  <div class="section-heading">
    <div><p class="eyebrow">GITA · {translate(locale, 'nav.learn')}</p><h2 id="paths-title">{translate(locale, 'home.journeyTitle')}</h2><p>{translate(locale, 'home.journeyBody')}</p></div>
  </div>
  <div class="paths-grid">
    {#each paths as path (path.id)}
      {@const completed = path.chapters.filter((chapter) => $readChapters.includes(chapter)).length}
      <article class="path-card">
        <div class="path-top"><span>{path.chapters.length} {translate(locale, 'ui.chapters')}</span><span>{completed}/{path.chapters.length}</span></div>
        <progress value={completed} max={path.chapters.length} aria-label={translate(locale, 'ui.progress') + ' ' + translate(locale, path.titleKey)}></progress>
        <h3>{translate(locale, path.titleKey)}</h3>
        <p>{translate(locale, path.bodyKey)}</p>
        <div class="path-chapters" aria-label={translate(locale, 'ui.chapterNavigation')}>
          {#each path.chapters as chapter}
            <a href={localizePath(locale, '/gita/chapter-' + chapter)}>{translate(locale, 'ui.chapter')} {chapter} ↗</a>
          {/each}
        </div>
      </article>
    {/each}
  </div>
  <p class="language-note">{translate(locale, 'ui.contentPending')}</p>
</section>

<style>
  .paths-section { display:grid; gap:1rem; margin-top:3rem; }
  .section-heading .eyebrow { margin:0 0 .35rem; color:var(--color-bronze); }
  h2 { margin:0; font:650 1.5rem/1.2 var(--font-display),sans-serif; letter-spacing:-.04em; }
  .section-heading p:last-child { max-width:45rem; margin:.55rem 0 0; color:var(--ink-muted); font-size:.88rem; line-height:1.7; }
  .paths-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.75rem; }
  .path-card { display:grid; align-content:start; gap:.7rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.1rem; background:var(--surface-raised); }
  .path-top { display:flex; justify-content:space-between; color:var(--color-bronze); font-size:.75rem; font-weight:700; }
  progress { width:100%; height:.35rem; border:0; border-radius:999px; accent-color:var(--color-bronze); background:var(--surface-track); }
  progress::-webkit-progress-bar { border-radius:999px; background:var(--surface-track); }
  progress::-webkit-progress-value { border-radius:999px; background:var(--color-bronze); }
  h3 { margin:0; font:500 1.2rem/1.3 var(--font-display),Georgia,serif; }
  .path-card>p { margin:0; color:var(--ink-muted); font-size:.82rem; line-height:1.65; }
  .path-chapters { display:flex; flex-wrap:wrap; gap:.4rem; margin-top:.15rem; }
  .path-chapters a { border:1px solid var(--border); border-radius:999px; padding:.35rem .6rem; color:var(--color-bronze); font-size:.72rem; font-weight:650; text-decoration:none; }
  .language-note { margin:0; color:var(--ink-soft); font-size:.76rem; line-height:1.6; }
  @media (max-width:620px) { .paths-grid { grid-template-columns:1fr; } }
</style>
