package content

import (
	"context"
	"time"
)

type CommunityUser struct {
	ID              string    `json:"id"`
	Email           string    `json:"email"`
	DisplayName     string    `json:"displayName"`
	PreferredLocale string    `json:"preferredLocale"`
	CreatedAt       time.Time `json:"createdAt"`
}

type CommunitySession struct {
	User          CommunityUser
	CSRFTokenHash string
}

type TranslationSuggestionStatus string

const (
	SuggestionPending   TranslationSuggestionStatus = "pending"
	SuggestionInReview  TranslationSuggestionStatus = "in_review"
	SuggestionAccepted  TranslationSuggestionStatus = "accepted"
	SuggestionRejected  TranslationSuggestionStatus = "rejected"
	SuggestionWithdrawn TranslationSuggestionStatus = "withdrawn"
)

type CommunitySuggestion struct {
	ID              string                      `json:"id"`
	BaseContentID   string                      `json:"baseContentId"`
	Chapter         int                         `json:"chapter"`
	Verse           int                         `json:"verse"`
	Language        string                      `json:"language"`
	SuggestedText   string                      `json:"suggestedText"`
	Rationale       string                      `json:"rationale"`
	Status          TranslationSuggestionStatus `json:"status"`
	ContributorName string                      `json:"contributorName,omitempty"`
	DecisionNote    string                      `json:"decisionNote,omitempty"`
	CreatedAt       time.Time                   `json:"createdAt"`
	UpdatedAt       time.Time                   `json:"updatedAt"`
}

type CommunitySuggestionInput struct {
	BaseContentID string `json:"baseContentId,omitempty"`
	Chapter       int    `json:"chapter,omitempty"`
	Verse         int    `json:"verse,omitempty"`
	Language      string `json:"language,omitempty"`
	SuggestedText string `json:"suggestedText"`
	Rationale     string `json:"rationale"`
}

type CommunitySuggestionFilter struct {
	Status   TranslationSuggestionStatus
	Language string
	Limit    int
}

type CommunitySuggestionModeration struct {
	Decision TranslationSuggestionStatus `json:"decision"`
	Note     string                      `json:"note"`
}

type CommunityNotification struct {
	ID              string
	Email           string
	DisplayName     string
	PreferredLocale string
	Chapter         int
	Verse           int
	Language        string
	Status          TranslationSuggestionStatus
}

// CommunityRepository deliberately uses the community-user namespace. No method
// accepts or returns editorial credentials, API keys, or editorial role records.
type CommunityRepository interface {
	CreateCommunityMagicToken(context.Context, string, string, string, time.Time) error
	ConsumeCommunityMagicToken(context.Context, string) (CommunityUser, error)
	CreateCommunityOAuthState(context.Context, string, []byte, string, time.Time) error
	ConsumeCommunityOAuthState(context.Context, string) ([]byte, string, error)
	SignInCommunityGoogle(context.Context, string, string, string, string) (CommunityUser, error)
	ResolveAmplifyCommunityIdentity(context.Context, string, string, string, string, string, string, time.Time) (CommunityUser, error)
	CreateCommunitySession(context.Context, string, string, string, time.Time) error
	GetCommunitySession(context.Context, string) (CommunitySession, error)
	RevokeCommunitySession(context.Context, string) error
	AllowCommunityAction(context.Context, string, string, int, time.Duration) (bool, error)
	UpdateCommunityProfile(context.Context, string, string, string) (CommunityUser, error)
	CreateCommunitySuggestion(context.Context, string, CommunitySuggestionInput) (CommunitySuggestion, error)
	ListCommunitySuggestions(context.Context, string, CommunitySuggestionFilter) ([]CommunitySuggestion, error)
	WithdrawCommunitySuggestion(context.Context, string, string) (CommunitySuggestion, error)
	ListCommunityModerationQueue(context.Context, EditorialIdentity, CommunitySuggestionFilter) ([]CommunitySuggestion, error)
	ModerateCommunitySuggestion(context.Context, EditorialIdentity, string, CommunitySuggestionModeration) (CommunitySuggestion, error)
	ClaimCommunityNotifications(context.Context, int) ([]CommunityNotification, error)
	CompleteCommunityNotification(context.Context, string) error
	RetryCommunityNotification(context.Context, string) error
}
