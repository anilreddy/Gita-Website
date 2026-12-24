package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	gitaassistant "github.com/anilreddy/Gita-Website/backend/internal/assistant"
	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/config"
	"github.com/anilreddy/Gita-Website/backend/internal/httpapi"
	"github.com/anilreddy/Gita-Website/backend/internal/store"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	if err := run(logger); err != nil {
		logger.Error("api stopped", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg := config.Load()
	var repository *store.Postgres
	var pool *pgxpool.Pool
	if cfg.DatabaseURL != "" {
		poolConfig, err := pgxpool.ParseConfig(cfg.DatabaseURL)
		if err != nil {
			return err
		}
		poolConfig.MaxConns = 12
		poolConfig.MinConns = 1
		poolConfig.MaxConnLifetime = time.Hour
		poolConfig.MaxConnIdleTime = 5 * time.Minute
		poolConfig.HealthCheckPeriod = 30 * time.Second
		pool, err = pgxpool.NewWithConfig(context.Background(), poolConfig)
		if err != nil {
			return err
		}
		defer pool.Close()
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		err = pool.Ping(ctx)
		cancel()
		if err != nil {
			return err
		}
		repository = store.NewPostgres(pool)
	} else {
		logger.Warn("DATABASE_URL is empty; only the liveness endpoint will be ready")
	}

	var emailMailer community.Mailer
	if cfg.SMTPHost != "" || cfg.SMTPUsername != "" || cfg.SMTPPassword != "" || cfg.SMTPFrom != "" {
		mailer, err := community.NewSMTPMailer(community.SMTPConfig{
			Host: cfg.SMTPHost, Port: cfg.SMTPPort, Username: cfg.SMTPUsername,
			Password: cfg.SMTPPassword, From: cfg.SMTPFrom,
		})
		if err != nil {
			logger.Warn("community email provider is disabled; complete the server-side SMTP configuration")
		} else {
			emailMailer = mailer
		}
	}
	communityOptions := httpapi.CommunityOptions{
		PublicSiteURL: cfg.PublicSiteURL, AuthSecret: cfg.CommunityAuthSecret,
		CookieSecure:          cfg.CommunityCookieSecure,
		IdentityBridgeSecret:  cfg.CommunityBridgeSecret,
		AmplifyIdentityIssuer: cfg.AmplifyIdentityIssuer,
		GoogleClientID:        cfg.GoogleClientID,
		GoogleClientSecret:    cfg.GoogleClientSecret, GoogleRedirectURL: cfg.GoogleRedirectURL,
		Mailer: emailMailer,
	}
	var assistantOptions httpapi.AssistantOptions
	if cfg.AssistantProvider != "" {
		switch cfg.AssistantProvider {
		case "gemini", "nvidia", "openai-compatible":
		default:
			return errors.New("AI_PROVIDER must be disabled, gemini, nvidia, or openai-compatible")
		}
		if len(cfg.AssistantRateLimitKey) < 32 {
			return errors.New("AI_RATE_LIMIT_SECRET must contain at least 32 characters when the assistant is enabled")
		}
		provider, err := gitaassistant.NewOpenAICompatibleProvider(gitaassistant.ProviderConfig{
			BaseURL: cfg.AssistantBaseURL, APIKey: cfg.AssistantAPIKey, Model: cfg.AssistantModel,
			RequestTimeout: cfg.AssistantTimeout, MaxOutputTokens: cfg.AssistantMaxTokens,
		})
		if err != nil {
			return errors.New("AI provider configuration is invalid")
		}
		assistantOptions = httpapi.AssistantOptions{
			Provider: provider, RateLimitKey: cfg.AssistantRateLimitKey,
			ProviderName: cfg.AssistantProvider, Model: cfg.AssistantModel,
		}
		logger.Info("AI learning assistant enabled", "provider", cfg.AssistantProvider, "model", cfg.AssistantModel)
	}
	workerContext, cancelWorkers := context.WithCancel(context.Background())
	defer cancelWorkers()
	if repository != nil && emailMailer != nil {
		if publicOrigin := community.PublicOrigin(cfg.PublicSiteURL); publicOrigin != "" {
			go community.RunNotificationWorker(workerContext, repository, emailMailer, publicOrigin, logger)
		} else {
			logger.Warn("community notification worker is disabled; configure PUBLIC_SITE_URL as a valid site origin")
		}
	}

	server := &http.Server{
		Addr:              cfg.Address,
		Handler:           httpapi.NewRouterWithAssistant(repository, logger, cfg.AllowedOrigins, cfg.AdminAPIToken, communityOptions, assistantOptions),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	serverErrors := make(chan error, 1)
	go func() {
		logger.Info("api listening", "address", cfg.Address)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErrors <- err
		}
		close(serverErrors)
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	select {
	case err := <-serverErrors:
		return err
	case sig := <-stop:
		logger.Info("shutdown signal received", "signal", sig.String())
	}

	ctx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		return err
	}
	logger.Info("api shutdown complete")
	return nil
}
