package httpapi

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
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
		// Per-IP limit for public reads (including /search). Health/readiness
		// above are outside this group and stay unthrottled for probes.
		api.Use(publicReadRateLimit(newPublicReadRateLimiter(publicReadMaxPerMinute, publicReadWindow)))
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

// Public read rate limit: at most publicReadMaxPerMinute GET requests per
// minute from one client IP across the public /api/v1 read routes (including
// /search). The limit is intentionally generous for normal browsing — a human
// session issues far fewer reads — and exists to blunt scraping floods. It is
// deliberately separate from the assistant and community limits, which are
// stricter, Postgres-backed, and unchanged by this middleware.
//
// The client IP comes from clientAddress, which reads r.RemoteAddr after
// chi's RealIP middleware. Behind Cloudflare/Fly the edge must strip and
// replace client-supplied forwarding headers (see SECURITY_AND_RBAC.md);
// otherwise a spoofed X-Forwarded-For can both evade this limit and get
// another client blocked. This limiter is in-memory and per-process: each API
// replica keeps its own counters, so the effective limit scales with the
// replica count.
const (
	publicReadMaxPerMinute = 600
	publicReadWindow       = time.Minute
)

type publicReadBucket struct {
	windowStart time.Time
	count       int
}

type publicReadRateLimiter struct {
	mu      sync.Mutex
	limit   int
	window  time.Duration
	buckets map[string]*publicReadBucket
}

func newPublicReadRateLimiter(limit int, window time.Duration) *publicReadRateLimiter {
	return &publicReadRateLimiter{limit: limit, window: window, buckets: make(map[string]*publicReadBucket)}
}

// allow reports whether the client may make one more public read, and how
// long to wait when it may not.
func (l *publicReadRateLimiter) allow(ip string, now time.Time) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	bucket, ok := l.buckets[ip]
	if !ok || now.Sub(bucket.windowStart) >= l.window {
		l.buckets[ip] = &publicReadBucket{windowStart: now, count: 1}
		l.pruneLocked(now)
		return true, 0
	}
	if bucket.count >= l.limit {
		return false, time.Until(bucket.windowStart.Add(l.window))
	}
	bucket.count++
	return true, 0
}

// pruneLocked drops buckets whose window has expired. It runs when a new
// bucket is created, and only once the map is large, so the map stays bounded
// without a background goroutine.
func (l *publicReadRateLimiter) pruneLocked(now time.Time) {
	if len(l.buckets) < 4096 {
		return
	}
	for ip, bucket := range l.buckets {
		if now.Sub(bucket.windowStart) >= l.window {
			delete(l.buckets, ip)
		}
	}
}

// publicReadRateLimit limits GET requests under /api/v1 per client IP.
// Non-GET requests (assistant chat, community writes, admin POSTs) pass
// through untouched, so the assistant and community limits keep working
// exactly as before.
func publicReadRateLimit(limiter *publicReadRateLimiter) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				next.ServeHTTP(w, r)
				return
			}
			allowed, retryAfter := limiter.allow(clientAddress(r), time.Now())
			if !allowed {
				seconds := int(retryAfter.Seconds()) + 1
				if seconds < 1 {
					seconds = 1
				}
				w.Header().Set("Retry-After", strconv.Itoa(seconds))
				writeError(w, r, http.StatusTooManyRequests, "rate_limit_exceeded", "Too many requests. Try again shortly.")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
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
