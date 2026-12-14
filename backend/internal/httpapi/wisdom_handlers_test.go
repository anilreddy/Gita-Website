package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type wisdomStubRepository struct {
	stubRepository
	categories []content.WisdomCategory
	topics     []content.WisdomTopic
}

func (s wisdomStubRepository) ListWisdomCategories(_ context.Context, language string) ([]content.WisdomCategory, error) {
	items := make([]content.WisdomCategory, 0, len(s.categories))
	for _, item := range s.categories {
		item.Language = language
		items = append(items, item)
	}
	return items, nil
}

func (s wisdomStubRepository) GetWisdomCategory(_ context.Context, slug, language string) (content.WisdomCategory, error) {
	for _, item := range s.categories {
		if item.Slug == slug {
			item.Language = language
			return item, nil
		}
	}
	return content.WisdomCategory{}, content.ErrNotFound
}

func (s wisdomStubRepository) ListWisdomTopics(_ context.Context, language string) ([]content.WisdomTopic, error) {
	items := make([]content.WisdomTopic, 0, len(s.topics))
	for _, item := range s.topics {
		item.Language = language
		items = append(items, item)
	}
	return items, nil
}

func (s wisdomStubRepository) GetWisdomTopic(_ context.Context, slug, language string) (content.WisdomTopic, error) {
	for _, item := range s.topics {
		if item.Slug == slug {
			item.Language = language
			return item, nil
		}
	}
	return content.WisdomTopic{}, content.ErrNotFound
}

func TestWisdomCategoryRoutePreservesRequestedLocale(t *testing.T) {
	repo := wisdomStubRepository{
		categories: []content.WisdomCategory{{
			Slug: "mind-and-attention", Language: "te", TopicCount: 3,
			PublishedTopicCount: 0, ContentPublished: false,
			Topics: []content.WisdomTopic{},
		}},
	}
	recorder := httptest.NewRecorder()
	testRouter(repo).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,
		"/api/v1/wisdom/categories/mind-and-attention?locale=te", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	if !strings.Contains(recorder.Body.String(), `"language":"te"`) {
		t.Fatalf("requested locale missing: %s", recorder.Body.String())
	}
	if strings.Contains(recorder.Body.String(), "Mind and attention") {
		t.Fatalf("English category title was substituted for Telugu: %s", recorder.Body.String())
	}
}

func TestWisdomTopicRouteReturnsNotFoundForUnknownSlug(t *testing.T) {
	recorder := httptest.NewRecorder()
	testRouter(wisdomStubRepository{}).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,
		"/api/v1/wisdom/topics/not-a-topic?locale=en", nil))
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", recorder.Code)
	}
	if !strings.Contains(recorder.Body.String(), "wisdom_topic_not_found") {
		t.Fatalf("unexpected body: %s", recorder.Body.String())
	}
}

func TestWisdomRoutesFailClosedWhenReaderIsUnavailable(t *testing.T) {
	recorder := httptest.NewRecorder()
	testRouter(stubRepository{}).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,
		"/api/v1/wisdom/categories?locale=en", nil))
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", recorder.Code)
	}
}
