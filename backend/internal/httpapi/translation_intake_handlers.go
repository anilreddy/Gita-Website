package httpapi

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func (h *handler) listTranslationDraftIntake(w http.ResponseWriter, r *http.Request) {
	if !h.requireRepository(w, r) {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !identity.HasRole(content.RoleWriter) && !identity.HasRole(content.RoleLanguageReviewer) &&
		!identity.HasRole(content.RoleScripturalReviewer) && !identity.HasRole(content.RolePublisher) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial role is required to read private translation drafts.")
		return
	}
	reader, ok := h.repo.(content.TranslationDraftIntakeReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "translation_intake_unavailable", "Private translation intake is not configured.")
		return
	}
	query := r.URL.Query()
	filter := content.TranslationDraftIntakeFilter{Language: strings.TrimSpace(query.Get("language")), Limit: 50}
	if filter.Language != "" && !content.IsLanguage(filter.Language) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use a supported language code.")
		return
	}
	if raw := query.Get("chapter"); raw != "" {
		chapter, err := strconv.Atoi(raw)
		if err != nil || chapter < 1 || chapter > 18 {
			writeError(w, r, http.StatusBadRequest, "invalid_reference", "Chapter must be between 1 and 18.")
			return
		}
		filter.Chapter = chapter
	}
	if raw := query.Get("limit"); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > 100 {
			writeError(w, r, http.StatusBadRequest, "invalid_limit", "Limit must be between 1 and 100.")
			return
		}
		filter.Limit = limit
	}
	result, err := reader.ListTranslationDraftIntake(r.Context(), filter)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, result)
}
