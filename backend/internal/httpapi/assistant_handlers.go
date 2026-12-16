package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	gitaassistant "github.com/anilreddy/Gita-Website/backend/internal/assistant"
	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

const (
	assistantRequestMaxBytes = 24 << 10
	assistantIPMaxPerHour    = 24
	assistantSessionMaxHour  = 8
)

var assistantSessionPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{16,128}$`)

type assistantRateLimitStore interface {
	AllowAssistantAction(context.Context, string, string, int, time.Duration) (bool, error)
}

type assistantStatus struct {
	Enabled                    bool     `json:"enabled"`
	SupportedLocales           []string `json:"supportedLocales"`
	RequiresApprovedSources    bool     `json:"requiresApprovedSources"`
	ConversationStoredOnServer bool     `json:"conversationStoredOnServer"`
}

type assistantSuggestion struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

type assistantSuggestionList struct {
	Locale string                `json:"locale"`
	Items  []assistantSuggestion `json:"items"`
}

func registerAssistantRoutes(api chi.Router, h *handler) {
	api.Get("/assistant/status", h.assistantStatus)
	api.Get("/assistant/suggestions", h.assistantSuggestions)
	api.Post("/assistant/chat", h.assistantChat)
}

func (h *handler) assistantStatus(w http.ResponseWriter, r *http.Request) {
	locales := make([]string, 0, len(content.Languages))
	for _, language := range content.Languages {
		locales = append(locales, language.Code)
	}
	_, rateLimited := h.repo.(assistantRateLimitStore)
	_, multilingual := h.repo.(content.MultilingualReader)
	writeNoStoreJSON(w, http.StatusOK, assistantStatus{
		Enabled:          h.assistant != nil && h.repo != nil && rateLimited && multilingual,
		SupportedLocales: locales, RequiresApprovedSources: true,
		ConversationStoredOnServer: false,
	})
}

func (h *handler) assistantSuggestions(w http.ResponseWriter, r *http.Request) {
	locale, ok := requestedLanguage(w, r)
	if !ok {
		return
	}
	writeNoStoreJSON(w, http.StatusOK, assistantSuggestionList{Locale: locale, Items: assistantSuggestionsFor(locale)})
}

func assistantSuggestionsFor(locale string) []assistantSuggestion {
	items, ok := map[string][]assistantSuggestion{
		"en": {
			{ID: "verse-context", Text: "Help me understand a published verse using sources in this language."},
			{ID: "chapter-context", Text: "What approved chapter context is available for this question?"},
			{ID: "reflection", Text: "Offer a reflection question based only on the published sources."},
		},
		"hi": {
			{ID: "verse-context", Text: "इस भाषा के प्रकाशित स्रोतों से किसी श्लोक को समझने में मेरी मदद करें।"},
			{ID: "chapter-context", Text: "इस प्रश्न के लिए अध्याय का कौन-सा स्वीकृत संदर्भ उपलब्ध है?"},
			{ID: "reflection", Text: "केवल प्रकाशित स्रोतों के आधार पर मनन का एक प्रश्न दें।"},
		},
		"te": {
			{ID: "verse-context", Text: "ఈ భాషలోని ప్రచురిత మూలాల ఆధారంగా శ్లోకాన్ని అర్థం చేసుకోవడంలో సహాయం చేయండి."},
			{ID: "chapter-context", Text: "ఈ ప్రశ్నకు ఏ ఆమోదిత అధ్యాయ సందర్భం అందుబాటులో ఉంది?"},
			{ID: "reflection", Text: "ప్రచురిత మూలాల ఆధారంగానే ఒక మనన ప్రశ్నను సూచించండి."},
		},
		"kn": {
			{ID: "verse-context", Text: "ಈ ಭಾಷೆಯ ಪ್ರಕಟಿತ ಮೂಲಗಳನ್ನು ಬಳಸಿ ಒಂದು ಶ್ಲೋಕವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡಿ."},
			{ID: "chapter-context", Text: "ಈ ಪ್ರಶ್ನೆಗೆ ಯಾವ ಅನುಮೋದಿತ ಅಧ್ಯಾಯದ ಸಂದರ್ಭ ಲಭ್ಯವಿದೆ?"},
			{ID: "reflection", Text: "ಪ್ರಕಟಿತ ಮೂಲಗಳನ್ನಷ್ಟೇ ಆಧರಿಸಿ ಒಂದು ಚಿಂತನಾ ಪ್ರಶ್ನೆಯನ್ನು ಸೂಚಿಸಿ."},
		},
		"ta": {
			{ID: "verse-context", Text: "இந்த மொழியில் வெளியிடப்பட்ட ஆதாரங்களைப் பயன்படுத்தி ஒரு செய்யுளைப் புரிந்துகொள்ள உதவுங்கள்."},
			{ID: "chapter-context", Text: "இந்தக் கேள்விக்கு எந்த அங்கீகரிக்கப்பட்ட அத்தியாயச் சூழல் கிடைக்கிறது?"},
			{ID: "reflection", Text: "வெளியிடப்பட்ட ஆதாரங்களை மட்டுமே கொண்டு ஒரு சிந்தனைக் கேள்வியைத் தருங்கள்."},
		},
		"ml": {
			{ID: "verse-context", Text: "ഈ ഭാഷയിൽ പ്രസിദ്ധീകരിച്ച ഉറവിടങ്ങൾ ഉപയോഗിച്ച് ഒരു ശ്ലോകം മനസ്സിലാക്കാൻ സഹായിക്കൂ."},
			{ID: "chapter-context", Text: "ഈ ചോദ്യത്തിന് അംഗീകരിച്ച ഏത് അധ്യായസന്ദർഭമാണ് ലഭ്യമായത്?"},
			{ID: "reflection", Text: "പ്രസിദ്ധീകരിച്ച ഉറവിടങ്ങളെ മാത്രം അടിസ്ഥാനമാക്കി ഒരു ചിന്താചോദ്യം നൽകൂ."},
		},
	}[locale]
	if !ok {
		return []assistantSuggestion{}
	}
	return items
}

func (h *handler) assistantChat(w http.ResponseWriter, r *http.Request) {
	if h.assistant == nil || h.repo == nil {
		writeError(w, r, http.StatusServiceUnavailable, "assistant_not_configured", "The learning assistant is not configured on this server.")
		return
	}
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		writeError(w, r, http.StatusUnsupportedMediaType, "invalid_content_type", "Send an application/json request body.")
		return
	}
	var request gitaassistant.ChatRequest
	if !decodeAssistantJSON(w, r, &request) {
		return
	}
	if !h.allowAssistantRequest(w, r) {
		return
	}
	started := time.Now()
	response, usage, err := h.assistant.Chat(r.Context(), request)
	if err != nil {
		h.logAssistantFailure(r, request.Locale, err)
		switch {
		case errors.Is(err, gitaassistant.ErrInvalidChatRequest):
			writeError(w, r, http.StatusBadRequest, "invalid_assistant_request", "Use a supported language, a short question, and an optional valid verse reference.")
		case errors.Is(err, gitaassistant.ErrEvidenceUnavailable):
			writeError(w, r, http.StatusUnprocessableEntity, "assistant_evidence_unavailable", "No approved source material is available for this question in the selected language. No language fallback was used.")
		case errors.Is(err, gitaassistant.ErrUnverifiableAnswer):
			writeError(w, r, http.StatusBadGateway, "assistant_answer_unverified", "The generated answer could not be verified against the available citations. Please try again or open a published source.")
		case errors.Is(err, gitaassistant.ErrAssistantUnavailable), errors.Is(err, gitaassistant.ErrRetrievalUnavailable):
			writeError(w, r, http.StatusServiceUnavailable, "assistant_unavailable", "The learning assistant is temporarily unavailable.")
		default:
			var providerError *gitaassistant.ProviderError
			if errors.As(err, &providerError) {
				h.writeAssistantProviderError(w, r, providerError)
				return
			}
			writeError(w, r, http.StatusServiceUnavailable, "assistant_unavailable", "The learning assistant is temporarily unavailable.")
		}
		return
	}
	h.logger.Info("assistant response generated",
		"request_id", middleware.GetReqID(r.Context()), "locale", usage.Locale,
		"provider", h.assistantProviderName, "model", h.assistantModel,
		"retrieved_sources", usage.RetrievedSources, "validated_citations", usage.Citations,
		"input_tokens", usage.InputTokens, "output_tokens", usage.OutputTokens,
		"total_tokens", usage.TotalTokens, "duration_ms", time.Since(started).Milliseconds())
	writeNoStoreJSON(w, http.StatusOK, response)
}

func decodeAssistantJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, assistantRequestMaxBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, r, http.StatusRequestEntityTooLarge, "request_body_too_large", "The assistant request body exceeds the size limit.")
		} else {
			writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The assistant request body is not valid JSON.")
		}
		return false
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The assistant request must contain exactly one JSON value.")
		return false
	}
	return true
}

func (h *handler) allowAssistantRequest(w http.ResponseWriter, r *http.Request) bool {
	store, ok := h.repo.(assistantRateLimitStore)
	if !ok || len(h.assistantRateLimitKey) < 32 {
		writeError(w, r, http.StatusServiceUnavailable, "assistant_rate_limit_unavailable", "The learning assistant is not available until rate limiting is configured.")
		return false
	}
	address := clientAddress(r)
	if !h.allowAssistantBucket(w, r, store, "assistant_ip", address, assistantIPMaxPerHour) {
		return false
	}
	if session := strings.TrimSpace(r.Header.Get("X-Assistant-Session")); session != "" {
		if !assistantSessionPattern.MatchString(session) {
			writeError(w, r, http.StatusBadRequest, "invalid_assistant_session", "The anonymous assistant session token is invalid.")
			return false
		}
		if !h.allowAssistantBucket(w, r, store, "assistant_session", session, assistantSessionMaxHour) {
			return false
		}
	}
	return true
}

func (h *handler) allowAssistantBucket(w http.ResponseWriter, r *http.Request, store assistantRateLimitStore, scope, identifier string, maximum int) bool {
	fingerprint, err := community.Fingerprint(h.assistantRateLimitKey, scope, identifier)
	if err != nil {
		h.logger.Error("assistant rate limit failed", "request_id", middleware.GetReqID(r.Context()), "operation", "fingerprint")
		writeError(w, r, http.StatusServiceUnavailable, "assistant_rate_limit_unavailable", "The learning assistant is temporarily unavailable.")
		return false
	}
	allowed, err := store.AllowAssistantAction(r.Context(), scope, fingerprint, maximum, time.Hour)
	if err != nil {
		h.logger.Error("assistant rate limit failed", "request_id", middleware.GetReqID(r.Context()), "operation", "store")
		writeError(w, r, http.StatusServiceUnavailable, "assistant_rate_limit_unavailable", "The learning assistant is temporarily unavailable.")
		return false
	}
	if !allowed {
		w.Header().Set("Retry-After", "3600")
		writeError(w, r, http.StatusTooManyRequests, "assistant_rate_limit_exceeded", "You have reached the anonymous assistant limit. Try again later.")
		return false
	}
	return true
}

func (h *handler) writeAssistantProviderError(w http.ResponseWriter, r *http.Request, providerError *gitaassistant.ProviderError) {
	switch providerError.Kind {
	case gitaassistant.ProviderRateLimited:
		delay := providerError.RetryAfter
		if delay <= 0 || delay > time.Hour {
			delay = time.Minute
		}
		w.Header().Set("Retry-After", strconv.Itoa(int(delay.Seconds())))
		writeError(w, r, http.StatusServiceUnavailable, "assistant_provider_busy", "The AI provider is busy. Please try again shortly.")
	case gitaassistant.ProviderTimedOut, gitaassistant.ProviderUnavailable:
		writeError(w, r, http.StatusServiceUnavailable, "assistant_provider_unavailable", "The AI provider did not respond in time. Please try again shortly.")
	default:
		writeError(w, r, http.StatusBadGateway, "assistant_provider_error", "The AI provider could not produce a verifiable response.")
	}
}

func (h *handler) logAssistantFailure(r *http.Request, locale string, err error) {
	attributes := []any{"request_id", middleware.GetReqID(r.Context()), "locale", locale,
		"provider", h.assistantProviderName, "model", h.assistantModel}
	var providerError *gitaassistant.ProviderError
	if errors.As(err, &providerError) {
		attributes = append(attributes, "provider_error", providerError.Kind, "provider_status", providerError.StatusCode)
	} else if errors.Is(err, gitaassistant.ErrEvidenceUnavailable) {
		attributes = append(attributes, "outcome", "evidence_unavailable")
	} else if errors.Is(err, gitaassistant.ErrUnverifiableAnswer) {
		attributes = append(attributes, "outcome", "citation_validation_failed")
	} else {
		attributes = append(attributes, "outcome", "request_failed")
	}
	h.logger.Warn("assistant request not completed", attributes...)
}
