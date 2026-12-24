package config

import (
	"strings"
	"testing"
)

func setCommunityIdentityBridgeEnv(t *testing.T) {
	t.Helper()
	t.Setenv("COMMUNITY_IDENTITY_BRIDGE_SECRET", "")
	t.Setenv("COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER", "")
}

func setAssistantEnv(t *testing.T) {
	t.Helper()
	for _, name := range []string{
		"AI_PROVIDER", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL", "AI_REQUEST_TIMEOUT",
		"AI_MAX_OUTPUT_TOKENS", "AI_RATE_LIMIT_SECRET", "GEMINI_API_KEY", "GEMINI_MODEL",
		"NVIDIA_API_KEY", "NVIDIA_NIM_API_KEY", "NVIDIA_MODEL", "OPENAI_API_KEY",
	} {
		t.Setenv(name, "")
	}
}

func TestLoadReadsAmplifyCommunityBridgeConfiguration(t *testing.T) {
	setCommunityIdentityBridgeEnv(t)
	t.Setenv("COMMUNITY_IDENTITY_BRIDGE_SECRET", strings.Repeat("b", 48))
	t.Setenv("COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER", "https://auth.example.test")
	config := Load()
	if config.CommunityBridgeSecret != strings.Repeat("b", 48) ||
		config.AmplifyIdentityIssuer != "https://auth.example.test" {
		t.Fatalf("unexpected Amplify identity bridge configuration: %+v", config)
	}
}

func TestLoadKeepsAssistantDisabledByDefault(t *testing.T) {
	setAssistantEnv(t)
	setCommunityIdentityBridgeEnv(t)
	config := Load()
	if config.AssistantProvider != "" || config.AssistantAPIKey != "" || config.AssistantModel != "" {
		t.Fatalf("assistant unexpectedly enabled: %+v", config)
	}
}

func TestLoadConfiguresGeminiServerSideAliases(t *testing.T) {
	setAssistantEnv(t)
	t.Setenv("AI_PROVIDER", "GeMiNi")
	t.Setenv("GEMINI_API_KEY", "gemini-server-secret")
	t.Setenv("GEMINI_MODEL", "gemini-test-model")
	config := Load()
	if config.AssistantProvider != "gemini" || config.AssistantAPIKey != "gemini-server-secret" ||
		config.AssistantModel != "gemini-test-model" ||
		config.AssistantBaseURL != "https://generativelanguage.googleapis.com/v1beta/openai" {
		t.Fatalf("unexpected Gemini configuration: %+v", config)
	}
	if config.AssistantTimeout <= 0 || config.AssistantMaxTokens != 700 {
		t.Fatalf("unexpected default limits: %+v", config)
	}
}

func TestLoadConfiguresNVIDIAAndExplicitOpenAICompatibleEndpoints(t *testing.T) {
	setAssistantEnv(t)
	t.Setenv("AI_PROVIDER", "nvidia")
	t.Setenv("NVIDIA_NIM_API_KEY", "nvidia-server-secret")
	t.Setenv("NVIDIA_MODEL", "nvidia/test-model")
	config := Load()
	if config.AssistantProvider != "nvidia" || config.AssistantAPIKey != "nvidia-server-secret" ||
		config.AssistantModel != "nvidia/test-model" || config.AssistantBaseURL != "https://integrate.api.nvidia.com/v1" {
		t.Fatalf("unexpected NVIDIA configuration: %+v", config)
	}

	setAssistantEnv(t)
	t.Setenv("AI_PROVIDER", "openai-compatible")
	t.Setenv("AI_API_KEY", "compatible-server-secret")
	t.Setenv("AI_BASE_URL", "https://provider.example/v1")
	t.Setenv("AI_MODEL", "compatible-model")
	t.Setenv("AI_REQUEST_TIMEOUT", "5s")
	t.Setenv("AI_MAX_OUTPUT_TOKENS", "256")
	t.Setenv("AI_RATE_LIMIT_SECRET", "rate-limit-secret-with-at-least-32-characters")
	config = Load()
	if config.AssistantProvider != "openai-compatible" || config.AssistantAPIKey != "compatible-server-secret" ||
		config.AssistantBaseURL != "https://provider.example/v1" || config.AssistantModel != "compatible-model" ||
		config.AssistantTimeout.String() != "5s" || config.AssistantMaxTokens != 256 ||
		config.AssistantRateLimitKey == "" {
		t.Fatalf("unexpected compatible endpoint configuration: %+v", config)
	}
}

func TestLoadMarksInvalidNumericAssistantSettingsForStartupValidation(t *testing.T) {
	setAssistantEnv(t)
	t.Setenv("AI_PROVIDER", "gemini")
	t.Setenv("AI_REQUEST_TIMEOUT", "later")
	t.Setenv("AI_MAX_OUTPUT_TOKENS", "a lot")
	config := Load()
	if config.AssistantTimeout >= 0 || config.AssistantMaxTokens >= 0 {
		t.Fatalf("invalid settings were not preserved for validation: timeout=%s tokens=%d", config.AssistantTimeout, config.AssistantMaxTokens)
	}
}
