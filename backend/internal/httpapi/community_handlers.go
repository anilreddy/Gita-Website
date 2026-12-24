package httpapi

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

const (
	communitySessionCookie = "gita_community_session"
	communityCSRFCookie    = "gita_community_csrf"
	communityOAuthCookie   = "gita_community_oauth_state"
	communitySessionAge    = 30 * 24 * time.Hour
	communityMagicAge      = 15 * time.Minute
	communityOAuthAge      = 10 * time.Minute
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type communityUserResponse struct {
	ID              string    `json:"id"`
	Email           string    `json:"email"`
	DisplayName     string    `json:"displayName"`
	PreferredLocale string    `json:"preferredLocale"`
	CreatedAt       time.Time `json:"createdAt"`
}

type communityAuthConfigResponse struct {
	GoogleEnabled         bool `json:"googleEnabled"`
	EmailMagicLinkEnabled bool `json:"emailMagicLinkEnabled"`
	SubmissionsEnabled    bool `json:"submissionsEnabled"`
}

type communityComparison struct {
	Verse        content.Verse                  `json:"verse"`
	Translations []content.PublishedTranslation `json:"translations"`
}

type communityListResponse[T any] struct {
	Items []T `json:"items"`
}

type communityModerationResponse struct {
	Suggestion content.CommunitySuggestion `json:"suggestion"`
	Published  bool                        `json:"published"`
	Message    string                      `json:"message"`
}

func registerCommunityRoutes(api chi.Router, h *handler) {
	api.Get("/community/auth/config", h.communityAuthConfig)
	api.Post("/community/auth/email", h.requestCommunityMagicLink)
	api.Post("/community/auth/email/verify", h.verifyCommunityMagicLink)
	api.Post("/community/auth/amplify/bridge", h.bridgeAmplifyCommunityIdentity)
	api.Get("/community/auth/google/start", h.startCommunityGoogleOAuth)
	api.Get("/community/auth/google/callback", h.completeCommunityGoogleOAuth)
	api.Get("/community/me", h.getCommunityUser)
	api.Post("/community/auth/logout", h.logoutCommunityUser)
	api.Post("/community/profile", h.updateCommunityProfile)
	api.Get("/community/translations/compare/{chapter}/{verse}", h.comparePublicTranslations)
	api.Get("/community/suggestions", h.listOwnCommunitySuggestions)
	api.Post("/community/suggestions", h.submitCommunitySuggestion)
	api.Post("/community/suggestions/{suggestionID}/withdraw", h.withdrawCommunitySuggestion)
	api.Get("/editorial/community-suggestions", h.listCommunityModerationQueue)
	api.Post("/editorial/community-suggestions/{suggestionID}/moderate", h.moderateCommunitySuggestion)
}

func (h *handler) communityAuthConfig(w http.ResponseWriter, r *http.Request) {
	_, repositoryReady := h.communityRepository()
	available := repositoryReady && h.community.authReady()
	googleEnabled := available && h.community.googleReady()
	emailEnabled := available && h.community.emailLinkReady()
	writeNoStoreJSON(w, http.StatusOK, communityAuthConfigResponse{
		GoogleEnabled: googleEnabled, EmailMagicLinkEnabled: emailEnabled,
		SubmissionsEnabled: available && (googleEnabled || emailEnabled),
	})
}

func (h *handler) communityRepository() (content.CommunityRepository, bool) {
	if h.repo == nil {
		return nil, false
	}
	repository, ok := h.repo.(content.CommunityRepository)
	return repository, ok
}

func (h *handler) communityService(w http.ResponseWriter, r *http.Request) (content.CommunityRepository, bool) {
	if !h.requireRepository(w, r) {
		return nil, false
	}
	repository, ok := h.communityRepository()
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "community_unavailable", "Community services are not configured.")
		return nil, false
	}
	return repository, true
}

func (h *handler) communityAuthService(w http.ResponseWriter, r *http.Request) (content.CommunityRepository, bool) {
	repository, ok := h.communityService(w, r)
	if !ok {
		return nil, false
	}
	if !h.community.authReady() {
		writeError(w, r, http.StatusServiceUnavailable, "community_auth_unavailable", "Community sign-in is not configured on this server.")
		return nil, false
	}
	return repository, true
}

func (h *handler) requireCommunityOrigin(w http.ResponseWriter, r *http.Request) bool {
	requestOrigin := normalizeOrigin(r.Header.Get("Origin"))
	if requestOrigin == "" {
		writeError(w, r, http.StatusForbidden, "origin_check_failed", "This request must come from the GITA website.")
		return false
	}
	if configuredOrigin := normalizeOrigin(h.community.PublicSiteURL); configuredOrigin != "" && requestOrigin == configuredOrigin {
		return true
	}
	for _, allowed := range h.allowedOrigins {
		if configuredOrigin := normalizeOrigin(allowed); configuredOrigin != "" && requestOrigin == configuredOrigin {
			return true
		}
	}
	writeError(w, r, http.StatusForbidden, "origin_check_failed", "This request must come from the GITA website.")
	return false
}

func (h *handler) requireCommunityCSRF(w http.ResponseWriter, r *http.Request, session content.CommunitySession) bool {
	cookie, err := r.Cookie(communityCSRFCookie)
	provided := r.Header.Get("X-CSRF-Token")
	if err != nil || cookie.Value == "" || provided == "" || len(provided) > 256 ||
		subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(provided)) != 1 {
		writeError(w, r, http.StatusForbidden, "csrf_check_failed", "The request security token is missing or invalid. Refresh the page and try again.")
		return false
	}
	digest := community.HashToken(provided)
	if subtle.ConstantTimeCompare([]byte(digest), []byte(session.CSRFTokenHash)) != 1 {
		writeError(w, r, http.StatusForbidden, "csrf_check_failed", "The request security token is missing or invalid. Refresh the page and try again.")
		return false
	}
	return true
}

func (h *handler) communitySession(w http.ResponseWriter, r *http.Request, clearInvalid bool) (content.CommunityRepository, content.CommunitySession, bool) {
	repository, ok := h.communityService(w, r)
	if !ok {
		return nil, content.CommunitySession{}, false
	}
	if !h.community.authReady() {
		writeError(w, r, http.StatusServiceUnavailable, "community_auth_unavailable", "Community sign-in is not configured on this server.")
		return nil, content.CommunitySession{}, false
	}
	cookie, err := r.Cookie(communitySessionCookie)
	if err != nil || cookie.Value == "" || len(cookie.Value) > 256 {
		writeError(w, r, http.StatusUnauthorized, "community_authentication_required", "Sign in with a verified community account to continue.")
		return nil, content.CommunitySession{}, false
	}
	session, err := repository.GetCommunitySession(r.Context(), community.HashToken(cookie.Value))
	if err != nil {
		if clearInvalid {
			clearCommunityCookies(w, h.community.CookieSecure)
		}
		if errors.Is(err, content.ErrNotFound) {
			writeError(w, r, http.StatusUnauthorized, "community_session_expired", "Your community session has expired. Sign in again.")
			return nil, content.CommunitySession{}, false
		}
		h.communityInternalError(w, r, "load_session")
		return nil, content.CommunitySession{}, false
	}
	return repository, session, true
}

func clearCommunityCookies(w http.ResponseWriter, secure bool) {
	expired := time.Unix(1, 0).UTC()
	http.SetCookie(w, &http.Cookie{Name: communitySessionCookie, Value: "", Path: "/", HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode, MaxAge: -1, Expires: expired})
	http.SetCookie(w, &http.Cookie{Name: communityCSRFCookie, Value: "", Path: "/", HttpOnly: false, Secure: secure, SameSite: http.SameSiteStrictMode, MaxAge: -1, Expires: expired})
	http.SetCookie(w, &http.Cookie{Name: communityOAuthCookie, Value: "", Path: "/api/v1/community/auth/google", HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode, MaxAge: -1, Expires: expired})
}

func (h *handler) setCommunitySession(w http.ResponseWriter, r *http.Request, repository content.CommunityRepository, user content.CommunityUser) bool {
	sessionToken, err := community.RandomToken(32)
	if err != nil {
		h.communityInternalError(w, r, "create_session")
		return false
	}
	csrfToken, err := community.RandomToken(32)
	if err != nil {
		h.communityInternalError(w, r, "create_session")
		return false
	}
	expiresAt := time.Now().UTC().Add(communitySessionAge)
	if err := repository.CreateCommunitySession(r.Context(), user.ID, community.HashToken(sessionToken), community.HashToken(csrfToken), expiresAt); err != nil {
		h.communityInternalError(w, r, "create_session")
		return false
	}
	http.SetCookie(w, &http.Cookie{
		Name: communitySessionCookie, Value: sessionToken, Path: "/",
		HttpOnly: true, Secure: h.community.CookieSecure, SameSite: http.SameSiteLaxMode,
		MaxAge: int(communitySessionAge.Seconds()), Expires: expiresAt,
	})
	http.SetCookie(w, &http.Cookie{
		Name: communityCSRFCookie, Value: csrfToken, Path: "/", HttpOnly: false,
		Secure: h.community.CookieSecure, SameSite: http.SameSiteStrictMode,
		MaxAge: int(communitySessionAge.Seconds()), Expires: expiresAt,
	})
	return true
}

func (h *handler) requestCommunityMagicLink(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, ok := h.communityAuthService(w, r)
	if !ok {
		return
	}
	if !h.community.emailLinkReady() {
		writeError(w, r, http.StatusServiceUnavailable, "email_sign_in_unavailable", "Email sign-in is not configured on this server.")
		return
	}
	var input struct {
		Email  string `json:"email"`
		Locale string `json:"locale"`
	}
	if !decodeCommunityJSON(w, r, &input, 4096) {
		return
	}
	email, err := community.NormalizeEmail(input.Email)
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid_email", "Enter a valid email address.")
		return
	}
	locale := input.Locale
	if locale == "" {
		locale = "en"
	}
	if !community.ValidLocale(locale) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Choose one of the supported interface languages.")
		return
	}
	allowed, err := h.communityRateAllowed(r, repository, "email_link_ip", clientAddress(r), 12, 15*time.Minute)
	if err != nil {
		h.communityInternalError(w, r, "rate_limit")
		return
	}
	if !allowed {
		writeNoStoreJSON(w, http.StatusAccepted, map[string]string{"message": magicLinkNeutralMessage})
		return
	}
	allowed, err = h.communityRateAllowed(r, repository, "email_link_email", email, 3, 15*time.Minute)
	if err != nil {
		h.communityInternalError(w, r, "rate_limit")
		return
	}
	if !allowed {
		writeNoStoreJSON(w, http.StatusAccepted, map[string]string{"message": magicLinkNeutralMessage})
		return
	}
	token, err := community.RandomToken(32)
	if err != nil {
		h.communityInternalError(w, r, "request_magic_link")
		return
	}
	if err := repository.CreateCommunityMagicToken(r.Context(), email, locale, community.HashToken(token), time.Now().UTC().Add(communityMagicAge)); err != nil {
		h.communityInternalError(w, r, "request_magic_link")
		return
	}
	link := strings.TrimRight(h.community.publicOrigin(), "/") + "/" + locale + "/community/verify#token=" + token
	if err := h.community.Mailer.SendMagicLink(r.Context(), email, locale, link); err != nil {
		// Do not log the recipient, magic link, token, SMTP response, or request body.
		h.logger.Warn("community sign-in email delivery failed", "request_id", middleware.GetReqID(r.Context()))
	}
	writeNoStoreJSON(w, http.StatusAccepted, map[string]string{"message": magicLinkNeutralMessage})
}

const magicLinkNeutralMessage = "If this address can receive a sign-in link, a message will arrive shortly."

func (h *handler) verifyCommunityMagicLink(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, ok := h.communityAuthService(w, r)
	if !ok {
		return
	}
	var input struct {
		Token string `json:"token"`
	}
	if !decodeCommunityJSON(w, r, &input, 4096) {
		return
	}
	if len(input.Token) < 40 || len(input.Token) > 128 || strings.Trim(input.Token, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-") != "" {
		writeError(w, r, http.StatusBadRequest, "invalid_sign_in_link", "This sign-in link is invalid or expired. Request a new link.")
		return
	}
	user, err := repository.ConsumeCommunityMagicToken(r.Context(), community.HashToken(input.Token))
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusBadRequest, "invalid_sign_in_link", "This sign-in link is invalid, expired, or already used. Request a new link.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "verify_magic_link")
		return
	}
	if !h.setCommunitySession(w, r, repository, user) {
		return
	}
	w.Header().Set("Referrer-Policy", "no-referrer")
	writeNoStoreJSON(w, http.StatusOK, map[string]communityUserResponse{"user": communityUserDTO(user)})
}

func (h *handler) bridgeAmplifyCommunityIdentity(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, ok := h.communityService(w, r)
	if !ok {
		return
	}
	if !h.community.authReady() {
		writeError(w, r, http.StatusServiceUnavailable, "community_auth_unavailable", "Community sign-in is not configured on this server.")
		return
	}
	if !h.community.identityBridgeReady() {
		writeError(w, r, http.StatusServiceUnavailable, "identity_bridge_unavailable", "Verified Community sign-in is not configured on this server.")
		return
	}
	if !strings.EqualFold(strings.TrimSpace(r.Header.Get("Content-Type")), "application/json") &&
		!strings.HasPrefix(strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Type"))), "application/json;") {
		writeError(w, r, http.StatusUnsupportedMediaType, "json_required", "Send the signed identity assertion as JSON.")
		return
	}
	allowed, err := h.communityRateAllowed(r, repository, "amplify_bridge_ip", clientAddress(r), 12, 15*time.Minute)
	if err != nil {
		h.communityInternalError(w, r, "identity_bridge_rate_limit")
		return
	}
	if !allowed {
		writeError(w, r, http.StatusTooManyRequests, "rate_limit_exceeded", "Too many Community sign-in attempts. Try again later.")
		return
	}
	var input struct {
		Assertion string `json:"assertion"`
	}
	if !decodeCommunityJSON(w, r, &input, 12<<10) {
		return
	}
	identity, err := community.VerifyAmplifyIdentityAssertion(
		input.Assertion,
		h.community.IdentityBridgeSecret,
		h.community.AmplifyIdentityIssuer,
		time.Now().UTC(),
	)
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, "invalid_identity_assertion", "The verified Community identity could not be confirmed. Sign in again and retry.")
		return
	}

	var currentSession *content.CommunitySession
	if cookie, cookieErr := r.Cookie(communitySessionCookie); cookieErr == nil && cookie.Value != "" && len(cookie.Value) <= 256 {
		session, sessionErr := repository.GetCommunitySession(r.Context(), community.HashToken(cookie.Value))
		if sessionErr == nil {
			if session.User.Email != identity.Email {
				writeError(w, r, http.StatusConflict, "community_identity_conflict", "This browser is signed in to a different Community account. Sign out of that account before connecting this GITA profile.")
				return
			}
			currentSession = &session
		} else if !errors.Is(sessionErr, content.ErrNotFound) {
			h.communityInternalError(w, r, "identity_bridge_session")
			return
		}
	}

	user, err := repository.ResolveAmplifyCommunityIdentity(
		r.Context(), identity.Issuer, identity.Subject, identity.Email,
		identity.DisplayName, identity.Locale, identity.AssertionID, identity.ExpiresAt,
	)
	if errors.Is(err, content.ErrConflict) {
		writeError(w, r, http.StatusConflict, "community_identity_conflict", "This identity is already linked to a different Community account, or this assertion was already used. Sign out of another Community account and sign in again.")
		return
	}
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusUnauthorized, "community_identity_unavailable", "This verified identity is not available for Community sign-in.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "resolve_amplify_identity")
		return
	}
	if currentSession != nil {
		if currentSession.User.ID != user.ID {
			writeError(w, r, http.StatusConflict, "community_identity_conflict", "This browser is signed in to a different Community account. Sign out of that account before connecting this GITA profile.")
			return
		}
		writeNoStoreJSON(w, http.StatusOK, map[string]communityUserResponse{"user": communityUserDTO(user)})
		return
	}
	if !h.setCommunitySession(w, r, repository, user) {
		return
	}
	w.Header().Set("Referrer-Policy", "no-referrer")
	writeNoStoreJSON(w, http.StatusOK, map[string]communityUserResponse{"user": communityUserDTO(user)})
}

func (h *handler) startCommunityGoogleOAuth(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.communityAuthService(w, r)
	if !ok {
		return
	}
	if !h.community.googleReady() {
		writeError(w, r, http.StatusServiceUnavailable, "google_sign_in_unavailable", "Google sign-in is not configured on this server.")
		return
	}
	locale := r.URL.Query().Get("locale")
	if locale == "" {
		locale = "en"
	}
	if !community.ValidLocale(locale) {
		writeError(w, r, http.StatusBadRequest, "unsupported_language", "Choose one of the supported interface languages.")
		return
	}
	allowed, err := h.communityRateAllowed(r, repository, "google_ip", clientAddress(r), 15, 15*time.Minute)
	if err != nil {
		h.communityInternalError(w, r, "rate_limit")
		return
	}
	if !allowed {
		writeError(w, r, http.StatusTooManyRequests, "rate_limit_exceeded", "Too many sign-in attempts. Try again later.")
		return
	}
	state, err := community.RandomToken(32)
	if err != nil {
		h.communityInternalError(w, r, "start_google_sign_in")
		return
	}
	verifier, err := community.RandomToken(32)
	if err != nil {
		h.communityInternalError(w, r, "start_google_sign_in")
		return
	}
	ciphertext, err := community.EncryptOAuthVerifier(h.community.AuthSecret, verifier)
	if err != nil {
		h.communityInternalError(w, r, "start_google_sign_in")
		return
	}
	if err := repository.CreateCommunityOAuthState(r.Context(), community.HashToken(state), ciphertext, locale, time.Now().UTC().Add(communityOAuthAge)); err != nil {
		h.communityInternalError(w, r, "start_google_sign_in")
		return
	}
	challengeDigest := sha256.Sum256([]byte(verifier))
	query := url.Values{
		"client_id":             {h.community.GoogleClientID},
		"redirect_uri":          {h.community.googleCallbackURL()},
		"response_type":         {"code"},
		"scope":                 {"openid email profile"},
		"state":                 {state},
		"code_challenge":        {base64.RawURLEncoding.EncodeToString(challengeDigest[:])},
		"code_challenge_method": {"S256"},
		"prompt":                {"select_account"},
	}
	stateCookie := &http.Cookie{
		Name: communityOAuthCookie, Value: state, Path: "/api/v1/community/auth/google",
		HttpOnly: true, Secure: h.community.CookieSecure, SameSite: http.SameSiteLaxMode,
		MaxAge: int(communityOAuthAge.Seconds()), Expires: time.Now().UTC().Add(communityOAuthAge),
	}
	http.SetCookie(w, stateCookie)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.Redirect(w, r, "https://accounts.google.com/o/oauth2/v2/auth?"+query.Encode(), http.StatusFound)
}

func (h *handler) completeCommunityGoogleOAuth(w http.ResponseWriter, r *http.Request) {
	clearOAuth := func() {
		http.SetCookie(w, &http.Cookie{Name: communityOAuthCookie, Value: "", Path: "/api/v1/community/auth/google", HttpOnly: true, Secure: h.community.CookieSecure, SameSite: http.SameSiteLaxMode, MaxAge: -1, Expires: time.Unix(1, 0).UTC()})
	}
	locale := "en"
	failure := func() {
		clearOAuth()
		h.redirectCommunity(w, r, locale, "error")
	}
	repository, ok := h.communityRepository()
	if !ok || !h.community.googleReady() {
		failure()
		return
	}
	cookie, err := r.Cookie(communityOAuthCookie)
	state := r.URL.Query().Get("state")
	code := r.URL.Query().Get("code")
	if err != nil || cookie.Value == "" || state == "" || code == "" || len(state) > 256 || len(code) > 2048 ||
		subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(state)) != 1 {
		failure()
		return
	}
	verifierCiphertext, stateLocale, err := repository.ConsumeCommunityOAuthState(r.Context(), community.HashToken(state))
	if err != nil || !community.ValidLocale(stateLocale) {
		failure()
		return
	}
	locale = stateLocale
	verifier, err := community.DecryptOAuthVerifier(h.community.AuthSecret, verifierCiphertext)
	if err != nil {
		failure()
		return
	}
	profile, err := h.community.GoogleProvider.ExchangeAndLoad(
		r.Context(), code, h.community.googleCallbackURL(), verifier,
		h.community.GoogleClientID, h.community.GoogleClientSecret,
	)
	if err != nil || !profile.EmailVerified || profile.Subject == "" {
		failure()
		return
	}
	email, err := community.NormalizeEmail(profile.Email)
	if err != nil {
		failure()
		return
	}
	displayName := strings.TrimSpace(profile.DisplayName)
	if !community.ValidProfileName(displayName) {
		displayName = community.DefaultDisplayName(email)
	}
	if utf8.RuneCountInString(displayName) > 80 {
		displayName = string([]rune(displayName)[:80])
	}
	user, err := repository.SignInCommunityGoogle(r.Context(), profile.Subject, email, displayName, locale)
	if err != nil {
		failure()
		return
	}
	if !h.setCommunitySession(w, r, repository, user) {
		clearOAuth()
		return
	}
	clearOAuth()
	h.redirectCommunity(w, r, locale, "success")
}

func (h *handler) redirectCommunity(w http.ResponseWriter, r *http.Request, locale, result string) {
	origin := h.community.publicOrigin()
	if origin == "" || !community.ValidLocale(locale) {
		writeError(w, r, http.StatusServiceUnavailable, "community_auth_unavailable", "Community sign-in is not configured on this server.")
		return
	}
	target := origin + "/" + locale + "/community?auth=" + url.QueryEscape(result)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.Redirect(w, r, target, http.StatusSeeOther)
}

func (h *handler) getCommunityUser(w http.ResponseWriter, r *http.Request) {
	_, session, ok := h.communitySession(w, r, true)
	if !ok {
		return
	}
	writeNoStoreJSON(w, http.StatusOK, map[string]communityUserResponse{"user": communityUserDTO(session.User)})
}

func (h *handler) logoutCommunityUser(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, session, ok := h.communitySession(w, r, true)
	if !ok {
		clearCommunityCookies(w, h.community.CookieSecure)
		return
	}
	if !h.requireCommunityCSRF(w, r, session) {
		return
	}
	cookie, err := r.Cookie(communitySessionCookie)
	if err == nil {
		if err := repository.RevokeCommunitySession(r.Context(), community.HashToken(cookie.Value)); err != nil {
			h.communityInternalError(w, r, "logout")
			return
		}
	}
	clearCommunityCookies(w, h.community.CookieSecure)
	writeNoStoreJSON(w, http.StatusOK, map[string]string{"status": "signed_out"})
}

func (h *handler) updateCommunityProfile(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, session, ok := h.communitySession(w, r, true)
	if !ok || !h.requireCommunityCSRF(w, r, session) {
		return
	}
	allowed, err := h.communityRateAllowed(r, repository, "profile_user", session.User.ID, 5, time.Hour)
	if err != nil {
		h.communityInternalError(w, r, "rate_limit")
		return
	}
	if !allowed {
		writeError(w, r, http.StatusTooManyRequests, "rate_limit_exceeded", "Too many profile changes. Try again later.")
		return
	}
	var input struct {
		DisplayName string `json:"displayName"`
		Locale      string `json:"locale"`
	}
	if !decodeCommunityJSON(w, r, &input, 4096) {
		return
	}
	if !community.ValidProfileName(input.DisplayName) || !community.ValidLocale(input.Locale) {
		writeError(w, r, http.StatusBadRequest, "invalid_profile", "Enter a display name and choose a supported language.")
		return
	}
	user, err := repository.UpdateCommunityProfile(r.Context(), session.User.ID, strings.TrimSpace(input.DisplayName), input.Locale)
	if err != nil {
		h.communityInternalError(w, r, "update_profile")
		return
	}
	writeNoStoreJSON(w, http.StatusOK, map[string]communityUserResponse{"user": communityUserDTO(user)})
}

func (h *handler) comparePublicTranslations(w http.ResponseWriter, r *http.Request) {
	chapter, ok := pathNumber(w, r, "chapter", 18)
	if !ok {
		return
	}
	verseNumber, ok := pathNumber(w, r, "verse", 100)
	if !ok {
		return
	}
	if !h.requireRepository(w, r) {
		return
	}
	reader, ok := h.repo.(content.MultilingualReader)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "multilingual_content_unavailable", "Public translation comparison is not configured.")
		return
	}
	verse, err := h.repo.GetVerse(r.Context(), chapter, verseNumber, "en")
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "verse_not_published", "This verse is not available for public comparison.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "compare_translations")
		return
	}
	translations, err := reader.ListPublishedTranslations(r.Context(), chapter, verseNumber)
	if err != nil {
		h.communityInternalError(w, r, "compare_translations")
		return
	}
	writeNoStoreJSON(w, http.StatusOK, communityComparison{Verse: verse, Translations: translations})
}

func (h *handler) listOwnCommunitySuggestions(w http.ResponseWriter, r *http.Request) {
	repository, session, ok := h.communitySession(w, r, true)
	if !ok {
		return
	}
	filter, ok := communitySuggestionFilter(w, r)
	if !ok {
		return
	}
	items, err := repository.ListCommunitySuggestions(r.Context(), session.User.ID, filter)
	if err != nil {
		h.communityInternalError(w, r, "list_own_suggestions")
		return
	}
	writeNoStoreJSON(w, http.StatusOK, communityListResponse[content.CommunitySuggestion]{Items: items})
}

func (h *handler) submitCommunitySuggestion(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, session, ok := h.communitySession(w, r, true)
	if !ok || !h.requireCommunityCSRF(w, r, session) {
		return
	}
	allowed, err := h.communityRateAllowed(r, repository, "suggestion_user", session.User.ID, 5, time.Hour)
	if err != nil {
		h.communityInternalError(w, r, "rate_limit")
		return
	}
	if !allowed {
		writeError(w, r, http.StatusTooManyRequests, "rate_limit_exceeded", "You have submitted several suggestions recently. Try again later.")
		return
	}
	var input content.CommunitySuggestionInput
	if !decodeCommunityJSON(w, r, &input, 32<<10) {
		return
	}
	input.BaseContentID = strings.TrimSpace(input.BaseContentID)
	input.Language = strings.TrimSpace(input.Language)
	input.SuggestedText = strings.TrimSpace(strings.ReplaceAll(input.SuggestedText, "\r\n", "\n"))
	input.Rationale = strings.TrimSpace(strings.ReplaceAll(input.Rationale, "\r\n", "\n"))
	if !validCommunitySuggestionTarget(input) || !validContributionText(input.SuggestedText, 5000) ||
		!validContributionText(input.Rationale, 1500) {
		writeError(w, r, http.StatusBadRequest, "invalid_suggestion", "Choose a valid published or provisional verse target and provide a suggestion (up to 5,000 characters) with a short rationale (up to 1,500 characters).")
		return
	}
	item, err := repository.CreateCommunitySuggestion(r.Context(), session.User.ID, input)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "public_translation_not_found", "That published translation is no longer available for community suggestions.")
		return
	}
	if errors.Is(err, content.ErrConflict) {
		writeError(w, r, http.StatusConflict, "suggestion_conflict", "You already have an open suggestion for this translation, or the request could not be accepted.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "submit_suggestion")
		return
	}
	writeNoStoreJSON(w, http.StatusCreated, item)
}

func (h *handler) withdrawCommunitySuggestion(w http.ResponseWriter, r *http.Request) {
	if !h.requireCommunityOrigin(w, r) {
		return
	}
	repository, session, ok := h.communitySession(w, r, true)
	if !ok || !h.requireCommunityCSRF(w, r, session) {
		return
	}
	id := chi.URLParam(r, "suggestionID")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, "suggestion_not_found", "This suggestion is no longer available to withdraw.")
		return
	}
	item, err := repository.WithdrawCommunitySuggestion(r.Context(), session.User.ID, id)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "suggestion_not_found", "This suggestion is no longer available to withdraw.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "withdraw_suggestion")
		return
	}
	writeNoStoreJSON(w, http.StatusOK, item)
}

func (h *handler) listCommunityModerationQueue(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialCommunityRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !identity.HasRole(content.RoleLanguageReviewer) && !identity.HasRole(content.RoleScripturalReviewer) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial reviewer role is required to moderate community suggestions.")
		return
	}
	filter, ok := communitySuggestionFilter(w, r)
	if !ok {
		return
	}
	items, err := repository.ListCommunityModerationQueue(r.Context(), identity, filter)
	if err != nil {
		h.communityInternalError(w, r, "list_moderation_queue")
		return
	}
	writeNoStoreJSON(w, http.StatusOK, communityListResponse[content.CommunitySuggestion]{Items: items})
}

func (h *handler) editorialCommunityRepository(w http.ResponseWriter, r *http.Request) (content.CommunityRepository, bool) {
	if !h.requireRepository(w, r) {
		return nil, false
	}
	repository, ok := h.repo.(content.CommunityRepository)
	if !ok {
		writeError(w, r, http.StatusServiceUnavailable, "community_unavailable", "Community moderation is not configured.")
		return nil, false
	}
	return repository, true
}

func (h *handler) moderateCommunitySuggestion(w http.ResponseWriter, r *http.Request) {
	repository, ok := h.editorialCommunityRepository(w, r)
	if !ok {
		return
	}
	identity, ok := h.editorialIdentity(w, r)
	if !ok {
		return
	}
	if !identity.HasRole(content.RoleLanguageReviewer) && !identity.HasRole(content.RoleScripturalReviewer) {
		writeError(w, r, http.StatusForbidden, "editorial_permission_required", "An editorial reviewer role is required to moderate community suggestions.")
		return
	}
	id := chi.URLParam(r, "suggestionID")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, "suggestion_not_found", "This suggestion is not available for moderation.")
		return
	}
	var input content.CommunitySuggestionModeration
	if !decodeCommunityJSON(w, r, &input, 8192) {
		return
	}
	input.Note = strings.TrimSpace(input.Note)
	if (input.Decision != content.SuggestionInReview && input.Decision != content.SuggestionAccepted && input.Decision != content.SuggestionRejected) ||
		!validContributionText(input.Note, 1000) {
		writeError(w, r, http.StatusBadRequest, "invalid_moderation_decision", "Choose in_review, accepted, or rejected and include a brief review note.")
		return
	}
	item, err := repository.ModerateCommunitySuggestion(r.Context(), identity, id, input)
	if errors.Is(err, content.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "suggestion_not_found", "This suggestion is no longer available for moderation.")
		return
	}
	if errors.Is(err, content.ErrConflict) {
		writeError(w, r, http.StatusConflict, "invalid_suggestion_transition", "This suggestion has already been decided or cannot move to that status.")
		return
	}
	if err != nil {
		h.communityInternalError(w, r, "moderate_suggestion")
		return
	}
	message := "The suggestion is now in editorial review; no content was published."
	if item.Status == content.SuggestionAccepted {
		message = "Accepted for editorial follow-up only. The canonical translation is unchanged and nothing was published."
	} else if item.Status == content.SuggestionRejected {
		message = "The suggestion was declined. The canonical translation is unchanged."
	}
	writeNoStoreJSON(w, http.StatusOK, communityModerationResponse{Suggestion: item, Published: false, Message: message})
}

func communitySuggestionFilter(w http.ResponseWriter, r *http.Request) (content.CommunitySuggestionFilter, bool) {
	query := r.URL.Query()
	filter := content.CommunitySuggestionFilter{Limit: 50}
	if raw := query.Get("status"); raw != "" {
		status := content.TranslationSuggestionStatus(raw)
		valid := status == content.SuggestionPending || status == content.SuggestionInReview ||
			status == content.SuggestionAccepted || status == content.SuggestionRejected || status == content.SuggestionWithdrawn
		if !valid {
			writeError(w, r, http.StatusBadRequest, "invalid_suggestion_status", "Use a supported suggestion status.")
			return filter, false
		}
		filter.Status = status
	}
	if language := query.Get("language"); language != "" {
		if !content.IsLanguage(language) {
			writeError(w, r, http.StatusBadRequest, "unsupported_language", "Use a supported language code.")
			return filter, false
		}
		filter.Language = language
	}
	if raw := query.Get("limit"); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > 100 {
			writeError(w, r, http.StatusBadRequest, "invalid_limit", "Limit must be between 1 and 100.")
			return filter, false
		}
		filter.Limit = limit
	}
	return filter, true
}

func (h *handler) communityRateAllowed(r *http.Request, repository content.CommunityRepository, scope, identifier string, maximum int, window time.Duration) (bool, error) {
	fingerprint, err := community.Fingerprint(h.community.AuthSecret, scope, identifier)
	if err != nil {
		return false, err
	}
	return repository.AllowCommunityAction(r.Context(), scope, fingerprint, maximum, window)
}

func (h *handler) communityInternalError(w http.ResponseWriter, r *http.Request, operation string) {
	h.logger.Error("community request failed", "request_id", middleware.GetReqID(r.Context()), "operation", operation)
	writeError(w, r, http.StatusInternalServerError, "community_request_failed", "The community request could not be completed.")
}

func clientAddress(r *http.Request) string {
	address := strings.TrimSpace(r.RemoteAddr)
	if host, _, err := net.SplitHostPort(address); err == nil {
		address = host
	}
	if address == "" {
		return "unknown"
	}
	if len(address) > 128 {
		return address[:128]
	}
	return address
}

func decodeCommunityJSON(w http.ResponseWriter, r *http.Request, target any, maximum int64) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maximum)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The community request body is not valid JSON.")
		return false
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		writeError(w, r, http.StatusBadRequest, "invalid_request_body", "The community request must contain exactly one JSON value.")
		return false
	}
	return true
}

func validCommunitySuggestionTarget(input content.CommunitySuggestionInput) bool {
	if input.BaseContentID != "" {
		return uuidPattern.MatchString(input.BaseContentID) &&
			input.Chapter == 0 && input.Verse == 0 && input.Language == ""
	}
	return input.Chapter >= 1 && input.Chapter <= 18 &&
		input.Verse >= 1 && input.Verse <= 100 &&
		(input.Language == "en" || input.Language == "hi" || input.Language == "te")
}

func validContributionText(value string, maximum int) bool {
	value = strings.TrimSpace(value)
	if value == "" || !utf8.ValidString(value) || utf8.RuneCountInString(value) > maximum || strings.ContainsRune(value, '\x00') {
		return false
	}
	return true
}

func communityUserDTO(user content.CommunityUser) communityUserResponse {
	return communityUserResponse{ID: user.ID, Email: user.Email, DisplayName: user.DisplayName, PreferredLocale: user.PreferredLocale, CreatedAt: user.CreatedAt}
}
