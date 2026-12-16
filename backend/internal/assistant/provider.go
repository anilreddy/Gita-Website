package assistant

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	defaultRequestTimeout = 6 * time.Second
	maximumRequestTimeout = 8 * time.Second
	defaultMaxOutput      = 700
	maxProviderResponse   = 1 << 20
	maxCompletionText     = 16 << 10
	maxSystemPromptBytes  = 16 << 10
	maxMessageBytes       = 8 << 10
	maxConversationBytes  = 48 << 10
	maxMessages           = 16
)

type MessageRole string

const (
	RoleUser      MessageRole = "user"
	RoleAssistant MessageRole = "assistant"
)

// Message is one bounded conversational turn. System instructions are supplied
// separately so caller-provided history cannot override them.
type Message struct {
	Role    MessageRole `json:"role"`
	Content string      `json:"content"`
}

type CompletionRequest struct {
	System          string
	Messages        []Message
	MaxOutputTokens int
}

type Completion struct {
	Text         string
	InputTokens  int
	OutputTokens int
	TotalTokens  int
}

type Provider interface {
	Complete(context.Context, CompletionRequest) (Completion, error)
}

type ProviderErrorKind string

const (
	ProviderRateLimited     ProviderErrorKind = "rate_limited"
	ProviderUnavailable     ProviderErrorKind = "unavailable"
	ProviderTimedOut        ProviderErrorKind = "timeout"
	ProviderRejected        ProviderErrorKind = "rejected"
	ProviderInvalidResponse ProviderErrorKind = "invalid_response"
	ProviderInvalidRequest  ProviderErrorKind = "invalid_request"
)

// ProviderError intentionally excludes the provider response body: provider
// errors can contain request data and must not reach logs or reader responses.
type ProviderError struct {
	Kind       ProviderErrorKind
	StatusCode int
	RetryAfter time.Duration
	cause      error
}

func (err *ProviderError) Error() string {
	if err == nil {
		return "AI provider request failed"
	}
	return "AI provider request failed: " + string(err.Kind)
}

func (err *ProviderError) Unwrap() error { return err.cause }

func IsProviderError(err error, kind ProviderErrorKind) bool {
	var providerErr *ProviderError
	return errors.As(err, &providerErr) && providerErr.Kind == kind
}

type ProviderConfig struct {
	BaseURL         string
	APIKey          string
	Model           string
	RequestTimeout  time.Duration
	MaxOutputTokens int
	HTTPClient      *http.Client
}

type openAICompatibleProvider struct {
	endpoint        string
	apiKey          string
	model           string
	requestTimeout  time.Duration
	maxOutputTokens int
	client          *http.Client
}

// NewOpenAICompatibleProvider supports Gemini, NVIDIA NIM, OpenAI, and other
// compatible chat-completions endpoints using server-side configuration.
func NewOpenAICompatibleProvider(config ProviderConfig) (Provider, error) {
	endpoint, err := chatCompletionsURL(config.BaseURL)
	if err != nil {
		return nil, err
	}
	apiKey := strings.TrimSpace(config.APIKey)
	if apiKey == "" || len(apiKey) > 4096 || strings.ContainsAny(apiKey, "\r\n") {
		return nil, errors.New("AI provider API key is missing or invalid")
	}
	model := strings.TrimSpace(config.Model)
	if model == "" || len(model) > 256 || strings.ContainsAny(model, "\r\n") {
		return nil, errors.New("AI provider model is missing or invalid")
	}
	requestTimeout := config.RequestTimeout
	if requestTimeout == 0 {
		requestTimeout = defaultRequestTimeout
	}
	if requestTimeout < time.Second || requestTimeout > maximumRequestTimeout {
		return nil, errors.New("AI provider timeout must be between 1 and 8 seconds")
	}
	maxOutputTokens := config.MaxOutputTokens
	if maxOutputTokens == 0 {
		maxOutputTokens = defaultMaxOutput
	}
	if maxOutputTokens < 1 || maxOutputTokens > 4096 {
		return nil, errors.New("AI provider output token limit must be between 1 and 4096")
	}
	client := config.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: requestTimeout}
	}
	return &openAICompatibleProvider{
		endpoint:        endpoint,
		apiKey:          apiKey,
		model:           model,
		requestTimeout:  requestTimeout,
		maxOutputTokens: maxOutputTokens,
		client:          client,
	}, nil
}

func chatCompletionsURL(raw string) (string, error) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed == nil || parsed.Host == "" {
		return "", errors.New("AI provider base URL is invalid")
	}
	if parsed.Scheme != "https" {
		return "", errors.New("AI provider base URL must use HTTPS")
	}
	if parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", errors.New("AI provider base URL must not contain credentials, a query, or a fragment")
	}
	if strings.Contains(parsed.Path, "..") {
		return "", errors.New("AI provider base URL path is invalid")
	}
	parsed.Path = strings.TrimRight(parsed.Path, "/") + "/chat/completions"
	parsed.RawPath = ""
	return parsed.String(), nil
}

func (provider *openAICompatibleProvider) Complete(ctx context.Context, request CompletionRequest) (Completion, error) {
	if err := validateCompletionRequest(request); err != nil {
		return Completion{}, &ProviderError{Kind: ProviderInvalidRequest, cause: err}
	}
	outputLimit := request.MaxOutputTokens
	if outputLimit == 0 {
		outputLimit = provider.maxOutputTokens
	}
	if outputLimit < 1 || outputLimit > provider.maxOutputTokens {
		return Completion{}, &ProviderError{Kind: ProviderInvalidRequest, cause: errors.New("output token limit is outside the configured bound")}
	}

	messages := make([]providerMessage, 0, len(request.Messages)+1)
	messages = append(messages, providerMessage{Role: "system", Content: request.System})
	for _, message := range request.Messages {
		messages = append(messages, providerMessage{Role: string(message.Role), Content: message.Content})
	}
	payload, err := json.Marshal(providerRequest{
		Model:       provider.model,
		Messages:    messages,
		MaxTokens:   outputLimit,
		Temperature: 0.2,
	})
	if err != nil {
		return Completion{}, &ProviderError{Kind: ProviderInvalidRequest, cause: err}
	}

	callContext := ctx
	cancel := func() {}
	deadline, hasDeadline := ctx.Deadline()
	if !hasDeadline || time.Until(deadline) > provider.requestTimeout {
		callContext, cancel = context.WithTimeout(ctx, provider.requestTimeout)
	}
	defer cancel()
	requestHTTP, err := http.NewRequestWithContext(callContext, http.MethodPost, provider.endpoint, bytes.NewReader(payload))
	if err != nil {
		return Completion{}, &ProviderError{Kind: ProviderInvalidRequest, cause: err}
	}
	requestHTTP.Header.Set("Authorization", "Bearer "+provider.apiKey)
	requestHTTP.Header.Set("Content-Type", "application/json")
	requestHTTP.Header.Set("Accept", "application/json")

	response, err := provider.client.Do(requestHTTP)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(callContext.Err(), context.DeadlineExceeded) {
			return Completion{}, &ProviderError{Kind: ProviderTimedOut, cause: context.DeadlineExceeded}
		}
		if errors.Is(err, context.Canceled) || errors.Is(callContext.Err(), context.Canceled) {
			return Completion{}, &ProviderError{Kind: ProviderUnavailable, cause: context.Canceled}
		}
		return Completion{}, &ProviderError{Kind: ProviderUnavailable, cause: err}
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, maxProviderResponse+1))
	if err != nil {
		return Completion{}, &ProviderError{Kind: ProviderUnavailable, StatusCode: response.StatusCode, cause: err}
	}
	if len(body) > maxProviderResponse {
		return Completion{}, &ProviderError{Kind: ProviderInvalidResponse, StatusCode: response.StatusCode}
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return Completion{}, providerResponseError(response)
	}

	var decoded providerResponse
	if err := json.Unmarshal(body, &decoded); err != nil || len(decoded.Choices) == 0 {
		return Completion{}, &ProviderError{Kind: ProviderInvalidResponse, StatusCode: response.StatusCode}
	}
	text, err := decodeTextContent(decoded.Choices[0].Message.Content)
	if err != nil || strings.TrimSpace(text) == "" || len(text) > maxCompletionText {
		return Completion{}, &ProviderError{Kind: ProviderInvalidResponse, StatusCode: response.StatusCode}
	}
	usage := decoded.Usage
	if usage.TotalTokens == 0 {
		usage.TotalTokens = usage.PromptTokens + usage.CompletionTokens
	}
	return Completion{
		Text:         strings.TrimSpace(text),
		InputTokens:  usage.PromptTokens,
		OutputTokens: usage.CompletionTokens,
		TotalTokens:  usage.TotalTokens,
	}, nil
}

func validateCompletionRequest(request CompletionRequest) error {
	if strings.TrimSpace(request.System) == "" || len(request.System) > maxSystemPromptBytes {
		return errors.New("system prompt is empty or exceeds the size limit")
	}
	if len(request.Messages) == 0 || len(request.Messages) > maxMessages {
		return errors.New("message count is outside the supported range")
	}
	total := len(request.System)
	for _, message := range request.Messages {
		if message.Role != RoleUser && message.Role != RoleAssistant {
			return errors.New("conversation contains an unsupported role")
		}
		if strings.TrimSpace(message.Content) == "" || len(message.Content) > maxMessageBytes {
			return errors.New("conversation message is empty or exceeds the size limit")
		}
		total += len(message.Content)
	}
	if total > maxConversationBytes {
		return errors.New("conversation exceeds the total size limit")
	}
	return nil
}

func providerResponseError(response *http.Response) *ProviderError {
	providerErr := &ProviderError{StatusCode: response.StatusCode}
	switch {
	case response.StatusCode == http.StatusTooManyRequests:
		providerErr.Kind = ProviderRateLimited
		providerErr.RetryAfter = retryAfter(response.Header.Get("Retry-After"))
	case response.StatusCode == http.StatusUnauthorized || response.StatusCode == http.StatusForbidden || response.StatusCode == http.StatusBadRequest:
		providerErr.Kind = ProviderRejected
	case response.StatusCode >= http.StatusInternalServerError:
		providerErr.Kind = ProviderUnavailable
	default:
		providerErr.Kind = ProviderRejected
	}
	return providerErr
}

func retryAfter(value string) time.Duration {
	if seconds, err := strconv.Atoi(strings.TrimSpace(value)); err == nil && seconds > 0 {
		return time.Duration(seconds) * time.Second
	}
	if retryAt, err := http.ParseTime(value); err == nil {
		delay := time.Until(retryAt)
		if delay > 0 {
			return delay
		}
	}
	return 0
}

func decodeTextContent(raw json.RawMessage) (string, error) {
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return "", errors.New("provider response has no message content")
	}
	var text string
	if err := json.Unmarshal(raw, &text); err == nil {
		return text, nil
	}
	var parts []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	if err := json.Unmarshal(raw, &parts); err != nil {
		return "", err
	}
	var builder strings.Builder
	for _, part := range parts {
		if part.Type == "text" {
			builder.WriteString(part.Text)
		}
	}
	return builder.String(), nil
}

type providerMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type providerRequest struct {
	Model       string            `json:"model"`
	Messages    []providerMessage `json:"messages"`
	MaxTokens   int               `json:"max_tokens"`
	Temperature float64           `json:"temperature"`
}

type providerResponse struct {
	Choices []struct {
		Message struct {
			Content json.RawMessage `json:"content"`
		} `json:"message"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
}

func (provider ProviderConfig) String() string {
	// Avoid accidental credential leakage from fmt/logging of a configuration.
	return fmt.Sprintf("AI provider config (model=%q, timeout=%s)", provider.Model, provider.RequestTimeout)
}
