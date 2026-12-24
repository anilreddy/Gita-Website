package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Address               string
	DatabaseURL           string
	AdminAPIToken         string
	AllowedOrigins        []string
	PublicSiteURL         string
	CommunityAuthSecret   string
	CommunityCookieSecure bool
	CommunityBridgeSecret string
	AmplifyIdentityIssuer string
	GoogleClientID        string
	GoogleClientSecret    string
	GoogleRedirectURL     string
	SMTPHost              string
	SMTPPort              int
	SMTPUsername          string
	SMTPPassword          string
	SMTPFrom              string
	AssistantProvider     string
	AssistantAPIKey       string
	AssistantBaseURL      string
	AssistantModel        string
	AssistantTimeout      time.Duration
	AssistantMaxTokens    int
	AssistantRateLimitKey string
	ShutdownTimeout       time.Duration
}

func Load() Config {
	address := strings.TrimSpace(os.Getenv("HTTP_ADDR"))
	if address == "" {
		address = ":8080"
	}
	var origins []string
	for _, origin := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		if trimmed := strings.TrimSpace(origin); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	cookieSecure := true
	if raw := strings.TrimSpace(os.Getenv("COMMUNITY_COOKIE_SECURE")); raw != "" {
		if parsed, err := strconv.ParseBool(raw); err == nil {
			cookieSecure = parsed
		}
	}
	smtpPort := 587
	if raw := strings.TrimSpace(os.Getenv("SMTP_PORT")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 65535 {
			smtpPort = parsed
		}
	}
	assistantProvider, assistantAPIKey, assistantBaseURL, assistantModel := assistantEnvironment()
	assistantTimeout := 6 * time.Second
	if raw := strings.TrimSpace(os.Getenv("AI_REQUEST_TIMEOUT")); raw != "" {
		parsed, err := time.ParseDuration(raw)
		if err != nil {
			assistantTimeout = -1
		} else {
			assistantTimeout = parsed
		}
	}
	assistantMaxTokens := 700
	if raw := strings.TrimSpace(os.Getenv("AI_MAX_OUTPUT_TOKENS")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil {
			assistantMaxTokens = -1
		} else {
			assistantMaxTokens = parsed
		}
	}
	return Config{
		Address:               address,
		DatabaseURL:           strings.TrimSpace(os.Getenv("DATABASE_URL")),
		AdminAPIToken:         strings.TrimSpace(os.Getenv("ADMIN_API_TOKEN")),
		AllowedOrigins:        origins,
		PublicSiteURL:         strings.TrimSpace(os.Getenv("PUBLIC_SITE_URL")),
		CommunityAuthSecret:   os.Getenv("COMMUNITY_AUTH_SECRET"),
		CommunityCookieSecure: cookieSecure,
		CommunityBridgeSecret: os.Getenv("COMMUNITY_IDENTITY_BRIDGE_SECRET"),
		AmplifyIdentityIssuer: strings.TrimSpace(os.Getenv("COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER")),
		GoogleClientID:        strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		GoogleClientSecret:    os.Getenv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:     strings.TrimSpace(os.Getenv("GOOGLE_REDIRECT_URL")),
		SMTPHost:              strings.TrimSpace(os.Getenv("SMTP_HOST")),
		SMTPPort:              smtpPort,
		SMTPUsername:          os.Getenv("SMTP_USERNAME"),
		SMTPPassword:          os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:              strings.TrimSpace(os.Getenv("SMTP_FROM")),
		AssistantProvider:     assistantProvider,
		AssistantAPIKey:       assistantAPIKey,
		AssistantBaseURL:      assistantBaseURL,
		AssistantModel:        assistantModel,
		AssistantTimeout:      assistantTimeout,
		AssistantMaxTokens:    assistantMaxTokens,
		AssistantRateLimitKey: strings.TrimSpace(os.Getenv("AI_RATE_LIMIT_SECRET")),
		ShutdownTimeout:       10 * time.Second,
	}
}

func assistantEnvironment() (provider, apiKey, baseURL, model string) {
	provider = strings.ToLower(strings.TrimSpace(os.Getenv("AI_PROVIDER")))
	if provider == "disabled" {
		provider = ""
	}
	if provider == "" {
		return "", "", "", ""
	}
	apiKey = strings.TrimSpace(os.Getenv("AI_API_KEY"))
	baseURL = strings.TrimSpace(os.Getenv("AI_BASE_URL"))
	model = strings.TrimSpace(os.Getenv("AI_MODEL"))
	switch provider {
	case "gemini":
		if apiKey == "" {
			apiKey = strings.TrimSpace(os.Getenv("GEMINI_API_KEY"))
		}
		if apiKey == "" {
			apiKey = strings.TrimSpace(os.Getenv("OPENAI_API_KEY"))
		}
		if baseURL == "" {
			baseURL = "https://generativelanguage.googleapis.com/v1beta/openai"
		}
		if model == "" {
			model = strings.TrimSpace(os.Getenv("GEMINI_MODEL"))
		}
	case "nvidia":
		if apiKey == "" {
			apiKey = strings.TrimSpace(os.Getenv("NVIDIA_API_KEY"))
		}
		if apiKey == "" {
			apiKey = strings.TrimSpace(os.Getenv("NVIDIA_NIM_API_KEY"))
		}
		if baseURL == "" {
			baseURL = "https://integrate.api.nvidia.com/v1"
		}
		if model == "" {
			model = strings.TrimSpace(os.Getenv("NVIDIA_MODEL"))
		}
	}
	return provider, apiKey, baseURL, model
}
