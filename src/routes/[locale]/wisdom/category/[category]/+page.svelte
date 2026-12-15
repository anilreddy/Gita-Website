<script lang="ts">
  import type { PageData } from "./$types";
  import type { Locale } from "$lib/types/locale";
  import { localizePath } from "$lib/types/locale";
  import { translate } from "$lib/i18n/messages";
  import WisdomGrid from "$lib/components/wisdom/WisdomGrid.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import Seo from "$lib/components/layout/Seo.svelte";
  export let data: PageData;
  $: locale = data.locale as Locale;
  $: category = data.category;
  $: title = category.title ?? translate(locale, "ui.contentUnavailable");
</script>

<Seo
  {title}
  description={category.description ??
    translate(locale, "ui.contentUnavailable")}
  {locale}
  path={`/${locale}/wisdom/category/${category.slug}`}
/>
<main id="main-content" class="page-surface category-page">
  <div class="reading-width breadcrumb">
    <a href={localizePath(locale, "/wisdom")}
      >{translate(locale, "nav.wisdom")}</a
    ><span aria-hidden="true">/</span><span
      lang={category.titleLanguage ?? locale}>{title}</span
    >
  </div>
  <article class="reading-width category-article">
    <p class="eyebrow">
      {translate(locale, "nav.wisdom")} · {translate(locale, "ui.available")}
    </p>
    <span class="category-symbol" aria-hidden="true">✺</span>
    <h1 lang={category.titleLanguage ?? locale}>{title}</h1>
    {#if category.contentPublished && category.description}
      <p class="lead" lang={locale}>{category.description}</p>
    {:else}
      <p class="lead">{translate(locale, "ui.contentUnavailable")}</p>
    {/if}
    {#if category.contentPublished && category.source}
      <aside
        class="source-attribution"
        aria-label={translate(locale, "ui.attribution")}
      >
        {#if category.author}<p>
            <strong>{translate(locale, "ui.author")}:</strong>
            {category.author}
          </p>{/if}
        <p>
          <strong>{translate(locale, "ui.source")}:</strong>
          {#if category.source.url}<a
              href={category.source.url}
              target="_blank"
              rel="noreferrer">{category.source.name}</a
            >{:else}{category.source.name}{/if}{#if category.source.citation}
            · {category.source.citation}{/if}
        </p>
        <p>
          <strong>{translate(locale, "ui.sourceAttribution")}:</strong>
          {category.source.attribution}
        </p>
        {#if category.attribution}<p>
            <strong>{translate(locale, "ui.attribution")}:</strong>
            {category.attribution}
          </p>{/if}
        <p>
          <strong>{translate(locale, "ui.license")}:</strong>
          {category.source.license}
        </p>
        {#if category.isAiAssisted}<p>
            {translate(locale, "ui.aiAssisted")}
          </p>{/if}
      </aside>
    {/if}
    <div class="editorial-note">
      <span aria-hidden="true">i</span>
      <p>{translate(locale, "wisdom.referenceNote")}</p>
    </div>
    <section class="topics" aria-labelledby="topics-title">
      <div class="topic-heading">
        <p class="eyebrow">{translate(locale, "nav.wisdom")}</p>
        <h2 id="topics-title">{translate(locale, "home.topicsTitle")}</h2>
      </div>
      {#if category.topics.length}
        <WisdomGrid topics={category.topics} {locale} />
      {:else}
        <p class="empty" role="status">
          {translate(locale, "ui.contentUnavailable")}
        </p>
      {/if}
    </section>
    <div class="return">
      <Button href={localizePath(locale, "/wisdom")} variant="outline"
        >← {translate(locale, "nav.wisdom")}</Button
      >
    </div>
  </article>
</main>

<style>
  .category-page {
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
  .category-article {
    padding-top: 2rem;
  }
  .eyebrow {
    margin: 0 0 0.9rem;
  }
  .category-symbol {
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
  .empty {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.7;
  }
  .topic-heading .eyebrow {
    margin: 0 0 0.35rem;
  }
  h2 {
    margin: 0 0 1rem;
    font:
      500 1.8rem/1.2 var(--font-display),
      Georgia,
      serif;
  }
  .return {
    margin-top: 2.5rem;
  }
  @media (max-width: 650px) {
    .category-article {
      padding-top: 1rem;
    }
  }
</style>
