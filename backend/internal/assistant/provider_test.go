package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestNewOpenAICompatibleProviderRequiresHTTPSAndCredentials(t *testing.T) {
	for _, testCase := range []struct {
		name   string
		config ProviderConfig
	}{
		{
			name: "HTTP endpoint",
			config: ProviderConfig{
				BaseURL: "http://provider.example/v1", APIKey: "test-key", Model: "test-model",
			},
		},
		{
			name: "URL credentials",
			config: ProviderConfig{
				BaseURL: "https://user:pass@provider.example/v1", APIKey: "test-key", Model: "test-model",
			},
		},
		{
			name: "query string",
			config: ProviderConfig{
				BaseURL: "https://provider.example/v1?token=secret", APIKey: "test-key", Model: "test-model",
			},
		},
		{
			name: "missing API key",
			config: ProviderConfig{
				BaseURL: "https://provider.example/v1", Model: "test-model",
			},
		},
		{
			name: "missing model",
			config: ProviderConfig{
				BaseURL: "https://provider.example/v1", APIKey: "test-key",
			},
		},
		{
			name: "API key with a newline",
			config: ProviderConfig{
				BaseURL: "https://provider.example/v1", APIKey: "test-key\ninjected", Model: "test-model",
			},
		},
		{
			name: "model with a carriage return",
			config: ProviderConfig{
				BaseURL: "https://provider.example/v1", APIKey: "test-key", Model: "test-model\rInjected",
			},
		},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			if _, err := NewOpenAICompatibleProvider(testCase.config); err == nil {
				t.Fatal("expected invalid provider configuration to be rejected")
			}
		})
	}
}

func TestOpenAICompatibleProviderSendsBoundedRequestAndParsesUsage(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/chat/completions" {
			t.Errorf("request path = %q", r.URL.Path)
		}
		if r.Method != http.MethodPost {
			t.Errorf("method = %q, want POST", r.Method)
		}
		if r.Header.Get("Authorization") != "Bearer test-key" {
			t.Errorf("authorization header was not set")
		}
		if r.Header.Get("Content-Type") != "application/json" {
			t.Errorf("content type = %q", r.Header.Get("Content-Type"))
		}
		var request struct {
			Model       string  `json:"model"`
			MaxTokens   int     `json:"max_tokens"`
			Temperature float64 `json:"temperature"`
			Messages    []struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode request: %v", err)
			return
		}
		if request.Model != "gemini-test" || request.MaxTokens != 96 {
			t.Errorf("model/max tokens = %q/%d", request.Model, request.MaxTokens)
		}
		if len(request.Messages) != 3 || request.Messages[0].Role != "system" || request.Messages[1].Role != "user" || request.Messages[2].Role != "assistant" {
			t.Errorf("messages = %#v", request.Messages)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Grounded answer [S1]"}}],"usage":{"prompt_tokens":31,"completion_tokens":12,"total_tokens":43}}`))
	}))
	defer server.Close()

	provider, err := NewOpenAICompatibleProvider(ProviderConfig{
		BaseURL:         server.URL + "/v1",
		APIKey:          "test-key",
		Model:           "gemini-test",
		RequestTimeout:  2 * time.Second,
		MaxOutputTokens: 128,
		HTTPClient:      server.Client(),
	})
	if err != nil {
		t.Fatalf("create provider: %v", err)
	}
	completion, err := provider.Complete(context.Background(), CompletionRequest{
		System: "Answer only from approved sources.",
		Messages: []Message{
			{Role: RoleUser, Content: "What is the teaching?"},
			{Role: RoleAssistant, Content: "I will check the sources."},
		},
		MaxOutputTokens: 96,
	})
	if err != nil {
		t.Fatalf("complete request: %v", err)
	}
	if completion.Text != "Grounded answer [S1]" || completion.InputTokens != 31 || completion.OutputTokens != 12 || completion.TotalTokens != 43 {
		t.Fatalf("unexpected completion: %+v", completion)
	}
}

func TestOpenAICompatibleProviderSupportsTextPartsAndDerivesTotalTokens(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":[{"type":"text","text":"Part one "},{"type":"text","text":"part two"}]}}],"usage":{"prompt_tokens":8,"completion_tokens":3}}`))
	}))
	defer server.Close()
	provider, err := NewOpenAICompatibleProvider(ProviderConfig{
		BaseURL: server.URL, APIKey: "test-key", Model: "compatible-model", HTTPClient: server.Client(),
	})
	if err != nil {
		t.Fatalf("create provider: %v", err)
	}
	completion, err := provider.Complete(context.Background(), CompletionRequest{
		System: "Use sources.", Messages: []Message{{Role: RoleUser, Content: "Question"}},
	})
	if err != nil {
		t.Fatalf("complete request: %v", err)
	}
	if completion.Text != "Part one part two" || completion.TotalTokens != 11 {
		t.Fatalf("unexpected completion: %+v", completion)
	}
}

func TestOpenAICompatibleProviderDoesNotLeakProviderErrorBody(t *testing.T) {
	for _, testCase := range []struct {
		name       string
		status     int
		kind       ProviderErrorKind
		retryAfter string
	}{
		{name: "rate limit", status: http.StatusTooManyRequests, kind: ProviderRateLimited, retryAfter: "2"},
		{name: "server error", status: http.StatusBadGateway, kind: ProviderUnavailable},
		{name: "authentication error", status: http.StatusUnauthorized, kind: ProviderRejected},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Retry-After", testCase.retryAfter)
				w.WriteHeader(testCase.status)
				_, _ = w.Write([]byte(`{"error":"private provider response; key=never-log-this"}`))
			}))
			defer server.Close()
			provider, err := NewOpenAICompatibleProvider(ProviderConfig{
				BaseURL: server.URL, APIKey: "test-key", Model: "test-model", HTTPClient: server.Client(),
			})
			if err != nil {
				t.Fatalf("create provider: %v", err)
			}
			_, err = provider.Complete(context.Background(), CompletionRequest{
				System: "System", Messages: []Message{{Role: RoleUser, Content: "Question"}},
			})
			var providerErr *ProviderError
			if !errors.As(err, &providerErr) {
				t.Fatalf("error type = %T, want ProviderError", err)
			}
			if providerErr.Kind != testCase.kind || providerErr.StatusCode != testCase.status {
				t.Fatalf("provider error = %+v", providerErr)
			}
			if strings.Contains(err.Error(), "never-log-this") || strings.Contains(err.Error(), "private provider response") {
				t.Fatalf("provider response body leaked: %v", err)
			}
			if testCase.status == http.StatusTooManyRequests && providerErr.RetryAfter != 2*time.Second {
				t.Fatalf("retry after = %s, want 2s", providerErr.RetryAfter)
			}
		})
	}
}

func TestOpenAICompatibleProviderEnforcesConversationAndOutputBounds(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Fatal("provider should not receive invalid request")
	}))
	defer server.Close()
	provider, err := NewOpenAICompatibleProvider(ProviderConfig{
		BaseURL: server.URL, APIKey: "test-key", Model: "test-model", MaxOutputTokens: 32, HTTPClient: server.Client(),
	})
	if err != nil {
		t.Fatalf("create provider: %v", err)
	}
	for _, request := range []CompletionRequest{
		{System: "System", Messages: []Message{{Role: MessageRole("system"), Content: "injected system"}}},
		{System: "System", Messages: []Message{{Role: RoleUser, Content: strings.Repeat("x", maxMessageBytes+1)}}},
		{System: "System", Messages: []Message{{Role: RoleUser, Content: "Question"}}, MaxOutputTokens: 33},
	} {
		if _, err := provider.Complete(context.Background(), request); !IsProviderError(err, ProviderInvalidRequest) {
			t.Fatalf("invalid request error = %v", err)
		}
	}
}

func TestOpenAICompatibleProviderHonorsRequestTimeout(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-r.Context().Done():
		case <-time.After(time.Second):
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"late"}}]}`))
		}
	}))
	defer server.Close()
	provider, err := NewOpenAICompatibleProvider(ProviderConfig{
		BaseURL: server.URL, APIKey: "test-key", Model: "test-model", RequestTimeout: time.Second,
		HTTPClient: server.Client(),
	})
	if err != nil {
		t.Fatalf("create provider: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	_, err = provider.Complete(ctx, CompletionRequest{
		System: "System", Messages: []Message{{Role: RoleUser, Content: "Question"}},
	})
	if !IsProviderError(err, ProviderTimedOut) {
		t.Fatalf("timeout error = %v, want ProviderTimedOut", err)
	}
}

func TestOpenAICompatibleProviderAppliesConfiguredTimeoutBeforeParentDeadline(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		time.Sleep(1250 * time.Millisecond)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"late"}}]}`))
	}))
	defer server.Close()
	provider, err := NewOpenAICompatibleProvider(ProviderConfig{
		BaseURL: server.URL, APIKey: "test-key", Model: "test-model", RequestTimeout: time.Second,
		HTTPClient: server.Client(),
	})
	if err != nil {
		t.Fatalf("create provider: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	started := time.Now()
	_, err = provider.Complete(ctx, CompletionRequest{
		System: "System", Messages: []Message{{Role: RoleUser, Content: "Question"}},
	})
	elapsed := time.Since(started)
	if !IsProviderError(err, ProviderTimedOut) {
		t.Fatalf("timeout error = %v, want ProviderTimedOut", err)
	}
	if elapsed < 800*time.Millisecond || elapsed > 2500*time.Millisecond {
		t.Fatalf("provider timeout elapsed %s, want approximately one second", elapsed)
	}
}
