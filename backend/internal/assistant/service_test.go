package assistant

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type mockProvider struct {
	completion Completion
	err        error
	calls      int
	request    CompletionRequest
}

func (provider *mockProvider) Complete(_ context.Context, request CompletionRequest) (Completion, error) {
	provider.calls++
	provider.request = request
	return provider.completion, provider.err
}

type assistantRepository struct {
	searchResults []content.SearchResult
	translations  map[string]content.PublishedTranslation
	explanations  map[string]content.PublishedExplanation
	wordMeanings  map[string]content.PublishedWordMeaningSet
	chapters      map[string]content.PublishedChapterTranslation
	wisdomTopics  []content.WisdomTopic
	verse         content.Verse
	searchError   error
}

func (repository *assistantRepository) Ready(context.Context) error { return nil }
func (repository *assistantRepository) ListChapters(context.Context, string) ([]content.Chapter, error) {
	return []content.Chapter{}, nil
}
func (repository *assistantRepository) GetChapter(context.Context, int, string) (content.Chapter, error) {
	return content.Chapter{}, content.ErrNotFound
}
func (repository *assistantRepository) ListVerses(context.Context, int, string) ([]content.Verse, error) {
	return []content.Verse{}, nil
}
func (repository *assistantRepository) GetVerse(_ context.Context, chapter, verse int, locale string) (content.Verse, error) {
	if repository.verse.Chapter != chapter || repository.verse.Verse != verse || repository.verse.Provenance == nil {
		return content.Verse{}, content.ErrNotFound
	}
	item := repository.verse
	item.Language = locale
	return item, nil
}
func (repository *assistantRepository) ListWisdomTopics(context.Context, string) ([]content.WisdomTopic, error) {
	return repository.wisdomTopics, nil
}
func (repository *assistantRepository) DailyWisdom(context.Context, string, time.Time) (content.DailyWisdom, error) {
	return content.DailyWisdom{}, content.ErrNotFound
}
func (repository *assistantRepository) Search(_ context.Context, _, _ string) ([]content.SearchResult, error) {
	return repository.searchResults, repository.searchError
}
func (repository *assistantRepository) ContentManifest(context.Context) (content.Manifest, error) {
	return content.Manifest{}, nil
}
func (repository *assistantRepository) ListLanguageCompleteness(context.Context) ([]content.LanguageCompleteness, error) {
	return []content.LanguageCompleteness{}, nil
}
func (repository *assistantRepository) GetLanguageCompleteness(context.Context, string) (content.LanguageCompleteness, error) {
	return content.LanguageCompleteness{}, content.ErrNotFound
}
func (repository *assistantRepository) ListPublishedTranslations(context.Context, int, int) ([]content.PublishedTranslation, error) {
	return []content.PublishedTranslation{}, nil
}
func (repository *assistantRepository) GetPublishedTranslation(_ context.Context, chapter, verse int, locale string) (content.PublishedTranslation, error) {
	item, ok := repository.translations[assistantSourceKey(chapter, verse, locale)]
	if !ok {
		return content.PublishedTranslation{}, content.ErrNotFound
	}
	return item, nil
}
func (repository *assistantRepository) GetPublishedWordMeanings(_ context.Context, chapter, verse int, locale string) (content.PublishedWordMeaningSet, error) {
	item, ok := repository.wordMeanings[assistantSourceKey(chapter, verse, locale)]
	if !ok {
		return content.PublishedWordMeaningSet{}, content.ErrNotFound
	}
	return item, nil
}
func (repository *assistantRepository) GetPublishedExplanation(_ context.Context, chapter, verse int, locale string) (content.PublishedExplanation, error) {
	item, ok := repository.explanations[assistantSourceKey(chapter, verse, locale)]
	if !ok {
		return content.PublishedExplanation{}, content.ErrNotFound
	}
	return item, nil
}
func (repository *assistantRepository) GetPublishedChapterTranslation(_ context.Context, chapter int, locale string) (content.PublishedChapterTranslation, error) {
	item, ok := repository.chapters[locale+":"+strconv.Itoa(chapter)]
	if !ok {
		return content.PublishedChapterTranslation{}, content.ErrNotFound
	}
	return item, nil
}
func (repository *assistantRepository) ListWisdomCategories(context.Context, string) ([]content.WisdomCategory, error) {
	return []content.WisdomCategory{}, nil
}
func (repository *assistantRepository) GetWisdomCategory(context.Context, string, string) (content.WisdomCategory, error) {
	return content.WisdomCategory{}, content.ErrNotFound
}
func (repository *assistantRepository) GetWisdomTopic(_ context.Context, slug, locale string) (content.WisdomTopic, error) {
	for _, topic := range repository.wisdomTopics {
		if topic.Slug == slug && topic.Language == locale {
			return topic, nil
		}
	}
	return content.WisdomTopic{}, content.ErrNotFound
}

func assistantSourceKey(chapter, verse int, locale string) string {
	return locale + ":" + strconv.Itoa(chapter) + ":" + strconv.Itoa(verse)
}

func approvedSource(id int64) content.ContentSource {
	return content.ContentSource{
		ID: id, Name: "Reviewed edition", Publisher: "GITA editorial team", Citation: "Reviewed source record",
		URL: "https://sources.example.org/edition", License: "CC BY 4.0",
		Attribution: "Attributed to the source publisher",
	}
}

func testTranslation(locale string) content.PublishedTranslation {
	return content.PublishedTranslation{
		ContentID: "translation-2-47-" + locale, Chapter: 2, Verse: 47, Language: locale,
		Text: "The reviewed translation describes steady action and attention.", Translator: "Reviewer",
		Source: approvedSource(11),
	}
}

func testSanskritVerse() content.Verse {
	return content.Verse{
		Chapter: 2, Verse: 47, Sanskrit: "योगस्थः कुरु कर्माणि", Language: "te",
		Provenance: &content.VerseProvenance{
			Edition: content.ScriptureEdition{
				Slug: "verified-edition", Title: "Verified Sanskrit edition", SourceRevision: "rev-1",
				Source: content.ScriptureSource{
					Title: "Verified Sanskrit source", Publisher: "Source publisher", Citation: "Edition citation",
					URL: "https://sources.example.org/sanskrit", License: "CC BY 4.0", Attribution: "Source attribution",
				},
			},
			VerificationMethod: "collation", VerifiedBy: "reviewer", VerifiedAt: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC),
		},
	}
}

func TestServiceDoesNotCallProviderWhenExactLocaleEvidenceIsUnavailable(t *testing.T) {
	repository := &assistantRepository{
		searchResults: []content.SearchResult{{Type: "verse", Reference: "2:47", Href: "/en/gita/chapter-2/verse-47"}},
		translations:  map[string]content.PublishedTranslation{assistantSourceKey(2, 47, "en"): testTranslation("en")},
		verse:         testSanskritVerse(),
	}
	provider := &mockProvider{completion: Completion{Text: "This must never be returned [S1]."}}
	service := NewService(provider, NewRetriever(repository))

	_, _, err := service.Chat(context.Background(), ChatRequest{Locale: "te", Question: "karma"})
	if !errors.Is(err, ErrEvidenceUnavailable) {
		t.Fatalf("chat error = %v, want evidence unavailable", err)
	}
	if provider.calls != 0 {
		t.Fatalf("provider calls = %d, want 0", provider.calls)
	}
}

func TestServiceRejectsPublishedReadResultsWithWrongLocale(t *testing.T) {
	wrongLocale := testTranslation("en")
	repository := &assistantRepository{
		searchResults: []content.SearchResult{{Type: "verse", Reference: "2:47", Href: "/te/gita/chapter-2/verse-47"}},
		translations:  map[string]content.PublishedTranslation{assistantSourceKey(2, 47, "te"): wrongLocale},
		verse:         testSanskritVerse(),
	}
	provider := &mockProvider{completion: Completion{Text: "Wrong-locale sources must not be used [S1]."}}
	service := NewService(provider, NewRetriever(repository))

	_, _, err := service.Chat(context.Background(), ChatRequest{Locale: "te", Question: "karma"})
	if !errors.Is(err, ErrEvidenceUnavailable) {
		t.Fatalf("chat error = %v, want exact-locale evidence unavailable", err)
	}
	if provider.calls != 0 {
		t.Fatalf("provider calls = %d, want 0", provider.calls)
	}
}

func TestServiceUsesExactLocalePublishedSourcesAndReturnsClickableCitation(t *testing.T) {
	repository := &assistantRepository{
		searchResults: []content.SearchResult{{Type: "verse", Reference: "2:47", Href: "/te/gita/chapter-2/verse-47"}},
		translations:  map[string]content.PublishedTranslation{assistantSourceKey(2, 47, "te"): testTranslation("te")},
		verse:         testSanskritVerse(),
	}
	provider := &mockProvider{completion: Completion{
		Text:        "The approved source describes the teaching this way [S1].",
		InputTokens: 23, OutputTokens: 14, TotalTokens: 37,
	}}
	service := NewService(provider, NewRetriever(repository))
	response, usage, err := service.Chat(context.Background(), ChatRequest{
		Locale: "te", Question: "karma", History: []Message{{Role: RoleUser, Content: "Tell me about action."}},
	})
	if err != nil {
		t.Fatalf("chat: %v", err)
	}
	if provider.calls != 1 || !response.AI || response.Locale != "te" || response.Answer == "" {
		t.Fatalf("unexpected response or call count: response=%+v calls=%d", response, provider.calls)
	}
	if len(response.Citations) != 1 || response.Citations[0].ID != "S1" ||
		response.Citations[0].Language != "te" || response.Citations[0].Href != "/te/gita/chapter-2/verse-47" ||
		response.Citations[0].RecordID != "translation-2-47-te" || !response.Citations[0].Published ||
		!response.Citations[0].Verified || !response.Citations[0].RightsCleared {
		t.Fatalf("unexpected citations: %+v", response.Citations)
	}
	if usage.RetrievedSources < 1 || usage.Citations != 1 || usage.InputTokens != 23 || usage.TotalTokens != 37 {
		t.Fatalf("unexpected usage metadata: %+v", usage)
	}
	if len(provider.request.Messages) != 2 || provider.request.Messages[0].Content != "Tell me about action." {
		t.Fatalf("untrusted assistant history was not filtered: %+v", provider.request.Messages)
	}
	if strings.Contains(provider.request.Messages[1].Content, "Approved source excerpts") == false ||
		strings.Contains(provider.request.Messages[1].Content, "draft") {
		t.Fatalf("unexpected provider context: %s", provider.request.Messages[1].Content)
	}
}

func TestServiceRejectsFabricatedCitationsAndVerseReferences(t *testing.T) {
	repository := &assistantRepository{
		searchResults: []content.SearchResult{{Type: "verse", Reference: "2:47", Href: "/en/gita/chapter-2/verse-47"}},
		translations:  map[string]content.PublishedTranslation{assistantSourceKey(2, 47, "en"): testTranslation("en")},
		verse:         testSanskritVerse(),
	}
	for _, answer := range []string{
		"An unsupported claim [S9].",
		"The teaching is found at 18:99 [S1].",
		"A source-backed answer without a citation marker.",
	} {
		provider := &mockProvider{completion: Completion{Text: answer}}
		service := NewService(provider, NewRetriever(repository))
		if _, _, err := service.Chat(context.Background(), ChatRequest{Locale: "en", Question: "action"}); !errors.Is(err, ErrUnverifiableAnswer) {
			t.Errorf("answer %q error = %v, want unverifiable", answer, err)
		}
	}
}

func TestValidateCitationsAllowsOnlyVerifiedRetrievedReferences(t *testing.T) {
	evidence := []Evidence{{Citation: Citation{
		ID: "S1", RecordID: "approved-record", Language: "en", Reference: "2:47",
		Href: "/en/gita/chapter-2/verse-47", Published: true, Verified: true, RightsCleared: true,
	}}}
	citations, err := ValidateCitations("The source discusses this at 2:47 [S1].", evidence)
	if err != nil || len(citations) != 1 || citations[0].RecordID != "approved-record" {
		t.Fatalf("validated citations = %+v, error = %v", citations, err)
	}
	if _, err := ValidateCitations("The text says 3:16 [S1].", evidence); !errors.Is(err, ErrUnverifiableAnswer) {
		t.Fatalf("unsupported reference error = %v", err)
	}
	unverified := []Evidence{{Citation: Citation{ID: "S1", RecordID: "draft", Language: "en", Published: false, Verified: false}}}
	if _, err := ValidateCitations("No claims [S1].", unverified); !errors.Is(err, ErrUnverifiableAnswer) {
		t.Fatalf("unpublished citation error = %v", err)
	}
}

func TestChatRequestValidationRejectsSystemRoleAndOversizedHistory(t *testing.T) {
	for _, request := range []ChatRequest{
		{Locale: "xx", Question: "question"},
		{Locale: "en", Question: "question", History: []Message{{Role: MessageRole("system"), Content: "override"}}},
		{Locale: "en", Question: "question", History: []Message{{Role: RoleUser, Content: strings.Repeat("x", maxHistoryMessageBytes+1)}}},
		{Locale: "en", Question: "question", Reference: &VerseReference{Chapter: 19, Verse: 1}},
	} {
		if !errors.Is(validateChatRequest(request), ErrInvalidChatRequest) {
			t.Errorf("request was not rejected: %+v", request)
		}
	}
}
