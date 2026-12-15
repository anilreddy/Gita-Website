<script lang="ts">
  import type { Chapter } from "$lib/data/chapters";
  import { getChapterLearningPreview } from "$lib/data/chapter-learning-preview";
  import Badge from "$lib/components/ui/Badge.svelte";

  export let chapter: Pick<Chapter, "number">;
  $: preview = getChapterLearningPreview(chapter);
</script>

{#if preview}
  <section class="learning-preview" aria-labelledby="learning-preview-title" lang="en">
    <div class="preview-heading">
      <Badge>Editorial draft</Badge>
      <p>Original English study notes · For reader preview and editorial review</p>
    </div>
    <h2 id="learning-preview-title">A guide to this chapter</h2>
    <p class="overview">{preview.overview}</p>
    <div class="preview-section">
      <h3>Ideas to consider</h3>
      <ul>{#each preview.themes as theme}<li>{theme}</li>{/each}</ul>
    </div>
    <div class="reflection">
      <h3>A question for reflection</h3>
      <p>{preview.reflection}</p>
    </div>
    <p class="disclaimer">These notes are an original editorial interpretation, not scripture, a verse translation, or a substitute for traditional commentaries. Interpretations may differ. This draft has not completed human editorial review.</p>
  </section>
{/if}

<style>
  .learning-preview { display:grid; gap:.85rem; width:100%; margin:1.5rem 0 .5rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:clamp(1rem,2.5vw,1.5rem); background:var(--surface-raised); }
  .preview-heading { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem .8rem; }
  .preview-heading p { margin:0; color:var(--ink-soft); font-size:.76rem; }
  h2 { margin:0; font:650 clamp(1.35rem,3vw,1.8rem)/1.25 var(--font-display),sans-serif; letter-spacing:-.04em; }
  h3 { margin:0; font-size:.88rem; font-weight:750; }
  .overview { margin:0; color:var(--ink-muted); font-size:.98rem; line-height:1.8; }
  .preview-section { display:grid; gap:.5rem; }
  .preview-section ul { display:grid; gap:.35rem; margin:0; padding-left:1.2rem; color:var(--ink-muted); line-height:1.65; }
  .reflection { display:grid; gap:.35rem; border-left:2px solid var(--color-bronze); padding:.25rem 0 .25rem .85rem; }
  .reflection p { margin:0; color:var(--ink); line-height:1.7; }
  .disclaimer { margin:0; border-top:1px solid var(--border); padding-top:.75rem; color:var(--ink-soft); font-size:.76rem; line-height:1.6; }
</style>
