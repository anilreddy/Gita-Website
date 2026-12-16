package assistant

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

var ErrEvidenceUnavailable = errors.New("approved evidence is unavailable for this language and request")
var ErrRetrievalUnavailable = errors.New("approved-content retrieval is unavailable")

const (
	maxRetrievedSources      = 5
	maxHydratedSearchResults = 18
	maxExcerptRunes          = 900
)

type VerseReference struct {
	Chapter int `json:"chapter"`
	Verse   int `json:"verse"`
}

type CitationReference struct {
	Chapter   int    `json:"chapter"`
	Verse     int    `json:"verse"`
	Reference string `json:"reference"`
	Href      string `json:"href"`
}

// Citation is created only from a read that already enforces publication,
// provenance, verification, and source-rights constraints.
type Citation struct {
	ID                string              `json:"id"`
	RecordID          string              `json:"recordId"`
	Kind              string              `json:"kind"`
	Title             string              `json:"title"`
	Language          string              `json:"language"`
	Reference         string              `json:"reference,omitempty"`
	Href              string              `json:"href"`
	SourceName        string              `json:"sourceName"`
	SourceCitation    string              `json:"sourceCitation,omitempty"`
	SourceURL         string              `json:"sourceUrl,omitempty"`
	Publisher         string              `json:"publisher,omitempty"`
	Authors           []string            `json:"authors,omitempty"`
	License           string              `json:"license"`
	LicenseURL        string              `json:"licenseUrl,omitempty"`
	Attribution       string              `json:"attribution"`
	IsAIAssisted      bool                `json:"isAiAssisted,omitempty"`
	Published         bool                `json:"published"`
	Verified          bool                `json:"verified"`
	RightsCleared     bool                `json:"rightsCleared"`
	RelatedReferences []CitationReference `json:"relatedReferences,omitempty"`
}

type Evidence struct {
	Citation Citation
	Text     string
	score    int
}

type RetrievalRequest struct {
	Locale    string
	Query     string
	Reference *VerseReference
}

type Retriever struct {
	repository   content.Repository
	multilingual content.MultilingualReader
	wisdom       content.WisdomReader
}

func NewRetriever(repository content.Repository) *Retriever {
	retriever := &Retriever{repository: repository}
	if repository != nil {
		retriever.multilingual, _ = repository.(content.MultilingualReader)
		retriever.wisdom, _ = repository.(content.WisdomReader)
	}
	return retriever
}

// Retrieve searches only the application's public repository interfaces. Those
// reads enforce the published-content joins; this layer never reads draft files
// or editorial workflow tables directly.
func (retriever *Retriever) Retrieve(ctx context.Context, request RetrievalRequest) ([]Evidence, error) {
	if retriever == nil || retriever.repository == nil || retriever.multilingual == nil {
		return nil, ErrRetrievalUnavailable
	}
	if !content.IsLanguage(request.Locale) || strings.TrimSpace(request.Query) == "" ||
		!utf8.ValidString(request.Query) || len(request.Query) > maxAssistantQuestionBytes {
		return nil, fmt.Errorf("invalid assistant retrieval request")
	}
	if request.Reference != nil && !validReference(request.Reference.Chapter, request.Reference.Verse) {
		return nil, fmt.Errorf("invalid verse reference")
	}

	candidates := make(map[string]Evidence)
	if request.Reference != nil {
		if err := retriever.retrieveVerseContext(ctx, request, candidates); err != nil {
			return nil, err
		}
	} else {
		if err := retriever.retrieveSearchEvidence(ctx, request, candidates); err != nil {
			return nil, err
		}
	}

	evidence := make([]Evidence, 0, len(candidates))
	hasExactLocaleEvidence := false
	for _, candidate := range candidates {
		if candidate.Citation.Language != request.Locale && candidate.Citation.Language != "sa" {
			continue
		}
		evidence = append(evidence, candidate)
		if candidate.Citation.Language == request.Locale {
			hasExactLocaleEvidence = true
		}
	}
	if !hasExactLocaleEvidence {
		return nil, ErrEvidenceUnavailable
	}
	sort.SliceStable(evidence, func(left, right int) bool {
		if evidence[left].score != evidence[right].score {
			return evidence[left].score > evidence[right].score
		}
		if evidence[left].Citation.Kind != evidence[right].Citation.Kind {
			return evidence[left].Citation.Kind < evidence[right].Citation.Kind
		}
		return evidence[left].Citation.RecordID < evidence[right].Citation.RecordID
	})
	if len(evidence) > maxRetrievedSources {
		evidence = evidence[:maxRetrievedSources]
	}
	for index := range evidence {
		evidence[index].Citation.ID = "S" + strconv.Itoa(index+1)
	}
	return evidence, nil
}

func (retriever *Retriever) retrieveVerseContext(ctx context.Context, request RetrievalRequest, candidates map[string]Evidence) error {
	chapter, verse := request.Reference.Chapter, request.Reference.Verse
	canonical, canonicalErr := retriever.repository.GetVerse(ctx, chapter, verse, request.Locale)
	if canonicalErr != nil && !errors.Is(canonicalErr, content.ErrNotFound) {
		return fmt.Errorf("read published verse context: %w", canonicalErr)
	}
	if errors.Is(canonicalErr, content.ErrNotFound) {
		return ErrEvidenceUnavailable
	}

	if translation, err := retriever.multilingual.GetPublishedTranslation(ctx, chapter, verse, request.Locale); err == nil {
		if translation.Language == request.Locale {
			retriever.add(candidates, translationEvidence(translation), 120)
		}
	} else if !errors.Is(err, content.ErrNotFound) {
		return fmt.Errorf("read published translation: %w", err)
	}
	if explanation, err := retriever.multilingual.GetPublishedExplanation(ctx, chapter, verse, request.Locale); err == nil {
		if explanation.Language == request.Locale {
			retriever.add(candidates, explanationEvidence(explanation), 110)
		}
	} else if !errors.Is(err, content.ErrNotFound) {
		return fmt.Errorf("read published explanation: %w", err)
	}
	if meanings, err := retriever.multilingual.GetPublishedWordMeanings(ctx, chapter, verse, request.Locale); err == nil {
		if meanings.Language == request.Locale {
			retriever.add(candidates, wordMeaningsEvidence(meanings), 100)
		}
	} else if !errors.Is(err, content.ErrNotFound) {
		return fmt.Errorf("read published word meanings: %w", err)
	}
	if chapterContent, err := retriever.multilingual.GetPublishedChapterTranslation(ctx, chapter, request.Locale); err == nil {
		if chapterContent.Language == request.Locale {
			retriever.add(candidates, chapterEvidence(chapterContent), 70)
		}
	} else if !errors.Is(err, content.ErrNotFound) {
		return fmt.Errorf("read published chapter context: %w", err)
	}

	if retriever.wisdom != nil {
		topics, err := retriever.repository.ListWisdomTopics(ctx, request.Locale)
		if err != nil {
			return fmt.Errorf("read published wisdom context: %w", err)
		}
		added := 0
		for _, topic := range topics {
			if added >= 2 || !topicHasReference(topic, chapter, verse) || !validPublishedWisdomTopic(topic, request.Locale) {
				continue
			}
			retriever.add(candidates, wisdomEvidence(topic, request.Locale), 80)
			added++
		}
	}
	// Sanskrit is a separate, explicitly labelled source. It is never used as a
	// substitute for exact-locale evidence: Retrieve fails unless at least one
	// approved source in request.Locale was also found.
	retriever.add(candidates, sanskritEvidence(canonical, request.Locale), 50)
	return nil
}

func (retriever *Retriever) retrieveSearchEvidence(ctx context.Context, request RetrievalRequest, candidates map[string]Evidence) error {
	terms := searchTerms(request.Query)
	if len(terms) == 0 {
		return ErrEvidenceUnavailable
	}
	seen := make(map[string]struct{})
	hydrated := 0
	for _, term := range terms {
		results, err := retriever.repository.Search(ctx, request.Locale, term)
		if err != nil {
			return fmt.Errorf("search published assistant sources: %w", err)
		}
		for _, result := range results {
			key := result.Type + ":" + result.Reference + ":" + result.Href
			if _, exists := seen[key]; exists {
				continue
			}
			seen[key] = struct{}{}
			if hydrated >= maxHydratedSearchResults {
				break
			}
			added, err := retriever.hydrateSearchResult(ctx, request, result, terms, candidates)
			if err != nil {
				return err
			}
			if added {
				hydrated++
			}
		}
		if hydrated >= maxHydratedSearchResults {
			break
		}
	}
	return nil
}

func (retriever *Retriever) hydrateSearchResult(ctx context.Context, request RetrievalRequest, result content.SearchResult, terms []string, candidates map[string]Evidence) (bool, error) {
	switch result.Type {
	case "verse":
		chapter, verse, ok := parseVerseReference(result.Reference)
		if !ok {
			return false, nil
		}
		translation, err := retriever.multilingual.GetPublishedTranslation(ctx, chapter, verse, request.Locale)
		if errors.Is(err, content.ErrNotFound) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("hydrate published translation result: %w", err)
		}
		if translation.Language != request.Locale {
			return false, nil
		}
		text := translation.Text
		if !sourceMatchesTerms(text, terms) {
			return false, nil
		}
		retriever.add(candidates, translationEvidence(translation), relevanceScore(text, request.Query, terms)+120)
		canonical, err := retriever.repository.GetVerse(ctx, chapter, verse, request.Locale)
		if err == nil {
			retriever.add(candidates, sanskritEvidence(canonical, request.Locale), 50)
		} else if !errors.Is(err, content.ErrNotFound) {
			return false, fmt.Errorf("read canonical verse provenance: %w", err)
		}
		return true, nil
	case "word_meaning":
		if result.Language != request.Locale {
			return false, nil
		}
		chapter, verse, ok := parseVerseReference(result.Reference)
		if !ok {
			return false, nil
		}
		meanings, err := retriever.multilingual.GetPublishedWordMeanings(ctx, chapter, verse, request.Locale)
		if errors.Is(err, content.ErrNotFound) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("hydrate published word-meaning result: %w", err)
		}
		if meanings.Language != request.Locale {
			return false, nil
		}
		text := wordMeaningText(meanings)
		if !sourceMatchesTerms(text, terms) {
			return false, nil
		}
		retriever.add(candidates, wordMeaningsEvidence(meanings), relevanceScore(text, request.Query, terms)+100)
		return true, nil
	case "verse_explanation":
		if result.Language != request.Locale {
			return false, nil
		}
		chapter, verse, ok := parseVerseReference(result.Reference)
		if !ok {
			return false, nil
		}
		explanation, err := retriever.multilingual.GetPublishedExplanation(ctx, chapter, verse, request.Locale)
		if errors.Is(err, content.ErrNotFound) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("hydrate published explanation result: %w", err)
		}
		if explanation.Language != request.Locale {
			return false, nil
		}
		if !sourceMatchesTerms(explanation.Text, terms) {
			return false, nil
		}
		retriever.add(candidates, explanationEvidence(explanation), relevanceScore(explanation.Text, request.Query, terms)+110)
		return true, nil
	case "chapter":
		chapter, ok := parseChapterHref(result.Href, request.Locale)
		if !ok {
			return false, nil
		}
		chapterContent, err := retriever.multilingual.GetPublishedChapterTranslation(ctx, chapter, request.Locale)
		if errors.Is(err, content.ErrNotFound) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("hydrate published chapter result: %w", err)
		}
		if chapterContent.Language != request.Locale {
			return false, nil
		}
		text := chapterText(chapterContent)
		if !sourceMatchesTerms(text, terms) {
			return false, nil
		}
		retriever.add(candidates, chapterEvidence(chapterContent), relevanceScore(text, request.Query, terms)+70)
		return true, nil
	case "topic":
		if retriever.wisdom == nil || result.Language != request.Locale {
			return false, nil
		}
		slug, ok := parseWisdomHref(result.Href, request.Locale)
		if !ok {
			return false, nil
		}
		topic, err := retriever.wisdom.GetWisdomTopic(ctx, slug, request.Locale)
		if errors.Is(err, content.ErrNotFound) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("hydrate published wisdom result: %w", err)
		}
		if !validPublishedWisdomTopic(topic, request.Locale) {
			return false, nil
		}
		text := wisdomText(topic)
		if !sourceMatchesTerms(text, terms) {
			return false, nil
		}
		retriever.add(candidates, wisdomEvidence(topic, request.Locale), relevanceScore(text, request.Query, terms)+80)
		return true, nil
	default:
		return false, nil
	}
}

func (retriever *Retriever) add(candidates map[string]Evidence, evidence Evidence, score int) {
	if evidence.Citation.RecordID == "" || strings.TrimSpace(evidence.Text) == "" ||
		evidence.Citation.Href == "" || evidence.Citation.Language == "" || !evidence.Citation.Published ||
		!evidence.Citation.Verified || !evidence.Citation.RightsCleared {
		return
	}
	evidence.Text = truncateRunes(sanitizeText(evidence.Text), maxExcerptRunes)
	if evidence.Text == "" {
		return
	}
	evidence.score = score
	if current, exists := candidates[evidence.Citation.RecordID]; exists && current.score >= score {
		return
	}
	candidates[evidence.Citation.RecordID] = evidence
}

func translationEvidence(item content.PublishedTranslation) Evidence {
	title := "Published translation"
	if item.Translator != "" {
		title += " · " + item.Translator
	}
	return Evidence{
		Citation: contentCitation(item.ContentID, "translation", title, item.Language, item.Chapter, item.Verse,
			item.Source, item.IsAIAssisted, verseHref(item.Language, item.Chapter, item.Verse)),
		Text: item.Text,
	}
}

func explanationEvidence(item content.PublishedExplanation) Evidence {
	title := "Published explanation"
	if item.Author != "" {
		title += " · " + item.Author
	}
	return Evidence{
		Citation: contentCitation(item.ContentID, "explanation", title, item.Language, item.Chapter, item.Verse,
			optionalSource(item.Source), item.IsAIAssisted, verseHref(item.Language, item.Chapter, item.Verse)),
		Text: item.Text,
	}
}

func wordMeaningsEvidence(item content.PublishedWordMeaningSet) Evidence {
	return Evidence{
		Citation: contentCitation(item.ContentID, "word_meanings", "Published word-by-word meanings", item.Language,
			item.Chapter, item.Verse, optionalSource(item.Source), item.IsAIAssisted, verseHref(item.Language, item.Chapter, item.Verse)),
		Text: wordMeaningText(item),
	}
}

func chapterEvidence(item content.PublishedChapterTranslation) Evidence {
	title := "Published chapter learning context"
	if item.Title != "" {
		title += " · " + item.Title
	}
	return Evidence{
		Citation: contentCitation(item.ContentID, "chapter_context", title, item.Language, item.Chapter, 0,
			optionalSource(item.Source), item.IsAIAssisted, "/"+item.Language+"/gita/chapter-"+strconv.Itoa(item.Chapter)),
		Text: chapterText(item),
	}
}

func sanskritEvidence(item content.Verse, locale string) Evidence {
	if item.Provenance == nil || item.Provenance.Edition.Slug == "" {
		return Evidence{}
	}
	source := item.Provenance.Edition.Source
	citation := Citation{
		RecordID: "scripture:" + item.Provenance.Edition.Slug + ":" + item.Provenance.Edition.SourceRevision + ":" +
			strconv.Itoa(item.Chapter) + ":" + strconv.Itoa(item.Verse),
		Kind: "sanskrit", Title: "Verified Sanskrit text · " + item.Provenance.Edition.Title,
		Language: "sa", Reference: verseReference(item.Chapter, item.Verse), Href: verseHref(locale, item.Chapter, item.Verse),
		SourceName: source.Title, SourceCitation: source.Citation, SourceURL: safeHTTPSURL(source.URL),
		Publisher: source.Publisher, Authors: append([]string(nil), source.Authors...), License: source.License,
		Attribution: source.Attribution, Published: true, Verified: true, RightsCleared: source.License != "" && source.Title != "",
	}
	if source.LicenseURL != nil {
		citation.LicenseURL = safeHTTPSURL(*source.LicenseURL)
	}
	text := item.Sanskrit
	if item.Transliteration != nil && *item.Transliteration != "" {
		text += "\n" + *item.Transliteration
	}
	return Evidence{Citation: citation, Text: text}
}

func wisdomEvidence(item content.WisdomTopic, locale string) Evidence {
	if item.Source == nil {
		return Evidence{}
	}
	references := make([]CitationReference, 0, len(item.References))
	for _, reference := range item.References {
		references = append(references, CitationReference{
			Chapter: reference.Chapter, Verse: reference.Verse,
			Reference: verseReference(reference.Chapter, reference.Verse),
			Href:      verseHref(locale, reference.Chapter, reference.Verse),
		})
	}
	firstReference := ""
	if len(references) > 0 {
		firstReference = references[0].Reference
	}
	source := *item.Source
	citation := Citation{
		RecordID: "wisdom-topic:" + locale + ":" + item.Slug, Kind: "wisdom_topic",
		Title: "Published wisdom · " + item.Title, Language: locale, Reference: firstReference,
		Href:       "/" + locale + "/wisdom/" + item.Slug,
		SourceName: source.Name, SourceCitation: source.Citation, SourceURL: safeHTTPSURL(source.URL),
		Publisher: source.Publisher, Authors: append([]string(nil), source.Authors...), License: source.License,
		Attribution: source.Attribution, IsAIAssisted: item.IsAIAssisted,
		Published: true, Verified: true, RightsCleared: source.ID > 0 && source.License != "",
		RelatedReferences: references,
	}
	if source.LicenseURL != nil {
		citation.LicenseURL = safeHTTPSURL(*source.LicenseURL)
	}
	return Evidence{Citation: citation, Text: wisdomText(item)}
}

func contentCitation(recordID, kind, title, locale string, chapter, verse int, source content.ContentSource, aiAssisted bool, href string) Citation {
	return Citation{
		RecordID: recordID, Kind: kind, Title: title, Language: locale,
		Reference: verseReference(chapter, verse), Href: href,
		SourceName: source.Name, SourceCitation: source.Citation, SourceURL: safeHTTPSURL(source.URL),
		Publisher: source.Publisher, Authors: append([]string(nil), source.Authors...),
		License: source.License, Attribution: source.Attribution, IsAIAssisted: aiAssisted,
		Published: true, Verified: true, RightsCleared: source.ID > 0 && source.License != "",
	}
}

func optionalSource(source *content.ContentSource) content.ContentSource {
	if source == nil {
		return content.ContentSource{}
	}
	return *source
}

func wordMeaningText(item content.PublishedWordMeaningSet) string {
	var builder strings.Builder
	for _, meaning := range item.Items {
		if builder.Len() > 0 {
			builder.WriteByte('\n')
		}
		builder.WriteString(meaning.SanskritWord)
		if meaning.Transliteration != "" {
			builder.WriteString(" (" + meaning.Transliteration + ")")
		}
		builder.WriteString(" — ")
		builder.WriteString(meaning.LocalizedMeaning)
		if meaning.GrammaticalNotes != "" {
			builder.WriteString(". ")
			builder.WriteString(meaning.GrammaticalNotes)
		}
		if meaning.ContextualNotes != "" {
			builder.WriteString(". ")
			builder.WriteString(meaning.ContextualNotes)
		}
	}
	return builder.String()
}

func chapterText(item content.PublishedChapterTranslation) string {
	parts := []string{item.Title, item.Summary, item.Introduction}
	parts = append(parts, item.KeyConcepts...)
	parts = append(parts, item.LearningObjectives...)
	return strings.Join(nonEmpty(parts), "\n")
}

func wisdomText(item content.WisdomTopic) string {
	parts := []string{item.Title, dereference(item.Summary), dereference(item.Body)}
	return strings.Join(nonEmpty(parts), "\n")
}

func validPublishedWisdomTopic(topic content.WisdomTopic, locale string) bool {
	if !topic.ContentPublished || topic.Language != locale || topic.Source == nil || topic.Source.ID <= 0 ||
		topic.Source.License == "" || topic.Source.Name == "" || len(topic.References) == 0 ||
		strings.TrimSpace(wisdomText(topic)) == "" {
		return false
	}
	for _, reference := range topic.References {
		if !validReference(reference.Chapter, reference.Verse) || reference.CanonicalRevisionID <= 0 ||
			!validSHA256(reference.CanonicalContentSHA256) || reference.EditionSlug == "" ||
			reference.EditionSourceRevision == "" || reference.SourceTitle == "" || reference.SourceCitation == "" ||
			reference.SourceLicense == "" || reference.ScriptureVerifiedBy == "" ||
			reference.ScriptureVerifiedAt.IsZero() || reference.ScriptureVerificationMethod == "" ||
			reference.ScriptureVerificationEvidence == "" || reference.MappingReviewedBy == "" ||
			reference.MappingReviewedAt.IsZero() {
			return false
		}
	}
	return true
}

func topicHasReference(topic content.WisdomTopic, chapter, verse int) bool {
	for _, reference := range topic.References {
		if reference.Chapter == chapter && reference.Verse == verse {
			return true
		}
	}
	return false
}

func validSHA256(value string) bool {
	decoded, err := hex.DecodeString(strings.TrimSpace(value))
	return err == nil && len(decoded) == 32
}

func sourceMatchesTerms(text string, terms []string) bool {
	text = strings.ToLower(text)
	for _, term := range terms {
		if term != "" && strings.Contains(text, strings.ToLower(term)) {
			return true
		}
	}
	return false
}

func relevanceScore(text, query string, terms []string) int {
	text = strings.ToLower(text)
	score := 0
	if phrase := strings.ToLower(strings.TrimSpace(query)); phrase != "" && strings.Contains(text, phrase) {
		score += 100
	}
	for _, term := range terms {
		if term != "" && strings.Contains(text, strings.ToLower(term)) {
			score += 10
		}
	}
	return score
}

func searchTerms(query string) []string {
	query = strings.TrimSpace(query)
	terms := make([]string, 0, 5)
	if query != "" {
		terms = append(terms, query)
	}
	stopWords := map[string]struct{}{
		"what": {}, "how": {}, "why": {}, "who": {}, "when": {}, "where": {}, "does": {}, "do": {},
		"is": {}, "are": {}, "the": {}, "and": {}, "for": {}, "from": {}, "with": {}, "about": {},
		"help": {}, "please": {}, "explain": {}, "understand": {}, "this": {}, "that": {}, "into": {},
		"क्या": {}, "कैसे": {}, "क्यों": {}, "मुझे": {}, "है": {}, "और": {}, "કેવી": {}, "શું": {},
		"எப்படி": {}, "என்ன": {}, "ఎలా": {}, "ఏమిటి": {}, "ಯಾವುದು": {}, "ಹೇಗೆ": {}, "എന്ത്": {}, "എങ്ങനെ": {},
	}
	seen := map[string]struct{}{strings.ToLower(query): {}}
	for _, token := range strings.FieldsFunc(query, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }) {
		normalized := strings.ToLower(token)
		if utf8.RuneCountInString(normalized) < 2 || len([]byte(normalized)) > 96 {
			continue
		}
		if _, stop := stopWords[normalized]; stop {
			continue
		}
		if _, exists := seen[normalized]; exists {
			continue
		}
		seen[normalized] = struct{}{}
		terms = append(terms, token)
		if len(terms) == 5 {
			break
		}
	}
	return terms
}

func parseVerseReference(value string) (int, int, bool) {
	parts := strings.Split(strings.TrimSpace(value), ":")
	if len(parts) != 2 {
		return 0, 0, false
	}
	chapter, chapterErr := strconv.Atoi(parts[0])
	verse, verseErr := strconv.Atoi(parts[1])
	return chapter, verse, chapterErr == nil && verseErr == nil && validReference(chapter, verse)
}

func parseChapterHref(value, locale string) (int, bool) {
	prefix := "/" + locale + "/gita/chapter-"
	if !strings.HasPrefix(value, prefix) {
		return 0, false
	}
	chapter, err := strconv.Atoi(strings.TrimPrefix(value, prefix))
	return chapter, err == nil && chapter >= 1 && chapter <= 18
}

func parseWisdomHref(value, locale string) (string, bool) {
	prefix := "/" + locale + "/wisdom/"
	if !strings.HasPrefix(value, prefix) {
		return "", false
	}
	slug := strings.TrimPrefix(value, prefix)
	if slug == "" || strings.Contains(slug, "/") || strings.Contains(slug, "..") {
		return "", false
	}
	for _, r := range slug {
		if !unicode.IsLower(r) && !unicode.IsDigit(r) && r != '-' {
			return "", false
		}
	}
	return slug, true
}

func verseReference(chapter, verse int) string {
	if verse == 0 {
		return strconv.Itoa(chapter)
	}
	return strconv.Itoa(chapter) + ":" + strconv.Itoa(verse)
}

func verseHref(locale string, chapter, verse int) string {
	return "/" + locale + "/gita/chapter-" + strconv.Itoa(chapter) + "/verse-" + strconv.Itoa(verse)
}

func validReference(chapter, verse int) bool {
	return chapter >= 1 && chapter <= 18 && verse >= 1 && verse <= 100
}

func safeHTTPSURL(value string) string {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil || parsed.Fragment != "" {
		return ""
	}
	return parsed.String()
}

func sanitizeText(value string) string {
	value = strings.TrimSpace(value)
	return strings.Map(func(r rune) rune {
		if r == 0 || (unicode.IsControl(r) && r != '\n' && r != '\r' && r != '\t') {
			return -1
		}
		return r
	}, value)
}

func truncateRunes(value string, maximum int) string {
	runes := []rune(value)
	if len(runes) <= maximum {
		return value
	}
	return string(runes[:maximum])
}

func nonEmpty(values []string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if value = strings.TrimSpace(value); value != "" {
			result = append(result, value)
		}
	}
	return result
}

func dereference(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}
