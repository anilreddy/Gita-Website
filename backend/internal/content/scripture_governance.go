package content

import (
	"context"
	"time"
)

type ScriptureSourceRecord struct {
	ID               int64      `json:"id"`
	Slug             string     `json:"slug"`
	Title            string     `json:"title"`
	URL              string     `json:"url"`
	Publisher        string     `json:"publisher"`
	Authors          []string   `json:"authors"`
	Citation         string     `json:"citation"`
	License          string     `json:"license"`
	LicenseURL       *string    `json:"licenseUrl,omitempty"`
	Attribution      string     `json:"attribution"`
	RightsEvidence   string     `json:"rightsEvidence"`
	RightsStatus     string     `json:"rightsStatus"`
	CreatedBy        string     `json:"createdBy"`
	CreatedAt        time.Time  `json:"createdAt"`
	RightsReviewedBy string     `json:"rightsReviewedBy,omitempty"`
	RightsReviewedAt *time.Time `json:"rightsReviewedAt,omitempty"`
	RightsReviewNote string     `json:"rightsReviewNote,omitempty"`
}

type ScriptureSourceInput struct {
	Slug           string   `json:"slug"`
	Title          string   `json:"title"`
	URL            string   `json:"url"`
	Publisher      string   `json:"publisher"`
	Authors        []string `json:"authors"`
	Citation       string   `json:"citation"`
	License        string   `json:"license"`
	LicenseURL     *string  `json:"licenseUrl,omitempty"`
	Attribution    string   `json:"attribution"`
	RightsEvidence string   `json:"rightsEvidence"`
}

type ScriptureEditionRecord struct {
	ID                    int64      `json:"id"`
	SourceID              int64      `json:"sourceId"`
	Slug                  string     `json:"slug"`
	Title                 string     `json:"title"`
	EditionStatement      string     `json:"editionStatement"`
	Publisher             string     `json:"publisher"`
	PublicationYear       *int       `json:"publicationYear,omitempty"`
	Reference             string     `json:"reference"`
	ReferenceURL          *string    `json:"referenceUrl,omitempty"`
	SourceRevision        string     `json:"sourceRevision"`
	TextualBasis          string     `json:"textualBasis"`
	NumberingConvention   string     `json:"numberingConvention"`
	TransliterationScheme string     `json:"transliterationScheme"`
	VerificationStatus    string     `json:"verificationStatus"`
	CreatedBy             string     `json:"createdBy"`
	CreatedAt             time.Time  `json:"createdAt"`
	VerifiedBy            string     `json:"verifiedBy,omitempty"`
	VerifiedAt            *time.Time `json:"verifiedAt,omitempty"`
	VerificationMethod    string     `json:"verificationMethod,omitempty"`
	VerificationEvidence  string     `json:"verificationEvidence,omitempty"`
}

type ScriptureEditionInput struct {
	SourceID              int64   `json:"sourceId"`
	Slug                  string  `json:"slug"`
	Title                 string  `json:"title"`
	EditionStatement      string  `json:"editionStatement"`
	Publisher             string  `json:"publisher"`
	PublicationYear       *int    `json:"publicationYear,omitempty"`
	Reference             string  `json:"reference"`
	ReferenceURL          *string `json:"referenceUrl,omitempty"`
	SourceRevision        string  `json:"sourceRevision"`
	TextualBasis          string  `json:"textualBasis"`
	NumberingConvention   string  `json:"numberingConvention"`
	TransliterationScheme string  `json:"transliterationScheme"`
}

type ScriptureRightsReviewInput struct {
	Decision         string `json:"decision"`
	Rationale        string `json:"rationale"`
	EvidenceReference string `json:"evidenceReference"`
}

type ScriptureEditionReviewInput struct {
	Decision          string `json:"decision"`
	Method            string `json:"method"`
	EvidenceReference string `json:"evidenceReference"`
	Rationale         string `json:"rationale"`
}

type ScriptureGovernanceRepository interface {
	ListScriptureSources(context.Context, EditorialIdentity, string) ([]ScriptureSourceRecord, error)
	RegisterScriptureSource(context.Context, EditorialIdentity, ScriptureSourceInput) (ScriptureSourceRecord, error)
	ReviewScriptureSourceRights(context.Context, EditorialIdentity, int64, ScriptureRightsReviewInput) (ScriptureSourceRecord, error)
	ListScriptureEditions(context.Context, EditorialIdentity, string) ([]ScriptureEditionRecord, error)
	RegisterScriptureEdition(context.Context, EditorialIdentity, ScriptureEditionInput) (ScriptureEditionRecord, error)
	ReviewScriptureEdition(context.Context, EditorialIdentity, int64, ScriptureEditionReviewInput) (ScriptureEditionRecord, error)
}
