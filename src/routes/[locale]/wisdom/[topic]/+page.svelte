<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from "./$types";
  import type { Locale } from "$lib/types/locale";
  import { localizePath } from "$lib/types/locale";
  import { wisdomCategories } from "$lib/data/topics";
  import { translate } from "$lib/i18n/messages";
  import VerseCard from "$lib/components/scripture/VerseCard.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import Seo from "$lib/components/layout/Seo.svelte";
  import PageHero from "$lib/components/layout/PageHero.svelte";
  import SavedContentAction from "$lib/components/journey/SavedContentAction.svelte";
  import { recordPersonalEntityViewed } from "$lib/stores/reading-progress";
  export let data: PageData;
  $: locale = data.locale as Locale;
  $: topic = data.topic;
  $: category = wisdomCategories.find(
    (item) => item.slug === topic.categorySlug,
  );
  $: title = topic.title ?? translate(locale, "ui.contentUnavailable");
  onMount(() => { void recordPersonalEntityViewed('topic', topic.slug); });
  function formatDate(value: string): string {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value));
  }
</script>

<Seo
  {title}
  description={topic.summary ?? translate(locale, "ui.contentUnavailable")}
  {locale}
  path={`/${locale}/wisdom/${topic.slug}`}
/>
<main id="main-content" class="page-surface topic-page">
  <PageHero
    className="wisdom-detail-hero"
    eyebrow={`${translate(locale, "nav.wisdom")} · ${topic.contentStatus === "provisional" ? translate(locale, "ui.provisionalDraft") : translate(locale, "ui.available")}`}
    title={title}
    titleLanguage={topic.titleLanguage ?? locale}
    description={(topic.contentPublished || topic.contentStatus === "provisional") && topic.summary ? topic.summary : translate(locale, "ui.contentUnavailable")}
  >
    <svelte:fragment slot="leading">
      <nav class="page-hero__breadcrumb" aria-label={translate(locale, "nav.wisdom")}>
        <a href={localizePath(locale, "/wisdom")}>{translate(locale, "nav.wisdom")}</a>
        {#if category}
          <span aria-hidden="true">/</span>
          <a href={localizePath(locale, `/wisdom/category/${category.slug}`)} lang={locale === "en" ? "en" : locale}>
            {locale === "en" ? category.titleEn : translate(locale, "ui.contentUnavailable")}
          </a>
        {/if}
        <span aria-hidden="true">/</span>
        <span aria-current="page" lang={topic.titleLanguage ?? locale}>{title}</span>
      </nav>
    </svelte:fragment>
  </PageHero>
  <section class="page-width wisdom-detail-content">
    <article class="wisdom-reading-column topic-article">
    {#if (topic.contentPublished || topic.contentStatus === "provisional") && topic.summary}
      <section
        class="interpretation"
        aria-label={translate(locale, "ui.explanation")}
      >
        <p lang={locale}>{topic.body}</p>
      </section>
      {#if topic.reflection}<aside class="safety-note" lang={locale}><strong>{translate(locale, "ui.reflection")}</strong><p>{topic.reflection}</p></aside>{/if}
      {#if topic.safetyNote}<aside class="safety-note" lang={locale}>
          <p>{topic.safetyNote}</p>
        </aside>{/if}
      {#if topic.source}
        <aside
          class="source-attribution"
          aria-label={translate(locale, "ui.attribution")}
        >
          {#if topic.author}<p>
              <strong>{translate(locale, "ui.author")}:</strong>
              {topic.author}
            </p>{/if}
          <p>
            <strong>{translate(locale, "ui.source")}:</strong>
            <a href={topic.source.url} target="_blank" rel="noreferrer"
              >{topic.source.name}</a
            >{#if topic.source.citation}
              · {topic.source.citation}{/if}
          </p>
          <p>
            <strong>{translate(locale, "ui.sourceAttribution")}:</strong>
            {topic.source.attribution}
          </p>
          {#if topic.attribution}<p>
              <strong>{translate(locale, "ui.attribution")}:</strong>
              {topic.attribution}
            </p>{/if}
          <p>
            <strong>{translate(locale, "ui.license")}:</strong>
            {topic.source.license}
          </p>
          {#if topic.isAiAssisted}<p>
              {translate(locale, "ui.aiAssisted")}
            </p>{/if}
        </aside>
      {/if}
    {/if}
    {#if topic.contentPublished}
      <SavedContentAction {locale} entityType="topic" entityId={topic.slug} itemLabel={title} />
    {/if}
    <div class="editorial-note">
      <span aria-hidden="true">i</span>
      <p>{translate(locale, "wisdom.referenceNote")}</p>
    </div>
    <section class="references" aria-labelledby="references-title">
      <div class="reference-heading">
        <p class="eyebrow">{translate(locale, "ui.references")}</p>
        <h2 id="references-title">{translate(locale, "ui.references")}</h2>
      </div>
      {#if topic.contentPublished && topic.references.length}
        <ol class="reference-list">
          {#each topic.references as reference (`${reference.chapter}:${reference.verse}`)}
            <li class="reference-item">
              <VerseCard
                {locale}
                chapter={reference.chapter}
                verse={reference.verse}
                compact
              />
              <div class="traceability" lang={locale}>
                <p>
                  <strong>{translate(locale, "wisdom.edition")}:</strong>
                  {reference.editionTitle} · {reference.editionReference}{#if reference.sourceReference}
                    · {reference.sourceReference}{/if}
                </p>
                <p>
                  <strong>{translate(locale, "ui.source")}:</strong>
                  {#if reference.sourceUrl}<a
                      href={reference.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      >{reference.sourceTitle} · {reference.sourceCitation}
                      <span aria-hidden="true">↗</span></a
                    >{:else}{reference.sourceTitle} · {reference.sourceCitation}{/if}
                  · {reference.sourcePublisher}
                </p>
                <p>
                  <strong>{translate(locale, "ui.sourceAttribution")}:</strong>
                  {reference.sourceAttribution}
                </p>
                <p>
                  <strong>{translate(locale, "ui.license")}:</strong>
                  {reference.sourceLicense}{#if reference.sourceLicenseUrl}
                    · <a
                      href={reference.sourceLicenseUrl}
                      target="_blank"
                      rel="noreferrer">{reference.sourceLicenseUrl}</a
                    >{/if}
                </p>
                <p class="mapping-note">
                  <strong
                    >{translate(locale, "wisdom.mappingRationale")}:</strong
                  >
                  {reference.mappingRationale}
                </p>
                <details class="verification-details">
                  <summary
                    >{translate(
                      locale,
                      "wisdom.scriptureVerification",
                    )}</summary
                  >
                  <div class="verification-record">
                    <p>
                      <strong
                        >{translate(
                          locale,
                          "wisdom.canonicalRevision",
                        )}:</strong
                      >
                      {reference.canonicalRevisionId}
                    </p>
                    <p>
                      <strong
                        >{translate(locale, "wisdom.canonicalDigest")}:</strong
                      > <code>{reference.canonicalContentSha256}</code>
                    </p>
                    <p>
                      <strong
                        >{translate(locale, "wisdom.sourceRevision")}:</strong
                      >
                      {reference.editionSourceRevision}
                    </p>
                    <p>
                      <strong
                        >{translate(
                          locale,
                          "wisdom.scriptureVerification",
                        )}:</strong
                      >
                      {reference.scriptureVerifiedBy} ·
                      <time datetime={reference.scriptureVerifiedAt}
                        >{formatDate(reference.scriptureVerifiedAt)}</time
                      >
                    </p>
                    <p>
                      <strong
                        >{translate(
                          locale,
                          "wisdom.verificationMethod",
                        )}:</strong
                      >
                      {reference.scriptureVerificationMethod}
                    </p>
                    <p>
                      <strong
                        >{translate(
                          locale,
                          "wisdom.verificationEvidence",
                        )}:</strong
                      >
                      {reference.scriptureVerificationEvidence}
                    </p>
                    <p>
                      <strong
                        >{translate(locale, "wisdom.mappingReview")}:</strong
                      >
                      {reference.mappingReviewedBy} ·
                      <time datetime={reference.mappingReviewedAt}
                        >{formatDate(reference.mappingReviewedAt)}</time
                      >
                    </p>
                  </div>
                </details>
              </div>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="pending" role="status">
          {translate(locale, "ui.contentUnavailable")}
        </p>
      {/if}
    </section>
    <div class="return">
      <Button
        href={category
          ? localizePath(locale, `/wisdom/category/${category.slug}`)
          : localizePath(locale, "/wisdom")}
        variant="outline"
        >← {category && locale === "en"
          ? category.titleEn
          : translate(locale, "nav.wisdom")}</Button
      >
    </div>
    </article>
  </section>
</main>

<style>
  .topic-page {
    min-height: 70vh;
    padding-bottom: 5rem;
  }
  .wisdom-detail-content { padding-block: clamp(2rem, 5vw, 3.5rem) 1rem; }
  .wisdom-reading-column { width: min(100%, 58rem); margin-inline: auto; min-width: 0; }
  .topic-article { padding-top: 0; }
  .eyebrow {
    margin: 0 0 0.9rem;
  }
  .interpretation {
    margin-top: 0.7rem;
    border-left: 2px solid var(--color-bronze);
    padding: 0.3rem 0 0.3rem 1.15rem;
  }
  .interpretation p {
    margin: 0;
    color: var(--ink);
    font:
      400 1.06rem/1.85 var(--font-body),
      serif;
    white-space: pre-wrap;
  }
  .safety-note {
    margin-top: 1rem;
    border: 1px solid var(--border);
    border-radius: 0.7rem;
    padding: 0.8rem 1rem;
    color: var(--ink-muted);
    background: var(--surface-status-warning);
  }
  .safety-note p {
    margin: 0;
    font-size: 0.83rem;
    line-height: 1.65;
  }
  .source-attribution {
    display: grid;
    gap: 0.4rem;
    margin: 1.2rem 0;
    border: 1px solid var(--border);
    border-radius: 0.8rem;
    padding: 1rem;
    color: var(--ink-muted);
    background: var(--surface-raised);
    font-size: 0.8rem;
    line-height: 1.65;
  }
  .source-attribution p {
    margin: 0;
  }
  .source-attribution a {
    color: var(--color-bronze);
    text-underline-offset: 0.15em;
    overflow-wrap: anywhere;
  }
  .editorial-note {
    display: flex;
    gap: 0.8rem;
    margin: 1.6rem 0 2.7rem;
    border: 1px solid var(--border);
    border-radius: 0.8rem;
    padding: 1rem;
    color: var(--ink-muted);
    background: var(--surface-inset);
  }
  .editorial-note span {
    display: grid;
    width: 1.3rem;
    height: 1.3rem;
    flex: 0 0 auto;
    place-items: center;
    border: 1px solid var(--border-strong);
    border-radius: 50%;
    font-family: var(--font-display), Georgia, serif;
    font-size: 0.78rem;
  }
  .editorial-note p,
  .pending {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.7;
  }
  .reference-heading .eyebrow {
    margin: 0 0 0.35rem;
  }
  h2 {
    margin: 0 0 1rem;
    font:
      500 1.8rem/1.2 var(--font-display),
      Georgia,
      serif;
  }
  .reference-list {
    display: grid;
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .reference-item {
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    padding: 0.75rem 1rem;
    background: var(--surface-raised);
  }
  .traceability {
    display: grid;
    gap: 0.35rem;
    margin: 0.5rem 0 0 4rem;
    border-top: 1px solid var(--border);
    padding: 0.7rem 0 0.2rem;
    color: var(--ink-muted);
    font-size: 0.78rem;
    line-height: 1.55;
  }
  .traceability p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .traceability a {
    width: max-content;
    max-width: 100%;
    color: var(--color-bronze);
    font-weight: 650;
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }
  .mapping-note {
    color: var(--ink);
    font-size: 0.84rem;
  }
  .verification-details {
    margin-top: 0.25rem;
    border-top: 1px solid var(--border);
    padding-top: 0.4rem;
  }
  .verification-details summary {
    width: max-content;
    max-width: 100%;
    color: var(--color-bronze);
    font-weight: 650;
    cursor: pointer;
  }
  .verification-record {
    display: grid;
    gap: 0.35rem;
    margin-top: 0.5rem;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }
  .verification-record p {
    margin: 0;
  }
  .verification-record code {
    overflow-wrap: anywhere;
    font-size: 0.68rem;
  }
  .return {
    margin-top: 2.5rem;
  }
  @media (max-width: 650px) { .traceability { margin-left: 0; } }
</style>
