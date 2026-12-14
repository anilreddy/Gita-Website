package httpapi

import (
	"context"
	"crypto/hmac"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/scripture"
)

type scriptureAdminRepository interface {
	StageScriptureImport(ctx context.Context, bundle scripture.Bundle, actor string) (scripture.StageResult, error)
	ScriptureDatabaseIntegrity(ctx context.Context, importID int64) (scripture.DatabaseReport, error)
}

type offlineScriptureItem struct {
	Chapter         int                      `json:"chapter"`
	Verse           int                      `json:"verse"`
	Sanskrit        string                   `json:"sanskrit"`
	Transliteration string                   `json:"transliteration"`
	Provenance      *content.VerseProvenance `json:"provenance"`
}

func (h *handler) scriptureEdition(w http.ResponseWriter, r *http.Request) {
	if !h.requireRepository(w, r) {
		return
	}
	reader, ok := h.repo.(content.ScriptureReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "scripture_unavailable", "Published scripture metadata is not configured.")
		return
	}
	edition, err := reader.GetPublishedScriptureEdition(r.Context())
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "scripture_not_published", "No verified scripture edition is published.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, edition)
}

func (h *handler) offlineScriptureBundle(w http.ResponseWriter, r *http.Request) {
	if !h.requireRepository(w, r) {
		return
	}
	manifest, err := h.repo.ContentManifest(r.Context())
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	if !manifest.Downloadable || manifest.PublishedVerses != 700 || manifest.ScriptureEdition == nil {
		writeError(w, r, http.StatusNotFound, "offline_scripture_not_published", "A complete, verified 700-reference edition is not published for offline reading.")
		return
	}
	reader, ok := h.repo.(content.ScriptureReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "scripture_unavailable", "The verified scripture bundle is not available.")
		return
	}
	verses, err := reader.ListPublishedScripture(r.Context())
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	if !hasCompleteVerifiedReferenceSet(verses) {
		writeError(w, r, http.StatusServiceUnavailable, "offline_bundle_incomplete", "The published scripture bundle failed its completeness and provenance checks.")
		return
	}
	items := make([]offlineScriptureItem, 0, len(verses))
	for _, verse := range verses {
		items = append(items, offlineScriptureItem{
			Chapter: verse.Chapter, Verse: verse.Verse, Sanskrit: verse.Sanskrit,
			Transliteration: *verse.Transliteration, Provenance: verse.Provenance,
		})
	}
	writeNoStoreJSON(w, http.StatusOK, map[string]any{
		"schemaVersion": 1,
		"edition":       manifest.ScriptureEdition,
		"items":         items,
	})
}

func (h *handler) adminValidateScripture(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	bundle, ok := decodeScriptureBundle(w, r)
	if !ok {
		return
	}
	report := scripture.Validate(bundle)
	status := http.StatusOK
	if !report.Valid {
		status = http.StatusUnprocessableEntity
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, report)
}

func (h *handler) adminStageScriptureImport(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	actor := strings.TrimSpace(r.Header.Get("X-Admin-Actor"))
	if actor == "" || len(actor) > 80 || strings.ContainsAny(actor, "\r\n\x00") {
		writeError(w, r, http.StatusBadRequest, "invalid_admin_actor", "Provide a short X-Admin-Actor label for the audit record.")
		return
	}
	bundle, ok := decodeScriptureBundle(w, r)
	if !ok {
		return
	}
	report := scripture.Validate(bundle)
	if !report.Valid {
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusUnprocessableEntity, report)
		return
	}
	adminRepository, ok := h.repo.(scriptureAdminRepository)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "scripture_import_unavailable", "The administrative scripture importer is not configured.")
		return
	}
	result, err := adminRepository.StageScriptureImport(r.Context(), bundle, actor)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	status := http.StatusCreated
	if result.AlreadyStaged {
		status = http.StatusOK
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, result)
}

func (h *handler) adminScriptureIntegrity(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	adminRepository, ok := h.repo.(scriptureAdminRepository)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "scripture_import_unavailable", "The administrative scripture integrity report is not configured.")
		return
	}
	var importID int64
	if raw := strings.TrimSpace(r.URL.Query().Get("importId")); raw != "" {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed < 1 {
			writeError(w, r, http.StatusBadRequest, "invalid_import_id", "importId must be a positive integer.")
			return
		}
		importID = parsed
	}
	report, err := adminRepository.ScriptureDatabaseIntegrity(r.Context(), importID)
	if err != nil {
		if errors.Is(err, scripture.ErrImportNotFound) {
			writeError(w, r, http.StatusNotFound, "scripture_import_not_found", "The requested scripture import was not found.")
			return
		}
		h.internalError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, report)
}

func (h *handler) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	w.Header().Set("Cache-Control", "no-store")
	if h.adminToken == "" {
		writeError(w, r, http.StatusServiceUnavailable, "admin_api_disabled", "Administrative scripture operations are disabled.")
		return false
	}
	scheme, token, found := strings.Cut(r.Header.Get("Authorization"), " ")
	if !found || !strings.EqualFold(scheme, "Bearer") || token == "" || strings.TrimSpace(token) != token || !hmac.Equal([]byte(token), []byte(h.adminToken)) {
		w.Header().Set("WWW-Authenticate", `Bearer realm="GITA scripture administration"`)
		writeError(w, r, http.StatusUnauthorized, "admin_authentication_required", "A valid administrative bearer token is required.")
		return false
	}
	return true
}

func decodeScriptureBundle(w http.ResponseWriter, r *http.Request) (scripture.Bundle, bool) {
	bundle, err := scripture.DecodeBundle(r.Body)
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid_scripture_bundle", "The request body must be one bounded JSON scripture bundle with the supported schema.")
		return scripture.Bundle{}, false
	}
	return bundle, true
}

func hasCompleteVerifiedReferenceSet(verses []content.Verse) bool {
	if len(verses) != 700 {
		return false
	}
	var seen [19][101]bool
	for _, verse := range verses {
		if verse.Chapter < 1 || verse.Chapter > 18 || verse.Verse < 1 ||
			verse.Verse > scripture.CanonicalVerseCounts[verse.Chapter] || seen[verse.Chapter][verse.Verse] {
			return false
		}
		if verse.Sanskrit == "" || verse.Transliteration == nil || strings.TrimSpace(*verse.Transliteration) == "" ||
			verse.Provenance == nil || verse.Provenance.VerificationMethod == "" ||
			verse.Provenance.VerifiedBy == "" || verse.Provenance.VerifiedAt.IsZero() ||
			verse.Provenance.Edition.Slug == "" || verse.Provenance.Edition.Source.Title == "" ||
			verse.Provenance.Edition.Source.License == "" {
			return false
		}
		seen[verse.Chapter][verse.Verse] = true
	}
	for chapter := 1; chapter <= 18; chapter++ {
		for number := 1; number <= scripture.CanonicalVerseCounts[chapter]; number++ {
			if !seen[chapter][number] {
				return false
			}
		}
	}
	return true
}
