<script lang="ts">
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { onMount, tick } from "svelte";
  import { get } from "svelte/store";
  import type { PageData } from "./$types";
  import {
    LOCALE_NATIVE_NAMES,
    localizePath,
    type Locale,
  } from "$lib/types/locale";
  import { translate } from "$lib/i18n/messages";
  import { assistantText } from "$lib/i18n/assistant";
  import {
    assistantApi,
    AssistantApiError,
    type AssistantCitation,
    type AssistantSuggestion,
    type AssistantTurn,
  } from "$lib/services/assistant";
  import {
    bookmarkEntries,
    privateVerseNotes,
    savePrivateNote,
    toggleBookmark,
  } from "$lib/stores/bookmarks";
  import { markVerseVisited } from "$lib/stores/reading-progress";
  import {
    BookMarked,
    Bookmark,
    Bot,
    ExternalLink,
    Trash2,
  } from "@lucide/svelte";
  import Seo from "$lib/components/layout/Seo.svelte";

  export let data: PageData;

  const maxStoredTurns = 20;
  let locale: Locale = data.locale as Locale;
  let reference: { chapter: number; verse: number } | null =
    data.reference ?? null;
  let question = "";
  let turns: AssistantTurn[] = [];
  let suggestions: AssistantSuggestion[] = [];
  let available = false;
  let statusChecked = false;
  let sending = false;
  let notice = "";
  let reflection = "";
  let reflectionDirty = false;
  let reflectionNotice = "";
  let sessionId = "";
  let storageKey = "";
  let loadedLocale: Locale | null = null;
  let localeGeneration = 0;
  let conversationGeneration = 0;
  let questionInput: HTMLTextAreaElement;
  let messagesList: HTMLOListElement | undefined;
  let savingReflection = false;

  $: locale = data.locale as Locale;
  $: if (browser && loadedLocale !== locale) activateLocale();
  $: if (
    data.reference?.chapter !== reference?.chapter ||
    data.reference?.verse !== reference?.verse
  ) {
    reference = data.reference ?? null;
    if (browser && reference)
      markVerseVisited(reference.chapter, reference.verse);
    reflection = "";
    reflectionDirty = false;
    reflectionNotice = "";
  }
  $: isSaved = Boolean(
    reference &&
    $bookmarkEntries.some(
      (item) => item.id === `${reference?.chapter}:${reference?.verse}`,
    ),
  );
  $: savedReflection = reference
    ? $privateVerseNotes.find(
        (item) => item.id === `${reference?.chapter}:${reference?.verse}`,
      )
    : undefined;
  $: if (savedReflection && reflection === "" && !reflectionDirty)
    reflection = savedReflection.body;

  onMount(() => activateLocale());

  function activateLocale() {
    if (!browser || loadedLocale === locale) return;
    loadedLocale = locale;
    localeGeneration++;
    storageKey = `gita.assistant.conversation.v1.${locale}`;
    notice = "";
    question = "";
    sending = false;
    available = false;
    statusChecked = false;
    suggestions = fallbackSuggestions(locale);
    try {
      const stored = JSON.parse(
        sessionStorage.getItem(storageKey) ?? "[]",
      ) as unknown;
      turns = normalizeTurns(stored).slice(-maxStoredTurns);
    } catch {
      turns = [];
    }
    sessionId = getSessionId();
    if (reference) markVerseVisited(reference.chapter, reference.verse);
    void checkAvailability(locale, localeGeneration);
  }

  async function checkAvailability(language: Locale, generation: number) {
    try {
      const status = await assistantApi.status();
      if (generation !== localeGeneration) return;
      available = status.enabled && status.supportedLocales.includes(language);
    } catch {
      if (generation !== localeGeneration) return;
      available = false;
    }
    statusChecked = true;
    try {
      const response = await assistantApi.suggestions(language);
      if (generation !== localeGeneration) return;
      suggestions = response.items;
    } catch {
      if (generation !== localeGeneration) return;
      suggestions = fallbackSuggestions(language);
    }
  }

  function fallbackSuggestions(language: Locale): AssistantSuggestion[] {
    return [
      { id: "verse-context", text: assistantText(language, "suggestionVerse") },
      {
        id: "chapter-context",
        text: assistantText(language, "suggestionChapter"),
      },
      {
        id: "reflection",
        text: assistantText(language, "suggestionReflection"),
      },
    ];
  }

  function normalizeTurns(value: unknown): AssistantTurn[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item): AssistantTurn[] => {
      if (!item || typeof item !== "object") return [];
      const turn = item as Partial<AssistantTurn>;
      if (
        (turn.role !== "user" && turn.role !== "assistant") ||
        typeof turn.content !== "string" ||
        turn.content.length > 12000
      )
        return [];
      const citations = Array.isArray(turn.citations)
        ? turn.citations.filter(isCitation)
        : undefined;
      return [
        {
          role: turn.role,
          content: turn.content,
          ...(citations ? { citations } : {}),
        },
      ];
    });
  }

  function isCitation(value: unknown): value is AssistantCitation {
    if (!value || typeof value !== "object") return false;
    const item = value as Partial<AssistantCitation>;
    return (
      typeof item.id === "string" &&
      /^S[1-9][0-9]*$/.test(item.id) &&
      typeof item.recordId === "string" &&
      typeof item.kind === "string" &&
      typeof item.title === "string" &&
      typeof item.href === "string" &&
      typeof item.sourceName === "string" &&
      typeof item.license === "string" &&
      typeof item.attribution === "string" &&
      typeof item.language === "string" &&
      typeof item.published === "boolean" &&
      typeof item.verified === "boolean" &&
      typeof item.rightsCleared === "boolean"
    );
  }

  function getSessionId(): string {
    const key = "gita.assistant.session.v1";
    try {
      const saved = sessionStorage.getItem(key);
      if (saved && /^[A-Za-z0-9_-]{16,128}$/.test(saved)) return saved;
      const generated =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : Array.from(crypto.getRandomValues(new Uint8Array(24)), (item) =>
              item.toString(16).padStart(2, "0"),
            ).join("");
      sessionStorage.setItem(key, generated);
      return generated;
    } catch {
      return "";
    }
  }

  function persistTurns() {
    if (!browser || !storageKey) return;
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify(turns.slice(-maxStoredTurns)),
      );
    } catch {
      // The conversation remains usable in memory when tab storage is blocked.
    }
  }

  function setSuggestion(value: string) {
    question = value;
    questionInput?.focus();
  }

  async function submitQuestion(event: SubmitEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || sending || !available) return;

    const requestLocale = locale;
    const requestGeneration = localeGeneration;
    const requestConversationGeneration = conversationGeneration;
    const history: Array<Pick<AssistantTurn, "role" | "content">> = turns
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    const userTurn: AssistantTurn = { role: "user", content: text };
    turns = [...turns, userTurn].slice(-maxStoredTurns);
    void scrollMessagesToBottom();
    question = "";
    notice = "";
    sending = true;
    persistTurns();
    if (reference) markVerseVisited(reference.chapter, reference.verse);

    try {
      const result = await assistantApi.chat(
        {
          locale: requestLocale,
          question: text,
          history,
          ...(reference ? { reference } : {}),
        },
        sessionId,
      );
      if (
        requestGeneration === localeGeneration &&
        requestConversationGeneration === conversationGeneration
      ) {
        const assistantTurn: AssistantTurn = {
          role: "assistant",
          content: result.answer,
          citations: result.citations.filter(isCitation),
        };
        turns = [...turns, assistantTurn].slice(-maxStoredTurns);
        void scrollMessagesToBottom();
        persistTurns();
      }
    } catch (error) {
      if (
        requestGeneration === localeGeneration &&
        requestConversationGeneration === conversationGeneration
      )
        notice = localizedError(error);
    } finally {
      if (
        requestGeneration === localeGeneration &&
        requestConversationGeneration === conversationGeneration
      )
        sending = false;
    }
  }

  async function scrollMessagesToBottom() {
    await tick();
    if (messagesList) messagesList.scrollTop = messagesList.scrollHeight;
  }

  function localizedError(error: unknown): string {
    if (!(error instanceof AssistantApiError))
      return assistantText(locale, "errorGeneric");
    switch (error.code) {
      case "assistant_evidence_unavailable":
        return assistantText(locale, "errorEvidence");
      case "assistant_rate_limit_exceeded":
        return assistantText(locale, "errorRateLimit");
      case "assistant_provider_busy":
      case "assistant_provider_unavailable":
      case "assistant_not_configured":
      case "assistant_unavailable":
        return assistantText(locale, "errorProvider");
      case "assistant_answer_unverified":
        return assistantText(locale, "errorUnverified");
      default:
        return assistantText(locale, "errorGeneric");
    }
  }

  function clearConversation() {
    conversationGeneration++;
    turns = [];
    notice = "";
    sending = false;
    persistTurns();
  }

  async function toggleSavedVerse() {
    if (!reference) return;
    await toggleBookmark(reference.chapter, reference.verse);
  }

  async function saveReflection() {
    if (!reference || savingReflection) return;
    const body = reflection.trim();
    const removing = !body;
    if (removing && !savedReflection) return;

    const targetChapter = reference.chapter;
    const targetVerse = reference.verse;
    const noteId = `${targetChapter}:${targetVerse}`;
    savingReflection = true;
    reflectionNotice = "";
    try {
      const saved = await savePrivateNote(targetChapter, targetVerse, body);
      const remainsStored = get(privateVerseNotes).some(
        (note) => note.id === noteId,
      );
      if (
        reference?.chapter !== targetChapter ||
        reference?.verse !== targetVerse
      )
        return;
      const savedSuccessfully = removing
        ? !remainsStored
        : saved && remainsStored;
      reflectionNotice = assistantText(
        locale,
        savedSuccessfully
          ? removing
            ? "reflectionDeleted"
            : "reflectionSaved"
          : "reflectionFailed",
      );
      if (savedSuccessfully) reflectionDirty = false;
    } catch {
      if (
        reference?.chapter === targetChapter &&
        reference?.verse === targetVerse
      )
        reflectionNotice = assistantText(locale, "reflectionFailed");
    } finally {
      savingReflection = false;
    }
  }

  async function removeVerseContext() {
    await goto(localizePath(locale, "/assistant"), { replaceState: true });
  }

  function safeCitationHref(href: string): string | null {
    const route = new RegExp(
      `^/${locale}/(?:gita/chapter-(?:[1-9]|1[0-8])(?:/verse-[1-9][0-9]{0,2})?|wisdom/[a-z0-9]+(?:-[a-z0-9]+)*)$`,
    );
    return route.test(href) ? href : null;
  }

  function citationKind(kind: string): string {
    switch (kind) {
      case "translation":
        return assistantText(locale, "kindTranslation");
      case "explanation":
        return assistantText(locale, "kindExplanation");
      case "word_meanings":
        return assistantText(locale, "kindWordMeaning");
      case "sanskrit":
        return assistantText(locale, "kindSanskrit");
      case "chapter_context":
        return assistantText(locale, "kindChapter");
      case "wisdom_topic":
        return assistantText(locale, "kindWisdom");
      default:
        return assistantText(locale, "sourceInfo");
    }
  }

  function answerParts(turn: AssistantTurn) {
    const citations = turn.citations ?? [];
    return turn.content.split(/(\[S[0-9]+\])/gi).map((part) => {
      const citation = citations.find(
        (item) => `[${item.id}]`.toUpperCase() === part.toUpperCase(),
      );
      const href = citation ? safeCitationHref(citation.href) : null;
      return {
        text: part,
        href,
        title: citation
          ? `${citationKind(citation.kind)} · ${citation.reference ?? ""}`
          : "",
      };
    });
  }

  function safeExternalHref(value?: string): string | null {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password
        ? url.toString()
        : null;
    } catch {
      return null;
    }
  }

  function citationReferenceHref(href: string): string | null {
    return safeCitationHref(href);
  }
</script>

<Seo
  title={assistantText(locale, "title")}
  description={assistantText(locale, "sourceRule")}
  {locale}
  path={`/${locale}/assistant`}
  noindex
/>
<main id="main-content" class="page-surface assistant-page">
  <div class="page-width assistant-shell">
    <header class="assistant-heading">
      <p class="eyebrow">
        <Bot size={16} aria-hidden="true" />
        {translate(locale, "nav.assistant")}
      </p>
      <div class="title-row">
        <div>
          <h1>{assistantText(locale, "title")}</h1>
          <p class="intro">{assistantText(locale, "intro")}</p>
        </div>
        <a class="journey-link" href={localizePath(locale, "/my-gita")}>
          {translate(locale, "journey.open")} ↗
        </a>
      </div>
      <div class="trust-notice">
        <p>{assistantText(locale, "sourceRule")}</p>
        <p>{assistantText(locale, "privacy")}</p>
      </div>
    </header>

    <div class="assistant-layout">
      <section class="conversation-panel" aria-labelledby="conversation-title">
        <div class="conversation-header">
          <div>
            <p class="eyebrow">GITA · {translate(locale, "nav.assistant")}</p>
            <h2 id="conversation-title">
              {assistantText(locale, "suggestions")}
            </h2>
          </div>
          {#if turns.length}
            <button
              class="clear-button"
              type="button"
              onclick={clearConversation}
            >
              <Trash2 size={16} aria-hidden="true" />
              {assistantText(locale, "clear")}
            </button>
          {/if}
        </div>

        {#if !statusChecked}
          <p class="status-note" role="status">
            {assistantText(locale, "statusChecking")}
          </p>
        {:else if !available}
          <p class="status-note" role="status">
            {assistantText(locale, "statusUnavailable")}
          </p>
        {/if}

        {#if turns.length === 0}
          <div class="empty-conversation">
            <h3>{assistantText(locale, "emptyTitle")}</h3>
            <p>{assistantText(locale, "emptyBody")}</p>
          </div>
        {:else}
          <ol
            bind:this={messagesList}
            class="messages"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {#each turns as turn, index (index)}
              <li
                class:assistant-message={turn.role === "assistant"}
                class:user-message={turn.role === "user"}
              >
                <div class="message-meta">
                  <strong>
                    {turn.role === "assistant"
                      ? translate(locale, "nav.assistant")
                      : assistantText(locale, "questionLabel")}
                  </strong>
                  {#if turn.role === "assistant"}<span class="ai-badge">
                      {assistantText(locale, "aiLabel")}
                    </span>{/if}
                </div>
                <p class="message-content" lang={locale} dir="auto">
                  {#each answerParts(turn) as part}
                    {#if part.href}
                      <a
                        class="inline-citation"
                        href={part.href}
                        title={part.title}
                      >
                        {part.text}
                      </a>
                    {:else}
                      {part.text}
                    {/if}
                  {/each}
                </p>
                {#if turn.role === "assistant" && turn.citations?.length}
                  <section
                    class="citation-list"
                    aria-label={assistantText(locale, "citations")}
                  >
                    <h3>{assistantText(locale, "citations")}</h3>
                    {#each turn.citations as citation, citationIndex (`${index}-${citation.id}-${citationIndex}`)}
                      {@const citationHref = safeCitationHref(citation.href)}
                      {@const sourceHref = safeExternalHref(citation.sourceUrl)}
                      {@const licenseHref = safeExternalHref(
                        citation.licenseUrl,
                      )}
                      <article class="citation-card">
                        <div class="citation-title-row">
                          <span class="citation-marker">[{citation.id}]</span>
                          <strong>{citationKind(citation.kind)}</strong>
                          {#if citation.reference}<span
                              class="citation-reference"
                            >
                              {citation.reference}
                            </span>{/if}
                        </div>
                        <p class="citation-content-title">{citation.title}</p>
                        <p class="source-name">{citation.sourceName}</p>
                        {#if citation.sourceCitation}<p class="source-citation">
                            {citation.sourceCitation}
                          </p>{/if}
                        {#if citation.publisher || citation.authors?.length}
                          <p class="source-citation">
                            {#if citation.publisher}{citation.publisher}{/if}
                            {#if citation.publisher && citation.authors?.length}
                              ·
                            {/if}
                            {citation.authors?.join(", ")}
                          </p>
                        {/if}
                        <div class="source-details">
                          <span lang={citation.language}>
                            {citation.language === "sa"
                              ? translate(locale, "ui.originalSanskrit")
                              : (LOCALE_NATIVE_NAMES[
                                  citation.language as Locale
                                ] ?? citation.language)}
                          </span>
                          <span>{citation.license}</span>
                        </div>
                        {#if citation.attribution}<p class="attribution">
                            {citation.attribution}
                          </p>{/if}
                        {#if citation.isAiAssisted}<p class="content-ai-note">
                            {translate(locale, "ui.aiAssisted")}
                          </p>{/if}
                        {#if citationHref && citation.relatedReferences?.length}
                          <div class="related-references">
                            {#each citation.relatedReferences as related}
                              {@const relatedHref = citationReferenceHref(
                                related.href,
                              )}
                              {#if relatedHref}<a href={relatedHref}>
                                  {related.reference}
                                </a>{/if}
                            {/each}
                          </div>
                        {/if}
                        {#if sourceHref}
                          <a
                            class="source-link"
                            href={sourceHref}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {assistantText(locale, "sourceRecord")}
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        {/if}
                        {#if licenseHref}
                          <a
                            class="source-link"
                            href={licenseHref}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {assistantText(locale, "licenseTerms")}
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        {/if}
                        {#if citationHref}
                          <a class="source-link" href={citationHref}>
                            {assistantText(locale, "openReference")}
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        {/if}
                      </article>
                    {/each}
                  </section>
                {/if}
              </li>
            {/each}
          </ol>
        {/if}

        {#if notice}<p class="error-note" role="alert">{notice}</p>{/if}
        {#if sending}<p class="status-note" role="status">
            {assistantText(locale, "sending")}
          </p>{/if}

        <form class="question-form" onsubmit={submitQuestion}>
          <label for="assistant-question">
            {assistantText(locale, "questionLabel")}
          </label>
          <textarea
            id="assistant-question"
            bind:this={questionInput}
            bind:value={question}
            maxlength="600"
            rows="3"
            placeholder={assistantText(locale, "placeholder")}
            disabled={!available || sending}
            required></textarea>
          <div class="form-actions">
            <small>{question.length}/600</small>
            <button
              class="send-button"
              type="submit"
              disabled={!available || sending || !question.trim()}
            >
              {#if sending}{assistantText(
                  locale,
                  "sending",
                )}{:else}{assistantText(locale, "send")}{/if}
            </button>
          </div>
        </form>

        <div
          class="suggestion-list"
          role="group"
          aria-label={assistantText(locale, "suggestions")}
        >
          {#each suggestions.length ? suggestions : fallbackSuggestions(locale) as suggestion (suggestion.id)}
            <button
              type="button"
              disabled={!available || sending}
              onclick={() => setSuggestion(suggestion.text)}
            >
              {suggestion.text}
            </button>
          {/each}
        </div>
      </section>

      <aside
        class="context-panel"
        aria-label={assistantText(locale, "referenceContext")}
      >
        {#if reference}
          <section class="context-card">
            <div class="context-heading">
              <div>
                <p class="eyebrow">
                  {assistantText(locale, "referenceContext")}
                </p>
                <h2>{reference.chapter}:{reference.verse}</h2>
              </div>
              <button
                class="icon-button"
                type="button"
                aria-label={assistantText(locale, "removeReference")}
                onclick={removeVerseContext}
              >
                ×
              </button>
            </div>
            <a
              class="verse-link"
              href={localizePath(
                locale,
                `/gita/chapter-${reference.chapter}/verse-${reference.verse}`,
              )}
            >
              {translate(locale, "nav.gita")} · {translate(
                locale,
                "ui.chapter",
              )}
              {reference.chapter} · {translate(locale, "ui.verse")}
              {reference.verse}
            </a>
            <button
              class="bookmark-button"
              type="button"
              aria-pressed={isSaved}
              onclick={toggleSavedVerse}
            >
              {#if isSaved}<BookMarked
                  size={17}
                  aria-hidden="true"
                />{translate(locale, "ui.saved")}{:else}<Bookmark
                  size={17}
                  aria-hidden="true"
                />{translate(locale, "ui.bookmark")}{/if}
            </button>
            <section class="reflection-card">
              <h3>{assistantText(locale, "reflectionTitle")}</h3>
              <p>{assistantText(locale, "reflectionHelp")}</p>
              <label class="sr-only" for="assistant-reflection">
                {assistantText(locale, "reflectionTitle")}
              </label>
              <textarea
                id="assistant-reflection"
                value={reflection}
                maxlength="2000"
                rows="4"
                disabled={savingReflection}
                oninput={(event) => {
                  reflectionDirty = true;
                  reflection = event.currentTarget.value;
                  reflectionNotice = "";
                }}
                placeholder={assistantText(locale, "reflectionPlaceholder")}
              ></textarea>
              <button
                type="button"
                disabled={savingReflection ||
                  (!reflection.trim() && !savedReflection)}
                onclick={saveReflection}
              >
                {assistantText(
                  locale,
                  !reflection.trim() && savedReflection
                    ? "deleteReflection"
                    : "saveReflection",
                )}
              </button>
              {#if reflectionNotice}<p class="reflection-status" role="status">
                  {reflectionNotice}
                </p>{/if}
            </section>
          </section>
        {:else}
          <section class="context-card context-empty">
            <p class="eyebrow">{assistantText(locale, "referenceContext")}</p>
            <h2>{assistantText(locale, "emptyTitle")}</h2>
            <p>{assistantText(locale, "sourceRule")}</p>
            <a class="journey-link" href={localizePath(locale, "/gita")}>
              {translate(locale, "ui.exploreAll")} ↗
            </a>
          </section>
        {/if}
        <div class="local-data-note">
          <strong>{translate(locale, "journey.notes")}</strong>
          <p>{translate(locale, "journey.backupHint")}</p>
          <a href={localizePath(locale, "/my-gita")}>
            {translate(locale, "journey.open")} ↗
          </a>
        </div>
      </aside>
    </div>
  </div>
</main>

<style>
  .assistant-page {
    min-height: 70vh;
    padding: clamp(1.5rem, 4vw, 3.5rem) 0 5rem;
  }
  .assistant-shell {
    display: grid;
    gap: 1.5rem;
  }
  .assistant-heading {
    display: grid;
    gap: 0.9rem;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
    color: var(--color-bronze);
    font-size: 0.76rem;
    font-weight: 750;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  .title-row {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 1.5rem;
  }
  h1 {
    margin: 0.25rem 0 0.45rem;
    font:
      650 clamp(2rem, 4vw, 3rem)/1.08 var(--font-display),
      Georgia,
      serif;
    letter-spacing: -0.045em;
  }
  .intro {
    margin: 0;
    color: var(--ink-muted);
    font-size: 1rem;
    line-height: 1.6;
  }
  .journey-link {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--color-bronze);
    font-size: 0.84rem;
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
  }
  .journey-link:hover,
  .source-link:hover,
  .verse-link:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .trust-notice {
    display: grid;
    gap: 0.5rem;
    border: 1px solid var(--border);
    border-left: 3px solid var(--color-bronze);
    border-radius: 0.85rem;
    padding: 0.9rem 1rem;
    color: var(--ink-muted);
    background: var(--surface-raised);
  }
  .trust-notice p {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.65;
  }
  .trust-notice p + p {
    border-top: 1px solid var(--border);
    padding-top: 0.5rem;
  }
  .assistant-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 19rem;
    align-items: start;
    gap: 1rem;
  }
  .conversation-panel,
  .context-card,
  .local-data-note {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface-raised);
  }
  .conversation-panel {
    display: grid;
    gap: 1rem;
    padding: clamp(0.9rem, 2vw, 1.4rem);
  }
  .conversation-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  .conversation-header h2 {
    margin: 0.3rem 0 0;
    font:
      650 1.25rem/1.2 var(--font-display),
      Georgia,
      serif;
  }
  .clear-button,
  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.55rem 0.75rem;
    color: var(--ink-muted);
    background: transparent;
    font: inherit;
    font-size: 0.75rem;
    cursor: pointer;
  }
  .clear-button:hover,
  .icon-button:hover {
    border-color: var(--color-bronze);
    color: var(--ink);
    background: var(--surface-highlight);
  }
  .status-note,
  .error-note {
    margin: 0;
    border-radius: 0.65rem;
    padding: 0.75rem 0.85rem;
    font-size: 0.84rem;
    line-height: 1.55;
  }
  .status-note {
    color: var(--ink-muted);
    background: var(--surface-highlight);
  }
  .error-note {
    color: var(--ink);
    background: var(--surface-status-warning);
    border: 1px solid var(--border);
  }
  .empty-conversation {
    border: 1px dashed var(--border-strong);
    border-radius: 0.8rem;
    padding: 1rem;
    color: var(--ink-muted);
  }
  .empty-conversation h3 {
    margin: 0 0 0.35rem;
    color: var(--ink);
    font-size: 1rem;
  }
  .empty-conversation p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.55;
  }
  .messages {
    display: grid;
    gap: 0.85rem;
    max-height: 50rem;
    overflow-y: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .messages > li {
    min-width: 0;
    border-radius: 0.9rem;
    padding: 0.85rem;
  }
  .user-message {
    margin-left: clamp(0rem, 8vw, 5rem);
    background: var(--surface-highlight);
  }
  .assistant-message {
    margin-right: clamp(0rem, 4vw, 2.5rem);
    border: 1px solid var(--border);
    background: var(--surface);
  }
  .message-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.45rem;
    color: var(--ink-muted);
    font-size: 0.76rem;
  }
  .message-meta strong {
    color: var(--ink);
  }
  .ai-badge {
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.2rem 0.48rem;
    color: var(--ink-soft);
    font-size: 0.66rem;
  }
  .message-content {
    margin: 0;
    color: var(--ink);
    font-size: 0.92rem;
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .inline-citation {
    display: inline-flex;
    align-items: center;
    border-radius: 0.25rem;
    margin-inline: 0.08rem;
    padding: 0.03rem 0.25rem;
    color: var(--accent);
    background: var(--surface-highlight);
    font-size: 0.78em;
    font-weight: 750;
    text-decoration: none;
    vertical-align: baseline;
  }
  .citation-list {
    display: grid;
    gap: 0.55rem;
    margin-top: 0.9rem;
  }
  .citation-list h3 {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.73rem;
    font-weight: 750;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .citation-card {
    display: grid;
    gap: 0.35rem;
    border: 1px solid var(--border);
    border-radius: 0.65rem;
    padding: 0.65rem 0.75rem;
    background: var(--surface-raised);
  }
  .citation-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.78rem;
  }
  .citation-marker {
    color: var(--accent);
    font-weight: 800;
  }
  .citation-reference {
    border-radius: 999px;
    padding: 0.12rem 0.4rem;
    color: var(--ink-muted);
    background: var(--surface-highlight);
    font-size: 0.72rem;
  }
  .source-name {
    margin: 0;
    color: var(--ink);
    font-size: 0.83rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .source-citation,
  .attribution {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.75rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .source-details {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.75rem;
    color: var(--ink-muted);
    font-size: 0.7rem;
  }
  .content-ai-note {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.7rem;
    line-height: 1.45;
  }
  .related-references {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .related-references a {
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.18rem 0.42rem;
    color: var(--accent);
    font-size: 0.72rem;
    text-decoration: none;
  }
  .source-link {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    justify-self: start;
    margin-top: 0.1rem;
    color: var(--color-bronze);
    font-size: 0.75rem;
    font-weight: 700;
    text-decoration: none;
  }
  .question-form {
    display: grid;
    gap: 0.45rem;
    border: 1px solid var(--border-strong);
    border-radius: 0.85rem;
    padding: 0.75rem;
    background: var(--surface);
  }
  .question-form label {
    color: var(--ink-muted);
    font-size: 0.74rem;
    font-weight: 700;
  }
  textarea {
    width: 100%;
    min-height: 5rem;
    resize: vertical;
    border: 1px solid var(--border);
    border-radius: 0.55rem;
    padding: 0.65rem 0.7rem;
    color: var(--ink);
    background: var(--surface-raised);
    font: inherit;
    font-size: 0.9rem;
    line-height: 1.5;
  }
  textarea:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  textarea:disabled {
    opacity: 0.7;
  }
  .form-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  .form-actions small {
    color: var(--ink-soft);
    font-size: 0.72rem;
  }
  .send-button,
  .reflection-card button {
    min-height: 2.55rem;
    border: 1px solid var(--color-bronze);
    border-radius: 999px;
    padding: 0.5rem 1rem;
    color: var(--color-ivory);
    background: var(--color-bronze);
    font: inherit;
    font-size: 0.82rem;
    font-weight: 750;
    cursor: pointer;
  }
  .send-button:disabled,
  .reflection-card button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
  .suggestion-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .suggestion-list button {
    max-width: 100%;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.48rem 0.65rem;
    color: var(--ink-muted);
    background: transparent;
    font: inherit;
    font-size: 0.74rem;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;
  }
  .suggestion-list button:hover:not(:disabled) {
    border-color: var(--color-bronze);
    color: var(--ink);
    background: var(--surface-highlight);
  }
  .suggestion-list button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .context-panel {
    position: sticky;
    top: calc(var(--header-height) + 1rem);
    display: grid;
    gap: 0.75rem;
  }
  .context-card {
    display: grid;
    gap: 0.85rem;
    padding: 1rem;
  }
  .context-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .context-heading h2,
  .context-empty h2 {
    margin: 0.25rem 0 0;
    font:
      650 1.55rem/1.1 var(--font-display),
      Georgia,
      serif;
  }
  .icon-button {
    width: 2.2rem;
    height: 2.2rem;
    padding: 0;
    font-size: 1.25rem;
  }
  .verse-link {
    color: var(--color-bronze);
    font-size: 0.8rem;
    font-weight: 700;
    text-decoration: none;
  }
  .bookmark-button {
    display: inline-flex;
    min-height: 2.5rem;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.5rem 0.7rem;
    color: var(--ink);
    background: var(--surface);
    font: inherit;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
  }
  .bookmark-button:hover {
    border-color: var(--color-bronze);
    color: var(--accent);
  }
  .reflection-card {
    display: grid;
    gap: 0.5rem;
    border-top: 1px solid var(--border);
    padding-top: 0.8rem;
  }
  .reflection-card h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .reflection-card p {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.74rem;
    line-height: 1.5;
  }
  .reflection-card textarea {
    min-height: 5.5rem;
    font-size: 0.82rem;
  }
  .reflection-card button {
    justify-self: start;
    min-height: 2.25rem;
    font-size: 0.74rem;
  }
  .reflection-card .reflection-status {
    color: var(--color-success);
  }
  .context-empty {
    align-content: start;
  }
  .context-empty > p:not(.eyebrow) {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.8rem;
    line-height: 1.55;
  }
  .local-data-note {
    display: grid;
    gap: 0.4rem;
    padding: 0.85rem;
    color: var(--ink-muted);
  }
  .local-data-note strong {
    color: var(--ink);
    font-size: 0.82rem;
  }
  .local-data-note p {
    margin: 0;
    font-size: 0.72rem;
    line-height: 1.5;
  }
  .local-data-note a {
    color: var(--color-bronze);
    font-size: 0.76rem;
    font-weight: 700;
    text-decoration: none;
  }
  @media (max-width: 950px) {
    .assistant-layout {
      grid-template-columns: minmax(0, 1fr) 16rem;
    }
  }
  @media (max-width: 780px) {
    .assistant-layout {
      grid-template-columns: 1fr;
    }
    .context-panel {
      position: static;
      grid-row: 1;
    }
    .context-empty {
      display: none;
    }
  }
  @media (max-width: 560px) {
    .title-row {
      align-items: flex-start;
      flex-direction: column;
      gap: 0.8rem;
    }
    .journey-link {
      white-space: normal;
    }
    .assistant-heading {
      gap: 0.7rem;
    }
    .user-message {
      margin-left: 1rem;
    }
    .assistant-message {
      margin-right: 0.35rem;
    }
    .conversation-header {
      align-items: flex-start;
      flex-direction: column;
    }
    .clear-button {
      align-self: flex-end;
    }
  }
</style>
