package content

import (
	"context"
	"encoding/json"
	"time"
)

type LanguageCompleteness struct {
	Code                 string     `json:"languageCode"`
	Name                 string     `json:"name"`
	NativeName           string     `json:"nativeName"`
	TotalVerses          int        `json:"totalVerses"`
	TranslatedVerses     int        `json:"translatedVerses"`
	ReviewedVerses       int        `json:"reviewedVerses"`
	ApprovedVerses       int        `json:"approvedVerses"`
	PublishedVerses      int        `json:"publishedVerses"`
	PendingReviews       int        `json:"pendingReviews"`
	RejectedVerses       int        `json:"rejectedVerses"`
	WordMeaningVerses    int        `json:"wordMeaningVerses"`
	WordMeaningCoverage  float64    `json:"wordMeaningCoverage"`
	ExplanationVerses    int        `json:"explanationVerses"`
	ExplanationCoverage  float64    `json:"explanationCoverage"`
	MissingSourceRecords int        `json:"missingSourceRecords"`
	LicensingIssues      int        `json:"licensingIssues"`
	LastUpdated          *time.Time `json:"lastUpdated,omitempty"`
}

type ContentSource struct {
	ID          int64    `json:"id"`
	Name        string   `json:"name"`
	Authors     []string `json:"authors,omitempty"`
	Publisher   string   `json:"publisher,omitempty"`
	Citation    string   `json:"citation,omitempty"`
	URL         string   `json:"url,omitempty"`
	License     string   `json:"license"`
	LicenseURL  *string  `json:"licenseUrl,omitempty"`
	Attribution string   `json:"attribution"`
}

type PublishedTranslation struct {
	ContentID        string        `json:"contentId"`
	Chapter          int           `json:"chapter"`
	Verse            int           `json:"verse"`
	Language         string        `json:"language"`
	Text             string        `json:"text"`
	Version          int           `json:"version"`
	Translator       string        `json:"translator"`
	IsAIAssisted     bool          `json:"isAiAssisted"`
	LicenseReference string        `json:"licenseReference"`
	Source           ContentSource `json:"source"`
	PublishedAt      time.Time     `json:"publishedAt"`
}

type PublishedWordMeaning struct {
	Order            int    `json:"wordOrder"`
	SanskritWord     string `json:"sanskritWord"`
	Transliteration  string `json:"transliteration,omitempty"`
	LocalizedMeaning string `json:"localizedMeaning"`
	GrammaticalNotes string `json:"grammaticalNotes,omitempty"`
	ContextualNotes  string `json:"contextualNotes,omitempty"`
}

type PublishedWordMeaningSet struct {
	ContentID    string                 `json:"contentId"`
	Chapter      int                    `json:"chapter"`
	Verse        int                    `json:"verse"`
	Language     string                 `json:"language"`
	Version      int                    `json:"version"`
	IsAIAssisted bool                   `json:"isAiAssisted"`
	Items        []PublishedWordMeaning `json:"items"`
	Source       *ContentSource         `json:"source,omitempty"`
	Attribution  string                 `json:"attribution,omitempty"`
	PublishedAt  time.Time              `json:"publishedAt"`
}

type PublishedExplanation struct {
	ContentID          string         `json:"contentId"`
	Chapter            int            `json:"chapter"`
	Verse              int            `json:"verse"`
	Language           string         `json:"language"`
	Text               string         `json:"text"`
	InterpretationType string         `json:"interpretationType"`
	Version            int            `json:"version"`
	Author             string         `json:"author"`
	IsAIAssisted       bool           `json:"isAiAssisted"`
	Source             *ContentSource `json:"source,omitempty"`
	Attribution        string         `json:"attribution,omitempty"`
	PublishedAt        time.Time      `json:"publishedAt"`
}

type PublishedChapterTranslation struct {
	ContentID          string         `json:"contentId"`
	Chapter            int            `json:"chapter"`
	Language           string         `json:"language"`
	Title              string         `json:"title,omitempty"`
	Summary            string         `json:"summary"`
	Introduction       string         `json:"introduction,omitempty"`
	KeyConcepts        []string       `json:"keyConcepts"`
	LearningObjectives []string       `json:"learningObjectives"`
	Version            int            `json:"version"`
	IsAIAssisted       bool           `json:"isAiAssisted"`
	Source             *ContentSource `json:"source,omitempty"`
	Attribution        string         `json:"attribution,omitempty"`
	PublishedAt        time.Time      `json:"publishedAt"`
}

type EditorialRole string

const (
	RoleWriter             EditorialRole = "writer"
	RoleLanguageReviewer   EditorialRole = "language_reviewer"
	RoleScripturalReviewer EditorialRole = "scriptural_reviewer"
	RolePublisher          EditorialRole = "publisher"
	RoleAdministrator      EditorialRole = "administrator"
)

type EditorialIdentity struct {
	ID          string          `json:"id"`
	Email       string          `json:"email"`
	DisplayName string          `json:"displayName"`
	Roles       []EditorialRole `json:"roles"`
}

func (identity EditorialIdentity) HasRole(role EditorialRole) bool {
	for _, assigned := range identity.Roles {
		if assigned == role || assigned == RoleAdministrator {
			return true
		}
	}
	return false
}

type EditorialContentType string

const (
	ContentTypeVerseTranslation   EditorialContentType = "verse_translation"
	ContentTypeWordMeanings       EditorialContentType = "word_meanings"
	ContentTypeVerseExplanation   EditorialContentType = "verse_explanation"
	ContentTypeChapterTranslation EditorialContentType = "chapter_translation"
	ContentTypeWisdomCategory     EditorialContentType = "wisdom_category"
	ContentTypeWisdomTopic        EditorialContentType = "wisdom_topic"
)

type EditorialStatus string

const (
	EditorialDraft             EditorialStatus = "draft"
	EditorialSubmitted         EditorialStatus = "submitted_for_review"
	EditorialUnderReview       EditorialStatus = "under_review"
	EditorialRevisionRequested EditorialStatus = "revision_requested"
	EditorialApproved          EditorialStatus = "approved"
	EditorialPublished         EditorialStatus = "published"
	EditorialRejected          EditorialStatus = "rejected"
	EditorialArchived          EditorialStatus = "archived"
	EditorialUnpublished       EditorialStatus = "unpublished"
)

type EditorialReviewInput struct {
	ReviewType string `json:"reviewType"`
	Decision   string `json:"decision"`
	Comments   string `json:"comments"`
}

type WordMeaningDraft struct {
	SanskritWord     string `json:"sanskritWord"`
	Transliteration  string `json:"transliteration"`
	LocalizedMeaning string `json:"localizedMeaning"`
	GrammaticalNotes string `json:"grammaticalNotes"`
	ContextualNotes  string `json:"contextualNotes"`
}

type WisdomReferenceDraft struct {
	Chapter             int    `json:"chapter"`
	Verse               int    `json:"verse"`
	CanonicalRevisionID *int64 `json:"canonicalRevisionId,omitempty"`
	SourceReference     string `json:"sourceReference,omitempty"`
	MappingRationale    string `json:"mappingRationale"`
}

type EditorialPayload struct {
	Translation        string                 `json:"translation,omitempty"`
	WordMeanings       []WordMeaningDraft     `json:"wordMeanings,omitempty"`
	Explanation        string                 `json:"explanation,omitempty"`
	InterpretationType string                 `json:"interpretationType,omitempty"`
	ChapterTitle       string                 `json:"chapterTitle,omitempty"`
	ChapterSummary     string                 `json:"chapterSummary,omitempty"`
	Introduction       string                 `json:"introduction,omitempty"`
	KeyConcepts        []string               `json:"keyConcepts,omitempty"`
	LearningObjectives []string               `json:"learningObjectives,omitempty"`
	WisdomTitle        string                 `json:"wisdomTitle,omitempty"`
	WisdomSummary      string                 `json:"wisdomSummary,omitempty"`
	WisdomBody         string                 `json:"wisdomBody,omitempty"`
	WisdomSafetyNote   string                 `json:"wisdomSafetyNote,omitempty"`
	WisdomReferences   []WisdomReferenceDraft `json:"references,omitempty"`
}

type EditorialDraftInput struct {
	ContentType          EditorialContentType `json:"contentType"`
	Chapter              int                  `json:"chapter,omitempty"`
	Verse                *int                 `json:"verse,omitempty"`
	CategorySlug         string               `json:"categorySlug,omitempty"`
	TopicSlug            string               `json:"topicSlug,omitempty"`
	Language             string               `json:"language"`
	SourceID             *int64               `json:"sourceId,omitempty"`
	CanonicalRevisionID  *int64               `json:"canonicalRevisionId,omitempty"`
	LicenseReference     string               `json:"licenseReference,omitempty"`
	TranslatorName       string               `json:"translatorName,omitempty"`
	TranslatorUserID     *string              `json:"translatorUserId,omitempty"`
	AuthorName           string               `json:"authorName,omitempty"`
	EditorialAttribution string               `json:"editorialAttribution,omitempty"`
	IsAIAssisted         bool                 `json:"isAiAssisted"`
	Payload              EditorialPayload     `json:"payload"`
}

type EditorialSource struct {
	ID               int64      `json:"id"`
	Kind             string     `json:"kind"`
	Slug             string     `json:"slug"`
	Name             string     `json:"name"`
	URL              string     `json:"url"`
	Authors          []string   `json:"authors"`
	Publisher        string     `json:"publisher"`
	Citation         string     `json:"citation"`
	License          string     `json:"license"`
	LicenseURL       *string    `json:"licenseUrl,omitempty"`
	Attribution      string     `json:"attribution"`
	RightsStatus     string     `json:"rightsStatus"`
	RightsEvidence   string     `json:"rightsEvidence"`
	RightsReviewedBy string     `json:"rightsReviewedBy,omitempty"`
	RightsReviewedAt *time.Time `json:"rightsReviewedAt,omitempty"`
	RightsReviewNote string     `json:"rightsReviewNote,omitempty"`
}

type EditorialContent struct {
	ID                   string               `json:"id"`
	ContentType          EditorialContentType `json:"contentType"`
	Chapter              int                  `json:"chapter,omitempty"`
	Verse                *int                 `json:"verse,omitempty"`
	CategorySlug         string               `json:"categorySlug,omitempty"`
	TopicSlug            string               `json:"topicSlug,omitempty"`
	Language             string               `json:"language"`
	Version              int                  `json:"version"`
	Status               EditorialStatus      `json:"status"`
	ReviewRound          int                  `json:"reviewRound"`
	SourceID             *int64               `json:"sourceId,omitempty"`
	Source               *EditorialSource     `json:"source,omitempty"`
	CanonicalRevisionID  *int64               `json:"canonicalRevisionId,omitempty"`
	LicenseReference     string               `json:"licenseReference,omitempty"`
	TranslatorName       string               `json:"translatorName,omitempty"`
	TranslatorUserID     *string              `json:"translatorUserId,omitempty"`
	AuthorName           string               `json:"authorName,omitempty"`
	CreatedByUserID      *string              `json:"createdByUserId,omitempty"`
	EditorialAttribution string               `json:"editorialAttribution,omitempty"`
	IsAIAssisted         bool                 `json:"isAiAssisted"`
	CreatedAt            time.Time            `json:"createdAt"`
	UpdatedAt            time.Time            `json:"updatedAt"`
	SubmittedAt          *time.Time           `json:"submittedAt,omitempty"`
	ApprovedAt           *time.Time           `json:"approvedAt,omitempty"`
	PublishedAt          *time.Time           `json:"publishedAt,omitempty"`
	Payload              json.RawMessage      `json:"payload,omitempty"`
}

type EditorialListFilter struct {
	Status      EditorialStatus
	Language    string
	ContentType EditorialContentType
	Limit       int
}

type EditorialHistoryItem struct {
	RevisionID   string          `json:"revisionId"`
	Version      int             `json:"version"`
	Revision     int             `json:"revision"`
	Snapshot     json.RawMessage `json:"snapshot"`
	Actor        string          `json:"actor,omitempty"`
	ChangeReason string          `json:"changeReason"`
	CreatedAt    time.Time       `json:"createdAt"`
}

type MultilingualReader interface {
	ListLanguageCompleteness(context.Context) ([]LanguageCompleteness, error)
	GetLanguageCompleteness(context.Context, string) (LanguageCompleteness, error)
	ListPublishedTranslations(context.Context, int, int) ([]PublishedTranslation, error)
	GetPublishedTranslation(context.Context, int, int, string) (PublishedTranslation, error)
	GetPublishedWordMeanings(context.Context, int, int, string) (PublishedWordMeaningSet, error)
	GetPublishedExplanation(context.Context, int, int, string) (PublishedExplanation, error)
	GetPublishedChapterTranslation(context.Context, int, string) (PublishedChapterTranslation, error)
}

type EditorialRepository interface {
	AuthenticateEditorialKey(context.Context, string) (EditorialIdentity, error)
	ListEditorialContent(context.Context, EditorialIdentity, EditorialListFilter) ([]EditorialContent, error)
	GetEditorialContent(context.Context, EditorialIdentity, string) (EditorialContent, error)
	CreateEditorialDraft(context.Context, EditorialIdentity, EditorialDraftInput) (EditorialContent, error)
	UpdateEditorialDraft(context.Context, EditorialIdentity, string, EditorialDraftInput) (EditorialContent, error)
	SubmitEditorialDraft(context.Context, EditorialIdentity, string) (EditorialContent, error)
	ReviewEditorialDraft(context.Context, EditorialIdentity, string, EditorialReviewInput) (EditorialContent, error)
	PublishEditorialDraft(context.Context, EditorialIdentity, string) (EditorialContent, error)
	ArchiveEditorialContent(context.Context, EditorialIdentity, string, bool) (EditorialContent, error)
	GetEditorialHistory(context.Context, EditorialIdentity, string) ([]EditorialHistoryItem, error)
}
