<script lang="ts">
  import { enhance } from "$app/forms";
  import type { PageData } from "./$types";

  export let data: PageData;
  export let form: { error?: string } | undefined;

  const languageNames: Record<string, string> = { en: "English", te: "తెలుగు", hi: "हिन्दी" };
</script>

<svelte:head>
  <title>Translation draft review · Gita</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="page-surface review-page">
  <div class="page-width">
    <p class="eyebrow">Private editorial workspace</p>
    <h1>Translation draft review</h1>
    <p class="intro">Inspect AI-assisted English, Telugu and Hindi drafts against their Sanskrit source. This desk is read-only: it cannot approve rights, approve translations, or publish content.</p>

    {#if form?.error}<p class="notice error" role="alert">{form.error}</p>{/if}
    {#if !data.sessionConfigured}
      <section class="notice warning"><h2>Editorial access is not configured</h2><p>Configure the server-side editorial session secret to enable this private desk.</p></section>
    {:else if !data.authenticated}
      <section class="panel">
        <h2>Sign in</h2>
        <p>Use an editorial API key. The key is encrypted in an HttpOnly session cookie and is never sent to the browser as page data.</p>
        <form method="POST" action="?/login" use:enhance>
          <label>Editorial API key<input type="password" name="token" minlength="32" maxlength="512" autocomplete="current-password" required /></label>
          <button type="submit">Sign in</button>
        </form>
      </section>
    {:else}
      <section class="identity panel">
        <div><strong>{data.identity?.displayName}</strong><small>{data.identity?.email} · {(data.identity?.roles ?? []).join(" · ")}</small></div>
        <div class="identity-actions">
          <a class="workspace-link" href={`/${data.locale}/editorial/community-suggestions`}>Community suggestions</a>
          <form method="POST" action="?/logout"><button class="quiet" type="submit">Sign out</button></form>
        </div>
      </section>

      <section class="filters panel" aria-label="Draft filters">
        <form method="GET">
          <label>Language
            <select name="language" value={data.language ?? ""}>
              <option value="">All languages</option>
              <option value="en">English</option><option value="te">Telugu</option><option value="hi">Hindi</option>
            </select>
          </label>
          <label>Chapter
            <select name="chapter" value={data.chapter ?? ""}>
              <option value="">All chapters</option>
              {#each Array.from({ length: 18 }, (_, i) => i + 1) as chapter}<option value={chapter}>{chapter}</option>{/each}
            </select>
          </label>
          <button type="submit">Apply filters</button>
        </form>
      </section>

      {#if data.loadError}<p class="notice warning" role="alert">{data.loadError}</p>{/if}
      {#if data.queue}
        <p class="queue-count">Showing {data.queue.items.length} of {data.queue.total} pending draft records.</p>
        {#if data.queue.items.length === 0}
          <section class="panel"><h2>No matching pending drafts</h2><p>There are no staged records for the selected filters. This does not imply that a bundle has been imported.</p></section>
        {:else}
          <div class="draft-list">
            {#each data.queue.items as item (item.id)}
              <article class="panel draft">
                <header><h2>Chapter {item.chapter}, verse {item.verse}</h2><span>{languageNames[item.language] ?? item.language}</span></header>
                <p class="draft-text" lang={item.language}>{item.text}</p>
                <details>
                  <summary>Compare source and provenance</summary>
                  <dl>
                    <dt>Sanskrit</dt><dd lang="sa">{item.sourceSanskrit}</dd>
                    <dt>IAST</dt><dd>{item.sourceIast}</dd>
                    <dt>Source reference</dt><dd>{item.sourceReference}</dd>
                    <dt>Generation model</dt><dd>{item.generationModel}</dd>
                    <dt>Prompt version</dt><dd>{item.promptVersion}</dd>
                    <dt>Generated</dt><dd>{new Date(item.generatedAt).toLocaleString()}</dd>
                    <dt>Source rights</dt><dd>{item.sourceRightsStatus}</dd>
                    <dt>Workflow</dt><dd>{item.workflowStatus} · {item.reviewStatus}</dd>
                    <dt>AI assisted</dt><dd>{item.isAiAssisted ? "Yes" : "No"}</dd>
                  </dl>
                </details>
                <p class="guardrail">Private draft · rights pending · not approved · not published</p>
              </article>
            {/each}
          </div>
        {/if}
      {:else if !data.loadError}
        <section class="panel"><h2>Draft intake is not available</h2><p>Deploy the backend migration and intake API before this desk can display staged records.</p></section>
      {/if}
    {/if}
  </div>
</main>

<style>
  .review-page { padding: clamp(1.25rem, 4vw, 3rem) 0 5rem; }
  .review-page .page-width { max-width: 76rem; }
  .eyebrow { color: var(--accent); font-size: .75rem; font-weight: 720; letter-spacing: .13em; text-transform: uppercase; }
  h1 { margin: 0; color: var(--ink); font: 670 clamp(2.2rem, 5vw, 3.8rem)/1.04 var(--font-display), sans-serif; letter-spacing: -.06em; text-wrap: balance; }
  .intro { max-width: 54rem; color: var(--ink-muted); line-height: 1.75; }
  .panel { margin: 1rem 0; border: 1px solid var(--border); border-radius: var(--radius-card); padding: clamp(1rem, 3vw, 1.4rem); background: var(--surface-raised); box-shadow: var(--shadow-soft); }
  .panel h2 { margin-top: 0; font: 650 1.2rem/1.3 var(--font-display), sans-serif; letter-spacing: -.03em; }
  .panel form, .filters form { display: flex; flex-wrap: wrap; align-items: end; gap: 1rem; }
  .panel label { display: grid; gap: .4rem; font-size: .85rem; font-weight: 650; }
  .panel input, .panel select { min-height: 2.75rem; border: 1px solid var(--border-strong); border-radius: .75rem; padding: .55rem .75rem; background: var(--surface-raised); color: var(--ink); }
  button { min-height: 2.75rem; border: 1px solid transparent; border-radius: 999px; padding: .55rem 1rem; background: var(--color-gold); color: var(--button-foreground); font: inherit; font-weight: 700; cursor: pointer; }
  button:hover { background: #e3c57f; }
  .quiet { border-color: var(--border-strong); background: transparent; color: var(--ink); }
  .quiet:hover { background: var(--surface-sand); }
  .identity, .draft header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .identity small { display: block; margin-top: .3rem; color: var(--ink-muted); }
  .identity-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .8rem; }
  .workspace-link { color: var(--accent); font-size: .85rem; font-weight: 700; }
  .queue-count { color: var(--ink-muted); font-size: .9rem; }
  .draft-list { display: grid; gap: 1rem; }
  .draft header h2 { margin: 0; font-size: 1.1rem; }
  .draft header span { color: var(--ink-muted); font-size: .8rem; }
  .draft-text { white-space: pre-wrap; line-height: 1.8; font-size: 1.05rem; }
  .draft details { border-top: 1px solid var(--border); padding-top: .8rem; }
  .draft summary { color: var(--accent); font-weight: 700; cursor: pointer; }
  .draft dl { display: grid; grid-template-columns: minmax(8rem, .3fr) 1fr; gap: .55rem 1rem; font-size: .85rem; }
  .draft dt { color: var(--ink-muted); font-weight: 700; }
  .draft dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }
  .guardrail { margin-bottom: 0; border-radius: .7rem; padding: .75rem; color: var(--ink-muted); background: var(--surface-status-neutral); font-size: .8rem; font-weight: 700; }
  @media (max-width: 600px) {
    .review-page { padding-top: 1rem; }
    .identity { align-items: flex-start; }
    .draft dl { grid-template-columns: 1fr; gap: .2rem; }
    .draft dd { margin-bottom: .5rem; }
  }
</style>
