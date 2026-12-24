package httpapi

import (
	"net/url"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/community"
)

type CommunityOptions struct {
	PublicSiteURL         string
	AuthSecret            string
	CookieSecure          bool
	IdentityBridgeSecret  string
	AmplifyIdentityIssuer string
	GoogleClientID        string
	GoogleClientSecret    string
	GoogleRedirectURL     string
	GoogleProvider        community.GoogleIdentityProvider
	Mailer                community.Mailer
}

func (options CommunityOptions) publicOrigin() string {
	return community.PublicOrigin(options.PublicSiteURL)
}

func (options CommunityOptions) googleCallbackURL() string {
	origin := options.publicOrigin()
	if origin == "" {
		return ""
	}
	expected := origin + "/api/v1/community/auth/google/callback"
	if strings.TrimSpace(options.GoogleRedirectURL) == "" {
		return expected
	}
	parsed, err := url.Parse(options.GoogleRedirectURL)
	if err != nil || parsed.String() != expected || parsed.RawQuery != "" || parsed.Fragment != "" {
		return ""
	}
	return expected
}

func (options CommunityOptions) authReady() bool {
	return options.publicOrigin() != "" && len(options.AuthSecret) >= 32
}

func (options CommunityOptions) googleReady() bool {
	return options.authReady() && strings.TrimSpace(options.GoogleClientID) != "" &&
		strings.TrimSpace(options.GoogleClientSecret) != "" && options.googleCallbackURL() != ""
}

func (options CommunityOptions) emailLinkReady() bool {
	return options.authReady() && options.Mailer != nil
}

func (options CommunityOptions) identityBridgeReady() bool {
	return len([]byte(options.IdentityBridgeSecret)) >= 32 &&
		community.ValidAmplifyIdentityIssuer(options.AmplifyIdentityIssuer)
}

func normalizeOrigin(value string) string {
	parsed, err := url.Parse(value)
	if err != nil || parsed.Host == "" || parsed.User != nil || parsed.Path != "" || parsed.RawQuery != "" || parsed.Fragment != "" {
		return ""
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return ""
	}
	return parsed.Scheme + "://" + strings.ToLower(parsed.Host)
}
