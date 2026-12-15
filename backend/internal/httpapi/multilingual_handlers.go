package httpapi

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgconn"
)

func registerMultilingualRoutes(api chi.Router, h *handler) {
	api.Get("/languages/completeness", h.listLanguageCompleteness)
	api.Get("/languages/{language}/completeness", h.getLanguageCompleteness)
	api.Get("/chapters/{number}/translations/{language}", h.getPublishedChapterTranslation)
	api.Get("/chapters/{number}/verses/{verse}/translations", h.listPublishedTranslations)
	api.Get("/chapters/{number}/verses/{verse}/translations/{language}", h.getPublishedTranslation)
	api.Get("/chapters/{number}/verses/{verse}/word-meanings/{language}", h.getPublishedWordMeanings)
	api.Get("/chapters/{number}/verses/{verse}/explanations/{language}", h.getPublishedExplanation)

	api.Get("/editorial/me", h.editorialMe)
	api.Get("/editorial/translation-intake", h.listTranslationDraftIntake)
	api.Get("/editorial/content", h.listEditorialContent)
	api.Post("/editorial/content", h.createEditorialDraft)
	api.Get("/editorial/content/{contentID}", h.getEditorialContent)
	api.Post("/editorial/content/{contentID}/update", h.updateEditorialDraft)
	api.Post("/editorial/content/{contentID}/submit", h.submitEditorialDraft)
	api.Post("/editorial/content/{contentID}/reviews", h.reviewEditorialDraft)
	api.Post("/editorial/content/{contentID}/publish", h.publishEditorialDraft)
	api.Post("/editorial/content/{contentID}/archive", h.archiveEditorialContent)
	api.Get("/editorial/content/{contentID}/history", h.getEditorialHistory)
}

func (h *handler) multilingualReader(w http.ResponseWriter, r *http.Request) (content.MultilingualReader, bool) {
	if !h.requireRepository(w, r) {
		return nil, false
	}
	reader, ok := h.repo.(content.MultilingualReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "multilingual_content_unavailable", "Multilingual content is not configured.")
		return nil, false
	}
	return reader, true
}

func (h *handler) editorialRepository(w http.ResponseWriter, r *http.Request) (content.EditorialRepository, bool) {
	if !h.requireRepository(w, r) {
		return nil, false
	}
	repository, ok := h.repo.(content.EditorialRepository)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "editorial_workflow_unavailable", "Editorial workflow is not configured.")
		return nil, false
	}
	return repository, true
}

func (h *handler) listLanguageCompleteness(w http.ResponseWriter, r *http.Request) {
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	items, err := reader.ListLanguageCompleteness(r.Context())
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.LanguageCompleteness]{Items: items})
}

func (h *handler) getLanguageCompleteness(w http.ResponseWriter, r *http.Request) {
	language := chi.URLParam(r, "language")
	if !content.IsLanguage(language) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use one of the supported language codes: en, te, hi, kn, ta, ml.")
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetLanguageCompleteness(r.Context(), language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "language_not_found", "No completeness record exists for this language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func multilingualReference(w http.ResponseWriter, r *http.Request, chapterMaximum int) (int, int, bool) {
	chapter, ok := pathNumber(w, r, "number", chapterMaximum)
	if !ok {
		return 0, 0, false
	}
	verse, ok := pathNumber(w, r, "verse", 100)
	if !ok {
		return 0, 0, false
	}
	return chapter, verse, true
}

func requestedPathLanguage(w http.ResponseWriter, r *http.Request) (string, bool) {
	language := chi.URLParam(r, "language")
	if !content.IsLanguage(language) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use one of the supported language codes: en, te, hi, kn, ta, ml.")
		return "", false
	}
	return language, true
}

func (h *handler) listPublishedTranslations(w http.ResponseWriter, r *http.Request) {
	chapter, verse, ok := multilingualReference(w, r, 18)
	if !ok {
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	items, err := reader.ListPublishedTranslations(r.Context(), chapter, verse)
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.PublishedTranslation]{Items: items})
}

func (h *handler) getPublishedTranslation(w http.ResponseWriter, r *http.Request) {
	chapter, verse, ok := multilingualReference(w, r, 18)
	if !ok {
		return
	}
	language, ok := requestedPathLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetPublishedTranslation(r.Context(), chapter, verse, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "translation_not_published", "No published translation exists for this verse and language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) getPublishedWordMeanings(w http.ResponseWriter, r *http.Request) {
	chapter, verse, ok := multilingualReference(w, r, 18)
	if !ok {
		return
	}
	language, ok := requestedPathLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetPublishedWordMeanings(r.Context(), chapter, verse, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "word_meanings_not_published", "No reviewed word meanings are published for this verse and language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) getPublishedExplanation(w http.ResponseWriter, r *http.Request) {
	chapter, verse, ok := multilingualReference(w, r, 18)
	if !ok {
		return
	}
	language, ok := requestedPathLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetPublishedExplanation(r.Context(), chapter, verse, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "explanation_not_published", "No reviewed explanation is published for this verse and language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) getPublishedChapterTranslation(w http.ResponseWriter, r *http.Request) {
	chapter, ok := pathNumber(w, r, "number", 18)
	if !ok {
		return
	}
	language, ok := requestedPathLanguage(w, r)
	if !ok {
		return
	}
	reader, ok := h.multilingualReader(w, r)
	if !ok {
		return
	}
	item, err := reader.GetPublishedChapterTranslation(r.Context(), chapter, language)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "chapter_translation_not_published", "No reviewed chapter metadata is published for this language.")
		return
	}
	if err != nil {
		h.internalError(w, r, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) editorialIdentity(w http.ResponseWriter, r *http.Request) (content.EditorialIdentity, bool) {
	const prefix = "Bearer "
	authorization := r.Header.Get("Authorization")
	if !strings.HasPrefix(authorization, prefix) {
		writeError(w, r, http.StatusUnauthorized, "editorial_authentication_required", "A valid editorial bearer key is required.")
		return content.EditorialIdentity{}, false
	}
	token := strings.TrimSpace(strings.TrimPrefix(authorization, prefix))
	if len(token) < 32 || len(token) > 512 {
		writeError(w, r, http.StatusUnauthorized, "editorial_authentication_required", "A valid editorial bearer key is required.")
		return content.EditorialIdentity{}, false
	}
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return content.EditorialIdentity{}, false
	}
	digest := sha256.Sum256([]byte(token))
	identity, err := repository.AuthenticateEditorialKey(r.Context(), hex.EncodeToString(digest[:]))
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, "editorial_authentication_failed", "The editorial bearer key is invalid or expired.")
		return content.EditorialIdentity{}, false
	}
	return identity, true
}

func (h *handler) editorialMe(w http.ResponseWriter, r *http.Request) {
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	writeNoStoreJSON(w, http.StatusOK, identity)
}

func decodeEditorialJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The editorial request body is not valid JSON.")
		return false
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The editorial request must contain exactly one JSON value.")
		return false
	}
	return true
}

func validEditorialStatus(status content.EditorialStatus) bool {
	switch status {
	case content.EditorialDraft, content.EditorialSubmitted, content.EditorialUnderReview,
		content.EditorialRevisionRequested, content.EditorialApproved, content.EditorialPublished,
		content.EditorialRejected, content.EditorialArchived, content.EditorialUnpublished:
		return true
	default:
		return false
	}
}

func validEditorialContentType(contentType content.EditorialContentType) bool {
	switch contentType {
	case content.ContentTypeVerseTranslation, content.ContentTypeWordMeanings,
		content.ContentTypeVerseExplanation, content.ContentTypeChapterTranslation,
		content.ContentTypeWisdomCategory, content.ContentTypeWisdomTopic:
		return true
	default:
		return false
	}
}

func canReadEditorialContent(identity content.EditorialIdentity) bool {
	return identity.HasRole(content.RoleWriter) || identity.HasRole(content.RoleLanguageReviewer) ||
		identity.HasRole(content.RoleScripturalReviewer) || identity.HasRole(content.RolePublisher)
}

func (h *handler) listEditorialContent(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !canReadEditorialContent(identity) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial role is required to read the workflow queue.")
		return
	}
	query := r.URL.Query()
	filter := content.EditorialListFilter{
		Status:      content.EditorialStatus(query.Get("status")),
		Language:    query.Get("language"),
		ContentType: content.EditorialContentType(query.Get("contentType")),
		Limit:       50,
	}
	if filter.Status != "" && !validEditorialStatus(filter.Status) {
		writeError(w, r, http.StatusBadRequest, "unsupported_editorial_status", "Use a supported editorial workflow status.")
		return
	}
	if filter.Language != "" && !content.IsLanguage(filter.Language) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use one of the supported language codes: en, te, hi, kn, ta, ml.")
		return
	}
	if filter.ContentType != "" && !validEditorialContentType(filter.ContentType) {
		writeError(w, r, http.StatusBadRequest, "unsupported_content_type", "Use a supported editorial content type.")
		return
	}
	if rawLimit := query.Get("limit"); rawLimit != "" {
		limit, err := strconv.Atoi(rawLimit)
		if err != nil || limit < 1 || limit > 100 {
			writeError(w, r, http.StatusBadRequest, "invalid_editorial_list_limit", "The editorial queue limit must be between 1 and 100.")
			return
		}
		filter.Limit = limit
	}
	items, err := repository.ListEditorialContent(r.Context(), identity, filter)
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.EditorialContent]{Items: items})
}

func (h *handler) getEditorialContent(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !canReadEditorialContent(identity) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial role is required to read this content.")
		return
	}
	item, err := repository.GetEditorialContent(r.Context(), identity, chi.URLParam(r, "contentID"))
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) createEditorialDraft(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	var input content.EditorialDraftInput
	if !decodeEditorialJSON(w, r, &input) {
		return
	}
	item, err := repository.CreateEditorialDraft(r.Context(), identity, input)
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusCreated, item)
}

func (h *handler) updateEditorialDraft(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	var input content.EditorialDraftInput
	if !decodeEditorialJSON(w, r, &input) {
		return
	}
	item, err := repository.UpdateEditorialDraft(r.Context(), identity, chi.URLParam(r, "contentID"), input)
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) submitEditorialDraft(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	item, err := repository.SubmitEditorialDraft(r.Context(), identity, chi.URLParam(r, "contentID"))
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) reviewEditorialDraft(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	var input content.EditorialReviewInput
	if !decodeEditorialJSON(w, r, &input) {
		return
	}
	item, err := repository.ReviewEditorialDraft(r.Context(), identity, chi.URLParam(r, "contentID"), input)
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) publishEditorialDraft(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	item, err := repository.PublishEditorialDraft(r.Context(), identity, chi.URLParam(r, "contentID"))
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) archiveEditorialContent(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	var input struct {
		Unpublish bool `json:"unpublish"`
	}
	if !decodeEditorialJSON(w, r, &input) {
		return
	}
	item, err := repository.ArchiveEditorialContent(r.Context(), identity, chi.URLParam(r, "contentID"), input.Unpublish)
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) getEditorialHistory(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !identity.HasRole(content.RoleWriter) && !identity.HasRole(content.RoleLanguageReviewer) &&
		!identity.HasRole(content.RoleScripturalReviewer) && !identity.HasRole(content.RolePublisher) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial role is required to view history.")
		return
	}
	items, err := repository.GetEditorialHistory(r.Context(), identity, chi.URLParam(r, "contentID"))
	if err != nil {
		writeEditorialFailure(w, r, h, err)
		return
	}
	writeNoStoreJSON(w, http.StatusOK, listResponse[content.EditorialHistoryItem]{Items: items})
}

func writeEditorialFailure(w http.ResponseWriter, r *http.Request, h *handler, err error) {
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "editorial_content_not_found", "The editorial record was not found.")
		return
	}
	var databaseError *pgconn.PgError
	if errors.As(err, &databaseError) {
		h.logger.Warn("editorial database rule rejected a request", "request_id", middleware.GetReqID(r.Context()), "sql_state", databaseError.Code)
		status := http.StatusBadRequest
		switch databaseError.Code {
		case "23505", "40001", "40P01":
			status = http.StatusConflict
		case "P0001", "23502", "23503", "23514", "22P02", "22001":
			// Expected validation and trigger failures are returned without database details.
		default:
			h.internalError(w, r, err)
			return
		}
		writeError(w, r, status, "editorial_rule_rejected", "The editorial operation failed a database workflow, provenance, or separation-of-duties rule.")
		return
	}
	message := err.Error()
	if strings.Contains(message, "role required") || strings.Contains(message, "only the") ||
		strings.Contains(message, "authors cannot") || strings.Contains(message, "publisher must") {
		writeError(w, r, http.StatusForbidden, "editorial_permission_denied", message)
		return
	}
	if strings.Contains(message, "editorial account is inactive") {
		writeError(w, r, http.StatusForbidden, "editorial_account_inactive", "The editorial account is inactive.")
		return
	}
	if strings.Contains(message, "editorial identity roles have changed") {
		writeError(w, r, http.StatusUnauthorized, "editorial_authentication_required", "The editorial account permissions changed; authenticate again.")
		return
	}
	safePrefixes := []string{
		"unsupported language", "unsupported content type", "unsupported editorial status", "editorial list limit", "chapter reference", "chapter translations",
		"a registered, rights-approved source", "registered, rights-approved source", "source kind does not match",
		"a source license reference", "source license reference", "translator attribution",
		"explanation author attribution", "translation text",
		"at least one word meaning", "each word meaning", "explanation text", "unsupported interpretation",
		"chapter summary is required", "source record does not exist", "source rights have not been approved",
		"license reference must match", "chapter or verse reference", "canonical revision must be verified",
		"a valid verse reference", "word meaning draft was not linked", "typed editorial draft was not linked",
		"wisdom topic draft was not linked", "wisdom scripture mapping was not linked",
		"wisdom editorial records use", "wisdom content requires author attribution", "a category slug is required",
		"a topic slug is required", "wisdom category does not exist", "wisdom topic does not exist",
		"category title and description are required", "topic title, summary, interpretation, and safety note are required",
		"at least one explicit scripture mapping", "scripture mappings must use", "each scripture mapping requires",
		"canonical revision IDs must be positive", "source references cannot contain", "duplicate scripture mappings",
		"content type, taxonomy or scripture target, and language are immutable", "only submitted content can be reviewed",
		"only the draft author may submit", "published content requires an explicit unpublish request",
		"content requires independent language and scriptural approval", "publication requires two distinct qualified reviewers",
		"publication source rights or license reference is not approved", "publication source rights, kind, or license reference is not approved",
		"AI-assisted content requires two distinct qualified human approvals",
		"review type must be", "unsupported review decision", "review comments are required",
	}
	for _, prefix := range safePrefixes {
		if strings.HasPrefix(message, prefix) {
			writeError(w, r, http.StatusBadRequest, "editorial_request_rejected", message)
			return
		}
	}
	h.internalError(w, r, err)
}
