package httpapi

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	gitaassistant "github.com/anilreddy/Gita-Website/backend/internal/assistant"
	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func NewRouter(repo content.Repository, logger *slog.Logger, allowedOrigins []string, adminToken string) http.Handler {
	return NewRouterWithCommunity(repo, logger, allowedOrigins, adminToken, CommunityOptions{})
}

func NewRouterWithCommunity(repo content.Repository, logger *slog.Logger, allowedOrigins []string, adminToken string, communityOptions CommunityOptions) http.Handler {
	return NewRouterWithAssistant(repo, logger, allowedOrigins, adminToken, communityOptions, AssistantOptions{})
}

type AssistantOptions struct {
	Provider     gitaassistant.Provider
	RateLimitKey string
	ProviderName string
	Model        string
}

func NewRouterWithAssistant(repo content.Repository, logger *slog.Logger, allowedOrigins []string, adminToken string, communityOptions CommunityOptions, assistantOptions AssistantOptions) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	if communityOptions.GoogleProvider == nil {
		communityOptions.GoogleProvider = community.NewGoogleHTTPProvider()
	}
	h := &handler{
		repo: repo, logger: logger, adminToken: adminToken,
		allowedOrigins: append([]string(nil), allowedOrigins...), community: communityOptions,
	}
	if assistantOptions.Provider != nil && len(assistantOptions.RateLimitKey) >= 32 {
		h.assistant = gitaassistant.NewService(assistantOptions.Provider, gitaassistant.NewRetriever(repo))
		h.assistantRateLimitKey = assistantOptions.RateLimitKey
		h.assistantProviderName = assistantOptions.ProviderName
		h.assistantModel = assistantOptions.Model
	}
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(requestLogger(logger))
	r.Use(securityHeaders)
	r.Use(requestBounds)
	r.Use(middleware.Timeout(10 * time.Second))
	if len(allowedOrigins) > 0 {
		r.Use(cors.Handler(cors.Options{
			AllowedOrigins:   allowedOrigins,
			AllowedMethods:   []string{http.MethodGet, http.MethodPost, http.MethodOptions},
			AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Admin-Actor", "X-CSRF-Token", "X-Request-ID", "X-Assistant-Session"},
			MaxAge:           300,
			AllowCredentials: false,
		}))
	}

	r.Get("/api/v1/health", h.health)
	r.Get("/api/v1/ready", h.ready)
	r.Route("/api/v1", func(api chi.Router) {
		api.Get("/languages", h.languages)
		api.Get("/chapters", h.listChapters)
		api.Get("/chapters/{number}", h.getChapter)
		api.Get("/chapters/{number}/verses", h.listVerses)
		api.Get("/verses/{chapter}/{verse}", h.getVerse)
		api.Get("/wisdom/categories", h.wisdomCategories)
		api.Get("/wisdom/categories/{slug}", h.wisdomCategory)
		api.Get("/wisdom/topics", h.wisdomTopics)
		api.Get("/wisdom/topics/{slug}", h.wisdomTopic)
		api.Get("/daily-wisdom", h.dailyWisdom)
		api.Get("/search", h.search)
		registerAssistantRoutes(api, h)
		api.Get("/content/manifest", h.manifest)
		api.Get("/scripture/edition", h.scriptureEdition)
		api.Get("/scripture/offline-bundle", h.offlineScriptureBundle)
		registerMultilingualRoutes(api, h)
		registerCommunityRoutes(api, h)
		registerScriptureGovernanceRoutes(api, h)
		api.Post("/admin/scripture/validate", h.adminValidateScripture)
		api.Post("/admin/scripture/imports", h.adminStageScriptureImport)
		api.Get("/admin/scripture/integrity", h.adminScriptureIntegrity)
	})
	return r
}

func requestBounds(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if len(r.URL.RequestURI()) > 2048 {
			writeError(w, r, http.StatusRequestURITooLong, "request_uri_too_long", "The request URL is too long.")
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodPost && r.Method != http.MethodOptions {
			writeError(w, r, http.StatusMethodNotAllowed, "method_not_allowed", "Only reads and protected administrative POST requests are supported.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-site")
		w.Header().Set("Cross-Origin-Opener-Policy", "same-origin")
		w.Header().Set("X-DNS-Prefetch-Control", "off")
		w.Header().Set("X-Permitted-Cross-Domain-Policies", "none")
		next.ServeHTTP(w, r)
	})
}

func requestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			recorder := &statusWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(recorder, r)
			path := strings.SplitN(r.URL.RequestURI(), "?", 2)[0]
			attributes := []any{"request_id", middleware.GetReqID(r.Context()), "method", r.Method,
				"path", path, "status", recorder.status, "duration_ms", time.Since(start).Milliseconds()}
			if !strings.HasPrefix(path, "/api/v1/assistant") {
				attributes = append(attributes, "remote_ip", r.RemoteAddr)
			}
			logger.Info("http request", attributes...)
		})
	}
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(status int) {
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}
