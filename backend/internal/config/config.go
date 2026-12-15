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
	GoogleClientID        string
	GoogleClientSecret    string
	GoogleRedirectURL     string
	SMTPHost              string
	SMTPPort              int
	SMTPUsername          string
	SMTPPassword          string
	SMTPFrom              string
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
	return Config{
		Address:               address,
		DatabaseURL:           strings.TrimSpace(os.Getenv("DATABASE_URL")),
		AdminAPIToken:         strings.TrimSpace(os.Getenv("ADMIN_API_TOKEN")),
		AllowedOrigins:        origins,
		PublicSiteURL:         strings.TrimSpace(os.Getenv("PUBLIC_SITE_URL")),
		CommunityAuthSecret:   os.Getenv("COMMUNITY_AUTH_SECRET"),
		CommunityCookieSecure: cookieSecure,
		GoogleClientID:        strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		GoogleClientSecret:    os.Getenv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:     strings.TrimSpace(os.Getenv("GOOGLE_REDIRECT_URL")),
		SMTPHost:              strings.TrimSpace(os.Getenv("SMTP_HOST")),
		SMTPPort:              smtpPort,
		SMTPUsername:          os.Getenv("SMTP_USERNAME"),
		SMTPPassword:          os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:              strings.TrimSpace(os.Getenv("SMTP_FROM")),
		ShutdownTimeout:       10 * time.Second,
	}
}
