package content

import (
	"context"
	"time"
)

type TranslationDraftIntakeFilter struct {
	Language string
	Chapter  int
	Limit    int
}

type TranslationDraftIntakeItem struct {
	ID             int64     `json:"id"`
	BatchID        int64     `json:"batchId"`
	Chapter        int       `json:"chapter"`
	Verse          int       `json:"verse"`
	Language       string    `json:"language"`
	Text           string    `json:"text"`
	SourceReference string   `json:"sourceReference"`
	SourceSanskrit string    `json:"sourceSanskrit"`
	SourceIAST     string    `json:"sourceIast"`
	GenerationModel string   `json:"generationModel"`
	PromptVersion  string    `json:"promptVersion"`
	GeneratedAt    time.Time `json:"generatedAt"`
	ContentOrigin  string    `json:"contentOrigin"`
	WorkflowStatus string    `json:"workflowStatus"`
	ReviewStatus   string    `json:"reviewStatus"`
	IsAIAssisted   bool      `json:"isAiAssisted"`
	Reviewer       *string   `json:"reviewer"`
	ReviewedAt     *time.Time `json:"reviewedAt"`
	SourceRightsStatus string `json:"sourceRightsStatus"`
}

type TranslationDraftIntakeQueue struct {
	Items []TranslationDraftIntakeItem `json:"items"`
	Total int                          `json:"total"`
}

type TranslationDraftIntakeReader interface {
	ListTranslationDraftIntake(context.Context, TranslationDraftIntakeFilter) (TranslationDraftIntakeQueue, error)
}
