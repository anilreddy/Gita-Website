<script lang="ts">
  import { onMount } from 'svelte';
  import { Check, Circle } from '@lucide/svelte';
  import type { ApiWisdomTopic } from '$lib/services/api';
  import { translate } from '$lib/i18n/messages';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { beginLearningPath, learningPathProgress, initializeLearningPathProgress, setLearningPathStepComplete } from '$lib/stores/learning-paths';

  export let locale: Locale;
  export let publishedTopics: ApiWisdomTopic[] = [];

  const paths = [
    {
      id: 'understanding-bhagavad-gita',
      titleKey: 'path.foundation.title',
      bodyKey: 'path.foundation.body',
      topicSlugs: ['self-knowledge', 'discernment', 'purpose-of-life'],
    },
    {
      id: 'finding-inner-peace',
      titleKey: 'path.mind.title',
      bodyKey: 'path.mind.body',
      topicSlugs: ['peace-and-meditation', 'equanimity', 'controlling-the-mind'],
    },
    {
      id: 'karma-yoga-everyday-life',
      titleKey: 'path.work.title',
      bodyKey: 'path.work.body',
      topicSlugs: ['karma-and-duty', 'service', 'purpose-of-life'],
    },
    {
      id: 'managing-anger-emotions',
      titleKey: 'path.choices.title',
      bodyKey: 'path.choices.body',
      topicSlugs: ['overcoming-anger', 'fear-and-uncertainty', 'happiness-and-suffering'],
    },
    {
      id: 'developing-wisdom',
      titleKey: 'path.devotion.title',
      bodyKey: 'path.devotion.body',
      topicSlugs: ['discernment', 'self-knowledge', 'equanimity'],
    },
  ] as const;

  onMount(() => { void initializeLearningPathProgress(); });

  $: usableTopics = publishedTopics.filter((topic) =>
    topic.contentPublished &&
    topic.language === locale &&
    topic.titleLanguage === locale &&
    Boolean(topic.title?.trim()) &&
    Array.isArray(topic.references) && topic.references.length > 0,
  );
  $: topicsBySlug = new Map(usableTopics.map((topic) => [topic.slug, topic] as const));

  function availableStepIds(path: (typeof paths)[number]): string[] {
    return path.topicSlugs.filter((slug) => topicsBySlug.has(slug));
  }

  function percentComplete(pathId: string, steps: string[]): number {
    const progress = $learningPathProgress.find((item) => item.pathId === pathId);
    if (!steps.length) return 0;
    const completed = steps.filter((step) => progress?.completedSteps.includes(step)).length;
    return Math.round((completed / steps.length) * 100);
  }

  async function start(pathId: string, steps: string[]) {
    await beginLearningPath(pathId, steps);
  }

  async function toggleStep(pathId: string, stepId: string, steps: string[], completed: boolean) {
    await setLearningPathStepComplete(pathId, stepId, steps, !completed);
  }
</script>

<section class="paths-section" aria-labelledby="paths-title">
  <div class="section-heading">
    <div><p class="eyebrow">GITA · {translate(locale, 'nav.learn')}</p><h2 id="paths-title">{translate(locale, 'journey.learningPaths')}</h2><p>{translate(locale, 'home.journeyBody')}</p></div>
  </div>
  <div class="paths-grid">
    {#each paths as path (path.id)}
      {@const stepIds = availableStepIds(path)}
      {@const steps = stepIds.map((id) => topicsBySlug.get(id)).filter((topic): topic is ApiWisdomTopic => Boolean(topic))}
      {@const progress = $learningPathProgress.find((item) => item.pathId === path.id)}
      {@const completed = progress?.completedSteps ?? []}
      {@const completionPercent = percentComplete(path.id, stepIds)}
      <article class="path-card" id={path.id}>
        <div class="path-top"><span>{steps.length} {translate(locale, 'journey.steps')}</span><span>{completionPercent}%</span></div>
        <progress value={completionPercent} max="100" aria-label={translate(locale, 'ui.progress') + ' · ' + translate(locale, path.titleKey)}></progress>
        <h3>{translate(locale, path.titleKey)}</h3>
        <p>{translate(locale, path.bodyKey)}</p>
        {#if steps.length}
          <ol class="path-steps" aria-label={translate(locale, path.titleKey) + ' · ' + translate(locale, 'journey.steps')}>
            {#each steps as topic, index (topic.slug)}
              {@const isComplete = completed.includes(topic.slug)}
              <li class:complete={isComplete}>
                <a class="step-link" href={localizePath(locale, `/wisdom/${topic.slug}`)} lang={topic.titleLanguage ?? locale}>
                  <span class="step-number">{String(index + 1).padStart(2, '0')}</span>
                  <span class="step-title">{topic.title}</span>
                </a>
                <button
                  class="step-toggle"
                  type="button"
                  aria-pressed={isComplete}
                  aria-label={`${translate(locale, isComplete ? 'journey.markStepIncomplete' : 'journey.markStepComplete')}: ${topic.title}`}
                  onclick={() => toggleStep(path.id, topic.slug, stepIds, isComplete)}
                >
                  {#if isComplete}<Check size={17} aria-hidden="true" />{:else}<Circle size={17} aria-hidden="true" />{/if}
                </button>
                <div class="step-references" aria-label={translate(locale, 'ui.references')}>
                  {#each topic.references as reference (`${reference.chapter}:${reference.verse}`)}
                    <a href={localizePath(locale, `/gita/chapter-${reference.chapter}/verse-${reference.verse}`)}>{reference.chapter}:{reference.verse}</a>
                  {/each}
                </div>
              </li>
            {/each}
          </ol>
          {#if !progress}
            <button class="path-action" type="button" onclick={() => start(path.id, stepIds)}>{translate(locale, 'journey.startPath')}</button>
          {:else if progress.currentStep}
            {@const currentTopic = topicsBySlug.get(progress.currentStep)}
            {#if currentTopic}<a class="path-action" href={localizePath(locale, `/wisdom/${currentTopic.slug}`)}>{translate(locale, 'journey.continuePath')} ↗</a>{/if}
          {:else}
            <span class="completion-status" role="status">{translate(locale, 'journey.completed')}</span>
          {/if}
        {:else}
          <p class="no-steps" role="status">{translate(locale, 'journey.noPublishedSteps')}</p>
        {/if}
      </article>
    {/each}
  </div>
  <p class="language-note">{translate(locale, 'ui.contentPending')}</p>
</section>

<style>
  .paths-section { display:grid; gap:1rem; margin-top:3rem; }
  .section-heading .eyebrow { margin:0 0 .35rem; color:var(--color-bronze); }
  h2 { margin:0; font:600 1.5rem/1.2 var(--font-display),sans-serif; letter-spacing:0; }
  .section-heading p:last-child { max-width:45rem; margin:.55rem 0 0; color:var(--ink-muted); font-size:.88rem; line-height:1.7; }
  .paths-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.75rem; }
  .path-card { display:grid; align-content:start; gap:.7rem; min-width:0; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.1rem; background:var(--surface-raised); }
  .path-top { display:flex; justify-content:space-between; color:var(--color-bronze); font-size:.75rem; font-weight:700; }
  progress { width:100%; height:.35rem; border:0; border-radius:999px; accent-color:var(--color-bronze); background:var(--surface-track); }
  progress::-webkit-progress-bar { border-radius:999px; background:var(--surface-track); }
  progress::-webkit-progress-value { border-radius:999px; background:var(--color-bronze); }
  h3 { margin:0; font:500 1.2rem/1.3 var(--font-display),Georgia,serif; }
  .path-card>p { margin:0; color:var(--ink-muted); font-size:.82rem; line-height:1.65; }
  .path-steps { display:grid; gap:.6rem; margin:0; padding:0; list-style:none; }
  .path-steps li { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.35rem .5rem; border:1px solid var(--border); border-radius:.7rem; padding:.5rem; }
  .path-steps li.complete { border-color:var(--color-success); background:var(--surface-highlight); }
  .step-link { display:flex; min-width:0; align-items:center; gap:.55rem; color:var(--ink); text-decoration:none; }
  .step-number { flex:none; color:var(--color-bronze); font:600 .78rem var(--font-display),serif; }
  .step-title { overflow:hidden; font-size:.8rem; font-weight:650; text-overflow:ellipsis; white-space:nowrap; }
  .step-toggle { display:grid; width:2.25rem; height:2.25rem; place-items:center; border:1px solid var(--border); border-radius:50%; color:var(--color-bronze); background:var(--surface); cursor:pointer; }
  .step-toggle:focus-visible,.path-action:focus-visible,.step-link:focus-visible,.step-references a:focus-visible { outline:3px solid var(--focus-ring); outline-offset:2px; }
  .step-references { grid-column:1 / -1; display:flex; flex-wrap:wrap; gap:.35rem; padding-left:1.7rem; }
  .step-references a { border:1px solid var(--border); border-radius:999px; padding:.2rem .45rem; color:var(--color-bronze); font-size:.68rem; text-decoration:none; }
  .path-action { display:inline-flex; min-height:2.45rem; align-items:center; justify-content:center; justify-self:start; border:1px solid var(--color-bronze); border-radius:999px; padding:.5rem .8rem; color:var(--color-bronze); background:var(--surface); font-size:.77rem; font-weight:700; text-decoration:none; cursor:pointer; }
  .completion-status { color:var(--color-success); font-size:.82rem; font-weight:700; }
  .no-steps,.language-note { margin:0; color:var(--ink-soft); font-size:.76rem; line-height:1.6; }
  @media (max-width:620px) { .paths-grid { grid-template-columns:1fr; } }
</style>
