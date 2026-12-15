<script lang="ts">
  import type { PageData } from "./$types";
  import type { Locale } from "$lib/types/locale";
  import { localizePath } from "$lib/types/locale";
  import { wisdomCategories } from "$lib/data/topics";
  import { translate } from "$lib/i18n/messages";
  import VerseCard from "$lib/components/scripture/VerseCard.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import Seo from "$lib/components/layout/Seo.svelte";
  export let data: PageData;
  $: locale = data.locale as Locale;
  $: topic = data.topic;
  $: category = wisdomCategories.find(
    (item) => item.slug === topic.categorySlug,
  );
  $: title = topic.title ?? translate(locale, "ui.contentUnavailable");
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
  <div class="reading-width breadcrumb">
    <a href={localizePath(locale, "/wisdom")}
      >{translate(locale, "nav.wisdom")}</a
    ><span aria-hidden="true">/</span>
    {#if category}<a
        href={localizePath(locale, `/wisdom/category/${category.slug}`)}
        lang={locale === "en" ? "en" : locale}
        >{locale === "en"
          ? category.titleEn
          : translate(locale, "ui.contentUnavailable")}</a
      ><span aria-hidden="true">/</span>{/if}
    <span lang={topic.titleLanguage ?? locale}>{title}</span>
  </div>
  <article class="reading-width topic-article">
    <p class="eyebrow">
      {translate(locale, "nav.wisdom")} · {topic.contentStatus === "provisional" ? "PROVISIONAL · AI-ASSISTED DRAFT" : translate(locale, "ui.available")}
    </p>
    <span class="topic-symbol" aria-hidden="true">✺</span>
    <h1 lang={topic.titleLanguage ?? locale}>{title}</h1>
    {#if (topic.contentPublished || topic.contentStatus === "provisional") && topic.summary}
      <p class="lead" lang={locale}>{topic.summary}</p>
      {#if topic.interpretationType}<p class="interpretation-label">
          {translate(locale, "ui.explanation")}:
          <span lang="en">{topic.interpretationType.replaceAll("_", " ")}</span>
        </p>{/if}
      <section
        class="interpretation"
        aria-label={translate(locale, "ui.explanation")}
      >
        <p lang={locale}>{topic.body}</p>
      </section>
      {#if topic.reflection}<aside class="safety-note" lang={locale}><strong>For reflection</strong><p>{topic.reflection}</p></aside>{/if}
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
    {:else}
      <p class="lead">{translate(locale, "ui.contentUnavailable")}</p>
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
</main>

<style>
  .topic-page {
    min-height: 70vh;
    padding-bottom: 5rem;
  }
  .breadcrumb {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
    padding-block: 1.2rem;
    color: var(--ink-soft);
    font-size: 0.82rem;
  }
  .breadcrumb a {
    color: var(--color-bronze);
    text-decoration: none;
  }
  .topic-article {
    padding-top: 2rem;
  }
  .eyebrow {
    margin: 0 0 0.9rem;
  }
  .topic-symbol {
    color: var(--color-bronze);
    font-size: 2rem;
  }
  h1 {
    max-width: 46rem;
    margin: 0.5rem 0 0.8rem;
    font:
      650 clamp(2.4rem, 5vw, 3.75rem)/1.06 var(--font-display),
      Georgia,
      serif;
    letter-spacing: -0.055em;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  .lead {
    max-width: 44rem;
    margin: 0;
    color: var(--ink-muted);
    font-size: 1.12rem;
    line-height: 1.8;
  }
  .interpretation-label {
    margin: 1.1rem 0 0.4rem;
    color: var(--ink-soft);
    font-size: 0.8rem;
  }
  .interpretation-label span {
    font-weight: 700;
    text-transform: capitalize;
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
  @media (max-width: 650px) {
    .topic-article {
      padding-top: 1rem;
    }
    .traceability {
      margin-left: 0;
    }
  }
</style>
