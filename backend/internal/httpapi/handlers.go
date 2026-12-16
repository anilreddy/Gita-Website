package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	gitaassistant "github.com/anilreddy/Gita-Website/backend/internal/assistant"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

type handler struct {
	repo                  content.Repository
	logger                *slog.Logger
	adminToken            string
	allowedOrigins        []string
	community             CommunityOptions
	assistant             *gitaassistant.Service
	assistantRateLimitKey string
	assistantProviderName string
	assistantModel        string
}

type listResponse[T any] struct {
	Items []T `json:"items"`
}

type errorResponse struct {
	Error struct {
		Code      string `json:"code"`
		Message   string `json:"message"`
		RequestID string `json:"requestId,omitempty"`
	} `json:"error"`
}

func (h *handler) health(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "gita-api"})
}

func (h *handler) ready(w http.ResponseWriter, r *http.Request) {
	if h.repo == nil {
		writeError(w, r, http.StatusServiceUnavailable, "not_ready", "The database is not configured.")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := h.repo.Ready(ctx); err != nil {
		h.logger.Warn("readiness check failed", "request_id", middleware.GetReqID(r.Context()), "error", err)
		writeError(w, r, http.StatusServiceUnavailable, "not_ready", "The content database is not ready.")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

func (h *handler) languages(w http.ResponseWriter, r *http.Request) {
	writePublicJSON(w, http.StatusOK, listResponse[content.Language]{Items: content.Languages}, time.Hour)
}

func (h *handler) listChapters(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	items, err := h.repo.ListChapters(r.Context(), language)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.Chapter]{Items: items})
}

func (h *handler) getChapter(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	number, ok := pathNumber(w, r, "number", 18)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	item, err := h.repo.GetChapter(r.Context(), number, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "chapter_not_found", "This chapter is not available.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) listVerses(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	chapter, ok := pathNumber(w, r, "number", 18)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	if _, err := h.repo.GetChapter(r.Context(), chapter, language); errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "chapter_not_found", "This chapter is not available.")
		return
	} else if err != nil {
		h.internalError(w, r, err)
		return
	}
	items, err := h.repo.ListVerses(r.Context(), chapter, language)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.Verse]{Items: items})
}

func (h *handler) getVerse(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	chapter, ok := pathNumber(w, r, "chapter", 18)
	if !ok {
		return
	}
	verse, ok := pathNumber(w, r, "verse", 100)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	item, err := h.repo.GetVerse(r.Context(), chapter, verse, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "verse_not_found", "No reviewed text is published for this verse reference yet.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) dailyWisdom(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	india := time.FixedZone("Asia/Kolkata", 5*60*60+30*60)
	date := dayInLocation(time.Now(), india)
	if raw := strings.TrimSpace(r.URL.Query().Get("date")); raw != "" {
		parsed, err := time.ParseInLocation("2006-01-02", raw, india)
		if err != nil {
			writeError(w, r, http.StatusBadRequest, "invalid_date", "Use a date in YYYY-MM-DD format.")
			return
		}
		date = parsed
	}
	if !h.requireRepository(w, r) {
		return
	}
	item, err := h.repo.DailyWisdom(r.Context(), language, date)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "daily_wisdom_not_published", "No reviewed daily selection is published for this date and language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) search(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		writeError(w, r, http.StatusBadRequest, "query_required", "Provide a search query.")
		return
	}
	if len(query) > 120 {
		writeError(w, r, http.StatusBadRequest, "query_too_long", "Search queries must be 120 characters or fewer.")
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	items, err := h.repo.Search(r.Context(), language, query)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.SearchResult]{Items: items})
}

func (h *handler) manifest(w http.ResponseWriter, r *http.Request) {
	if !h.requireRepository(w, r) {
		return
	}
	manifest, err := h.repo.ContentManifest(r.Context())
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, manifest)
}

func (h *handler) requireRepository(w http.ResponseWriter, r *http.Request) bool {
	if h.repo != nil {
		return true
	}
	writeError(w, r, http.StatusServiceUnavailable, "content_unavailable", "The content database is not configured.")
	return false
}

func (h *handler) internalError(w http.ResponseWriter, r *http.Request, err error) {
	h.logger.Error("content request failed", "request_id", middleware.GetReqID(r.Context()), "error", err)
	writeError(w, r, http.StatusInternalServerError, "internal_error", "The request could not be completed.")
}

func requestedLanguage(w http.ResponseWriter, r *http.Request) (string, bool) {
	language := strings.TrimSpace(r.URL.Query().Get("locale"))
	if language == "" {
		language = "en"
	}
	if !content.IsLanguage(language) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use one of the supported language codes: en, te, hi, kn, ta, ml.")
		return "", false
	}
	return language, true
}

func pathNumber(w http.ResponseWriter, r *http.Request, key string, maximum int) (int, bool) {
	raw := chi.URLParam(r, key)
	number, err := strconv.Atoi(raw)
	if err != nil || number < 1 || number > maximum {
		writeError(w, r, http.StatusBadRequest, "invalid_reference", "The chapter or verse reference is outside the supported range.")
		return 0, false
	}
	return number, true
}

func dayInLocation(now time.Time, location *time.Location) time.Time {
	year, month, day := now.In(location).Date()
	return time.Date(year, month, day, 0, 0, 0, 0, location)
}

func utcDay(now time.Time) time.Time {
	year, month, day := now.UTC().Date()
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

func writePublicJSON(w http.ResponseWriter, status int, value any, maxAge time.Duration) {
	w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(int(maxAge.Seconds()))+", stale-while-revalidate=300")
	writeJSON(w, status, value)
}

func writeNoStoreJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, value)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	w.Header().Set("Cache-Control", "no-store")
	var body errorResponse
	body.Error.Code = code
	body.Error.Message = message
	body.Error.RequestID = middleware.GetReqID(r.Context())
	writeJSON(w, status, body)
}
