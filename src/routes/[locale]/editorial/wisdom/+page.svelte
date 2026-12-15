<script lang="ts">
  import { enhance } from "$app/forms";
  import type { PageData } from "./$types";
  import type { Locale } from "$lib/types/locale";
  import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES } from "$lib/types/locale";
  import { wisdomCategories, wisdomTopics } from "$lib/data/topics";
  import ProvenanceFields from "$lib/components/editorial/ProvenanceFields.svelte";
  import type { WisdomEditorialContent } from "$lib/server/editorial-api";

  export let data: PageData;
  export let form: { error?: string; success?: string } | undefined;

  $: locale = data.locale as Locale;
  $: roles = data.identity?.roles ?? [];
  $: canWrite = roles.includes("writer") || roles.includes("administrator");
  $: canPublish =
    roles.includes("publisher") || roles.includes("administrator");
  $: canReviewLanguage = roles.includes("language_reviewer");
  $: canReviewScripture = roles.includes("scriptural_reviewer");

  const interpretationTypes = [
    ["simple_explanation", "Simple explanation"],
    ["contextual_note", "Contextual note"],
    ["traditional_commentary", "Traditional commentary"],
    ["practical_interpretation", "Practical interpretation"],
  ] as const;

  function targetLabel(item: WisdomEditorialContent): string {
    if (item.contentType === "wisdom_category") {
      return (
        wisdomCategories.find((category) => category.slug === item.categorySlug)
          ?.titleEn ??
        item.categorySlug ??
        "Wisdom category"
      );
    }
    return (
      wisdomTopics.find((topic) => topic.slug === item.topicSlug)?.titleEn ??
      item.topicSlug ??
      "Wisdom topic"
    );
  }

  function referenceJSON(item: WisdomEditorialContent): string {
    return JSON.stringify(item.payload?.references ?? [], null, 2);
  }
</script>

<svelte:head>
  <title>Wisdom editorial desk · Krishna’s Wisdom</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main id="main-content" class="page-surface editorial-page">
  <div class="page-width editorial-shell">
    <p class="eyebrow">Krishna’s Wisdom · Editorial</p>
    <h1>Wisdom editorial desk</h1>
    <p class="intro">
      Create, review, and publish localized category and topic content. Each
      locale is independent; missing translations are never filled from English.
    </p>

    {#if form?.error}<p class="notice error" role="alert">{form.error}</p>{/if}
    {#if form?.success}<p
        class="notice success"
        role="status"
        aria-live="polite"
      >
        {form.success}
      </p>{/if}

    {#if !data.sessionConfigured}
      <section class="notice warning" aria-labelledby="session-config-title">
        <h2 id="session-config-title">Editorial access is not configured</h2>
        <p>
          Set a strong server-side <code>EDITORIAL_SESSION_SECRET</code> before enabling
          this desk. Editorial API keys are never rendered into the page.
        </p>
      </section>
    {:else if !data.authenticated}
      <section class="login-panel" aria-labelledby="login-title">
        <h2 id="login-title">Sign in with an editorial API key</h2>
        <p>
          The key is submitted to the server, encrypted in a short-lived
          HttpOnly cookie, and sent only to the Go editorial API. The backend
          enforces every role and workflow transition.
        </p>
        <form method="POST" action="?/login" use:enhance class="form-grid">
          <label class="wide"
            >Editorial API key
            <input
              type="password"
              name="token"
              autocomplete="current-password"
              minlength="32"
              maxlength="512"
              required
            />
          </label>
          <div class="wide">
            <button class="primary-button" type="submit">Sign in</button>
          </div>
        </form>
      </section>
    {:else}
      <section class="identity-bar" aria-label="Signed-in editorial identity">
        <div>
          <strong>{data.identity?.displayName}</strong><span
            >{data.identity?.email}</span
          ><small>{roles.join(" · ")}</small>
        </div>
        <form method="POST" action="?/logout">
          <button class="quiet-button" type="submit">Sign out</button>
        </form>
      </section>

      {#if data.loadError}
        <p class="notice warning" role="status">{data.loadError}</p>
      {/if}

      {#if !canWrite && !canPublish && !canReviewLanguage && !canReviewScripture}
        <p class="notice warning" role="alert">
          This identity has no wisdom editorial roles. Ask an administrator to
          provision a writer, reviewer, or publisher role.
        </p>
      {/if}

      {#if canWrite}
        <section class="create-section" aria-labelledby="create-title">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Drafts only</p>
              <h2 id="create-title">Create localized content</h2>
            </div>
          </div>
          <p class="workflow-note">
            Saving never publishes. Submit only after the source, rights, author
            attribution, language, interpretation type, and exact verse mappings
            have been checked.
          </p>
          <div class="create-grid">
            <details class="editor-card" open>
              <summary>Create a category translation</summary>
              <form
                method="POST"
                action="?/create"
                use:enhance
                class="form-grid"
              >
                <input
                  type="hidden"
                  name="contentType"
                  value="wisdom_category"
                />
                <label
                  >Category
                  <select name="categorySlug" required>
                    {#each wisdomCategories as category (category.slug)}
                      <option value={category.slug}>{category.titleEn}</option>
                    {/each}
                  </select>
                </label>
                <label
                  >Content language
                  <select name="language" value={locale} required>
                    {#each SUPPORTED_LOCALES as code (code)}<option value={code}
                        >{LOCALE_NATIVE_NAMES[code]}</option
                      >{/each}
                  </select>
                </label>
                <label class="wide"
                  >Localized title<input
                    name="wisdomTitle"
                    maxlength="240"
                    required
                  /></label
                >
                <label class="wide"
                  >Localized description<textarea
                    name="wisdomSummary"
                    rows="4"
                    maxlength="6000"
                    required
                  ></textarea></label
                >
                <ProvenanceFields />
                <div class="wide">
                  <button class="primary-button" type="submit"
                    >Save category draft</button
                  >
                </div>
              </form>
            </details>

            <details class="editor-card">
              <summary>Create a topic translation and interpretation</summary>
              <form
                method="POST"
                action="?/create"
                use:enhance
                class="form-grid"
              >
                <input type="hidden" name="contentType" value="wisdom_topic" />
                <label
                  >Topic
                  <select name="topicSlug" required>
                    {#each wisdomTopics as topic (topic.slug)}
                      <option value={topic.slug}>{topic.titleEn}</option>
                    {/each}
                  </select>
                </label>
                <label
                  >Content language
                  <select name="language" value={locale} required>
                    {#each SUPPORTED_LOCALES as code (code)}<option value={code}
                        >{LOCALE_NATIVE_NAMES[code]}</option
                      >{/each}
                  </select>
                </label>
                <label class="wide"
                  >Localized title<input
                    name="wisdomTitle"
                    maxlength="240"
                    required
                  /></label
                >
                <label class="wide"
                  >Localized summary<textarea
                    name="wisdomSummary"
                    rows="3"
                    maxlength="3000"
                    required
                  ></textarea></label
                >
                <label class="wide"
                  >Interpretation type
                  <select name="interpretationType" required>
                    <option value="">Choose a type</option>
                    {#each interpretationTypes as [value, label] (value)}<option
                        {value}>{label}</option
                      >{/each}
                  </select>
                </label>
                <p class="field-help wide">
                  <strong>Interpretation, not scripture.</strong> This text must be
                  a clearly attributed explanation, traditional commentary, or modern
                  practical interpretation. Do not present a modern example as Krishna’s
                  words.
                </p>
                <label class="wide"
                  >Editorial interpretation<textarea
                    name="wisdomBody"
                    rows="7"
                    maxlength="12000"
                    required
                  ></textarea></label
                >
                <label class="wide"
                  >Safety note<textarea
                    name="wisdomSafetyNote"
                    rows="3"
                    maxlength="2000"
                    required
                  ></textarea></label
                >
                <p class="field-help wide">
                  Spiritual reflection is not a diagnosis or substitute for
                  qualified medical or mental-health care.
                </p>
                <label class="wide"
                  >Explicit verse mappings (JSON)
                  <textarea name="references" rows="6" required>[]</textarea>
                </label>
                <p class="field-help wide">
                  Use only exact chapter and verse references that have been
                  reviewed against the registered canonical edition. Each
                  mapping needs a verified canonicalRevisionId and a human
                  rationale. Do not infer mappings from matching words. No
                  verses or mappings are prefilled.
                </p>
                <ProvenanceFields />
                <div class="wide">
                  <button class="primary-button" type="submit"
                    >Save topic draft</button
                  >
                </div>
              </form>
            </details>
          </div>
        </section>
      {/if}

      <section class="queue-section" aria-labelledby="queue-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Role-scoped · server-enforced</p>
            <h2 id="queue-title">Wisdom review queue</h2>
          </div>
          <span class="count">{data.items.length} records</span>
        </div>
        {#if data.items.length === 0}
          <p class="empty-state">
            No wisdom editorial records are visible to this identity yet.
            Taxonomy labels are not published translations, interpretations, or
            verified scripture mappings.
          </p>
        {:else}
          <div class="queue-list">
            {#each data.items as item (item.id)}
              <article class="queue-card" aria-labelledby={`record-${item.id}`}>
                <div class="queue-topline">
                  <div>
                    <p class="eyebrow">
                      {item.contentType === "wisdom_category"
                        ? "Category translation"
                        : "Topic interpretation"} · {item.language}
                    </p>
                    <h3 id={`record-${item.id}`}>
                      {item.payload?.wisdomTitle ?? targetLabel(item)}
                    </h3>
                  </div>
                  <span
                    class:published={item.status === "published"}
                    class="status">{item.status.replaceAll("_", " ")}</span
                  >
                </div>
                <dl class="metadata">
                  <div>
                    <dt>Target</dt>
                    <dd>{targetLabel(item)}</dd>
                  </div>
                  <div>
                    <dt>Version</dt>
                    <dd>{item.version}</dd>
                  </div>
                  <div>
                    <dt>Review round</dt>
                    <dd>{item.reviewRound}</dd>
                  </div>
                  <div>
                    <dt>Author</dt>
                    <dd>{item.authorName || "Not attributed"}</dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>
                      {item.source?.name ??
                        `Source #${item.sourceId ?? "missing"}`}
                    </dd>
                  </div>
                  <div>
                    <dt>Source rights</dt>
                    <dd>
                      {item.source?.rightsStatus ?? "not available"} · {item.licenseReference ??
                        "license missing"}
                    </dd>
                  </div>
                </dl>
                {#if item.payload?.wisdomSummary}<p class="summary">
                    {item.payload.wisdomSummary}
                  </p>{/if}
                {#if item.contentType === "wisdom_topic"}
                  <p class="interpretation-type">
                    Interpretation type: <strong
                      >{item.payload?.interpretationType?.replaceAll(
                        "_",
                        " ",
                      ) ?? "missing"}</strong
                    > · This is editorial interpretation, not scripture.
                  </p>
                  {#if item.payload?.wisdomSafetyNote}<p class="safety-summary">
                      Safety note: {item.payload.wisdomSafetyNote}
                    </p>{/if}
                  <p class="mapping-count">
                    {item.payload?.references?.length ?? 0} explicit scripture mappings
                    in this draft
                  </p>
                {/if}

                {#if canWrite && (item.status === "draft" || item.status === "revision_requested")}
                  <details class="edit-details">
                    <summary>Edit this unpublished draft</summary>
                    <form
                      method="POST"
                      action="?/update"
                      use:enhance
                      class="form-grid"
                    >
                      <input type="hidden" name="contentId" value={item.id} />
                      <input
                        type="hidden"
                        name="contentType"
                        value={item.contentType}
                      />
                      <input
                        type="hidden"
                        name="language"
                        value={item.language}
                      />
                      {#if item.contentType === "wisdom_category"}
                        <input
                          type="hidden"
                          name="categorySlug"
                          value={item.categorySlug}
                        />
                      {:else}
                        <input
                          type="hidden"
                          name="topicSlug"
                          value={item.topicSlug}
                        />
                      {/if}
                      <label class="wide"
                        >Localized title<input
                          name="wisdomTitle"
                          value={item.payload?.wisdomTitle ?? ""}
                          required
                          maxlength="240"
                        /></label
                      >
                      <label class="wide"
                        >{item.contentType === "wisdom_category"
                          ? "Localized description"
                          : "Localized summary"}<textarea
                          name="wisdomSummary"
                          rows="3"
                          required>{item.payload?.wisdomSummary ?? ""}</textarea
                        ></label
                      >
                      {#if item.contentType === "wisdom_topic"}
                        <label class="wide"
                          >Interpretation type
                          <select
                            name="interpretationType"
                            value={item.payload?.interpretationType ?? ""}
                            required
                          >
                            <option value="">Choose a type</option>
                            {#each interpretationTypes as [value, label] (value)}<option
                                {value}>{label}</option
                              >{/each}
                          </select>
                        </label>
                        <label class="wide"
                          >Editorial interpretation<textarea
                            name="wisdomBody"
                            rows="6"
                            required>{item.payload?.wisdomBody ?? ""}</textarea
                          ></label
                        >
                        <label class="wide"
                          >Safety note<textarea
                            name="wisdomSafetyNote"
                            rows="3"
                            required
                            >{item.payload?.wisdomSafetyNote ?? ""}</textarea
                          ></label
                        >
                        <label class="wide"
                          >Explicit verse mappings (JSON)<textarea
                            name="references"
                            rows="6"
                            required>{referenceJSON(item)}</textarea
                          ></label
                        >
                        <p class="field-help wide">
                          Mappings remain unpublished until exact canonical
                          revisions and the independent scriptural review are
                          verified.
                        </p>
                      {/if}
                      <label
                        >Registered source ID<input
                          type="number"
                          name="sourceId"
                          min="1"
                          step="1"
                          value={item.sourceId ?? item.source?.id ?? ""}
                          required
                        /></label
                      >
                      <label
                        >Exact license reference<input
                          name="licenseReference"
                          value={item.licenseReference ?? ""}
                          required
                        /></label
                      >
                      <label
                        >Author attribution<input
                          name="authorName"
                          value={item.authorName ?? ""}
                          required
                        /></label
                      >
                      <label class="wide"
                        >Additional attribution<textarea
                          name="editorialAttribution"
                          rows="2">{item.editorialAttribution ?? ""}</textarea
                        ></label
                      >
                      <label class="checkbox wide"
                        ><input
                          type="checkbox"
                          name="isAiAssisted"
                          checked={item.isAiAssisted}
                        /> AI-assisted draft (still requires independent human review)</label
                      >
                      <div class="wide">
                        <button class="secondary-button" type="submit"
                          >Save draft changes</button
                        >
                      </div>
                    </form>
                  </details>
                {/if}

                <div class="workflow-actions">
                  {#if canWrite && (item.status === "draft" || item.status === "revision_requested")}
                    <form method="POST" action="?/submit" use:enhance>
                      <input type="hidden" name="contentId" value={item.id} />
                      <button class="secondary-button" type="submit"
                        >Submit for independent review</button
                      >
                    </form>
                  {/if}
                  {#if (item.status === "submitted_for_review" || item.status === "under_review") && canReviewLanguage}
                    <form
                      method="POST"
                      action="?/review"
                      use:enhance
                      class="review-form"
                    >
                      <input
                        type="hidden"
                        name="contentId"
                        value={item.id}
                      /><input
                        type="hidden"
                        name="reviewType"
                        value="language"
                      />
                      <label
                        >Language review decision<select name="decision"
                          ><option value="approved">Approve</option><option
                            value="revision_requested">Request revision</option
                          ><option value="rejected">Reject</option></select
                        ></label
                      >
                      <label
                        >Reviewer notes<textarea
                          name="comments"
                          rows="2"
                          required
                        ></textarea></label
                      ><button class="secondary-button" type="submit"
                        >Record language review</button
                      >
                    </form>
                  {/if}
                  {#if (item.status === "submitted_for_review" || item.status === "under_review") && canReviewScripture}
                    <form
                      method="POST"
                      action="?/review"
                      use:enhance
                      class="review-form"
                    >
                      <input
                        type="hidden"
                        name="contentId"
                        value={item.id}
                      /><input
                        type="hidden"
                        name="reviewType"
                        value="scriptural"
                      />
                      <label
                        >Scriptural review decision<select name="decision"
                          ><option value="approved">Approve</option><option
                            value="revision_requested">Request revision</option
                          ><option value="rejected">Reject</option></select
                        ></label
                      >
                      <label
                        >Reviewer notes<textarea
                          name="comments"
                          rows="2"
                          required
                        ></textarea></label
                      ><button class="secondary-button" type="submit"
                        >Record scriptural review</button
                      >
                    </form>
                  {/if}
                  {#if canPublish && item.status === "approved"}
                    <form method="POST" action="?/publish" use:enhance>
                      <input type="hidden" name="contentId" value={item.id} />
                      <button class="primary-button" type="submit"
                        >Publish approved content</button
                      >
                    </form>
                  {/if}
                  {#if canPublish && item.status !== "archived" && item.status !== "unpublished"}
                    <form method="POST" action="?/archive" use:enhance>
                      <input type="hidden" name="contentId" value={item.id} />
                      <input
                        type="hidden"
                        name="unpublish"
                        value={item.status === "published" ? "true" : "false"}
                      />
                      <button class="quiet-button" type="submit"
                        >{item.status === "published"
                          ? "Unpublish"
                          : "Archive"}</button
                      >
                    </form>
                  {/if}
                </div>
              </article>
            {/each}
          </div>
        {/if}
      </section>
    {/if}
  </div>
</main>

<style>
  .editorial-page {
    min-height: 75vh;
    padding: 2rem 0 5rem;
  }
  .editorial-shell {
    max-width: 76rem;
  }
  .eyebrow {
    margin: 0 0 0.45rem;
    color: var(--color-bronze);
    font-size: 0.72rem;
    font-weight: 750;
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }
  h1,
  h2,
  h3 {
    color: var(--ink);
    font-family: var(--font-display), Georgia, serif;
    font-weight: 500;
    letter-spacing: -0.025em;
  }
  h1 {
    margin: 0.2rem 0 0.65rem;
    font-size: clamp(2.1rem, 5vw, 3.4rem);
  }
  h2 {
    margin: 0.2rem 0 0.4rem;
    font-size: 1.7rem;
  }
  h3 {
    margin: 0.2rem 0;
    font-size: 1.35rem;
  }
  .intro {
    max-width: 55rem;
    margin: 0 0 1.5rem;
    color: var(--ink-muted);
    line-height: 1.7;
  }
  .notice,
  .login-panel,
  .identity-bar,
  .editor-card,
  .queue-card {
    border: 1px solid var(--border);
    border-radius: 1rem;
    background: var(--surface-raised);
  }
  .notice {
    margin: 1rem 0;
    padding: 1rem 1.2rem;
    line-height: 1.6;
  }
  .notice h2 {
    font-size: 1.25rem;
  }
  .error {
    border-color: var(--status-error-border);
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .success {
    border-color: var(--status-success-border);
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .warning {
    color: var(--ink-muted);
    background: var(--surface-status-warning);
  }
  .login-panel {
    max-width: 44rem;
    padding: 1.4rem;
  }
  .login-panel p,
  .workflow-note {
    color: var(--ink-muted);
    font-size: 0.9rem;
    line-height: 1.7;
  }
  .identity-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.2rem;
  }
  .identity-bar div {
    display: grid;
    gap: 0.18rem;
  }
  .identity-bar span,
  .identity-bar small {
    color: var(--ink-muted);
    font-size: 0.8rem;
  }
  .create-section,
  .queue-section {
    margin-top: 2.4rem;
  }
  .section-heading {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.8rem;
  }
  .section-heading .eyebrow {
    margin: 0;
  }
  .count {
    color: var(--ink-muted);
    font-size: 0.82rem;
  }
  .workflow-note {
    max-width: 62rem;
  }
  .create-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 1rem;
  }
  .editor-card {
    padding: 1rem 1.1rem;
  }
  summary {
    color: var(--ink);
    font-weight: 720;
    cursor: pointer;
  }
  details[open] summary {
    margin-bottom: 1rem;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.9rem;
  }
  label {
    display: grid;
    gap: 0.35rem;
    color: var(--ink);
    font-size: 0.82rem;
    font-weight: 650;
  }
  input,
  select,
  textarea {
    width: 100%;
    min-width: 0;
    border: 1px solid var(--border-strong);
    border-radius: 0.55rem;
    padding: 0.62rem 0.7rem;
    color: var(--ink);
    background: var(--surface);
    font: inherit;
    font-weight: 400;
  }
  textarea {
    resize: vertical;
    line-height: 1.55;
  }
  input:focus-visible,
  select:focus-visible,
  textarea:focus-visible,
  button:focus-visible,
  summary:focus-visible {
    outline: 3px solid var(--color-bronze);
    outline-offset: 2px;
  }
  .wide {
    grid-column: 1/-1;
  }
  .checkbox {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  .checkbox input {
    width: 1rem;
    height: 1rem;
  }
  .field-help {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.76rem;
    line-height: 1.6;
  }
  .field-help strong {
    color: var(--ink);
  }
  .primary-button,
  .secondary-button,
  .quiet-button {
    min-height: 2.5rem;
    border: 1px solid var(--color-bronze);
    border-radius: 999px;
    padding: 0.55rem 1rem;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 720;
    cursor: pointer;
  }
  .primary-button {
    color: var(--button-foreground);
    background: var(--color-gold);
  }
  .secondary-button {
    color: var(--color-bronze);
    background: transparent;
  }
  .quiet-button {
    border-color: var(--border-strong);
    color: var(--ink-muted);
    background: transparent;
  }
  .empty-state {
    border: 1px dashed var(--border-strong);
    border-radius: 0.9rem;
    padding: 1.2rem;
    color: var(--ink-muted);
    line-height: 1.7;
  }
  .queue-list {
    display: grid;
    gap: 1rem;
  }
  .queue-card {
    padding: 1.1rem 1.2rem;
  }
  .queue-topline {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: 1rem;
  }
  .queue-topline .eyebrow {
    margin-bottom: 0.35rem;
  }
  .status {
    flex: 0 0 auto;
    border-radius: 999px;
    padding: 0.3rem 0.65rem;
    color: var(--ink-muted);
    background: var(--surface-status-neutral);
    font-size: 0.7rem;
    font-weight: 750;
    text-transform: capitalize;
  }
  .status.published {
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .metadata {
    display: flex;
    flex-wrap: wrap;
    gap: 0.7rem 1.3rem;
    margin: 0.9rem 0;
  }
  .metadata div {
    display: grid;
    gap: 0.12rem;
  }
  .metadata dt {
    color: var(--ink-soft);
    font-size: 0.66rem;
    font-weight: 750;
    text-transform: uppercase;
  }
  .metadata dd {
    margin: 0;
    color: var(--ink);
    font-size: 0.78rem;
  }
  .summary,
  .safety-summary,
  .interpretation-type,
  .mapping-count {
    color: var(--ink-muted);
    font-size: 0.84rem;
    line-height: 1.65;
  }
  .summary {
    white-space: pre-wrap;
  }
  .interpretation-type {
    padding: 0.65rem 0.8rem;
    border-left: 2px solid var(--color-bronze);
    background: var(--surface);
  }
  .mapping-count {
    font-weight: 700;
  }
  .edit-details {
    margin-top: 1rem;
    border-top: 1px solid var(--border);
    padding-top: 0.9rem;
  }
  .workflow-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.7rem;
    margin-top: 1rem;
  }
  .workflow-actions form {
    display: grid;
    gap: 0.5rem;
  }
  .review-form {
    width: min(100%, 28rem);
    border: 1px solid var(--border);
    border-radius: 0.7rem;
    padding: 0.8rem;
  }
  @media (max-width: 800px) {
    .create-grid {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 560px) {
    .editorial-page {
      padding-top: 1rem;
    }
    .identity-bar {
      align-items: flex-start;
    }
    .metadata {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .form-grid {
      grid-template-columns: 1fr;
    }
    .wide {
      grid-column: auto;
    }
    .queue-topline {
      flex-direction: column;
    }
  }
</style>
