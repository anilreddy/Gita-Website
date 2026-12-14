package httpapi

import (
	"errors"
	"net/http"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
)

func (h *handler) wisdomReader(w http.ResponseWriter, r *http.Request) (content.WisdomReader, bool) {
	if !h.requireRepository(w, r) {
		return nil, false
	}
	reader, ok := h.repo.(content.WisdomReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "wisdom_content_unavailable", "Wisdom discovery is not configured.")
		return nil, false
	}
	return reader, true
}

func (h *handler) wisdomCategories(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.wisdomReader(w, r)
	if !ok {
		return
	}
	items, err := reader.ListWisdomCategories(r.Context(), language)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.WisdomCategory]{Items: items})
}

func (h *handler) wisdomCategory(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.wisdomReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetWisdomCategory(r.Context(), chi.URLParam(r, "slug"), language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "wisdom_category_not_found", "This wisdom category is not available.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) wisdomTopics(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	items, err := h.repo.ListWisdomTopics(r.Context(), language)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.WisdomTopic]{Items: items})
}

func (h *handler) wisdomTopic(w http.ResponseWriter, r *http.Request) {
	language, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.wisdomReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetWisdomTopic(r.Context(), chi.URLParam(r, "slug"), language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "wisdom_topic_not_found", "This wisdom topic is not available.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}
