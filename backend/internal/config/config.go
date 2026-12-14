package config

import (
	"os"
	"strings"
	"time"
)

type Config struct {
	Address         string
	DatabaseURL     string
	AdminAPIToken   string
	AllowedOrigins  []string
	ShutdownTimeout time.Duration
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
	return Config{
		Address:         address,
		DatabaseURL:     strings.TrimSpace(os.Getenv("DATABASE_URL")),
		AdminAPIToken:   strings.TrimSpace(os.Getenv("ADMIN_API_TOKEN")),
		AllowedOrigins:  origins,
		ShutdownTimeout: 10 * time.Second,
	}
}
