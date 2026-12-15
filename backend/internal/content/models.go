package content

import (
	"context"
	"errors"
	"time"
)

var (
	ErrNotFound = errors.New("content not found")
	ErrConflict = errors.New("content conflict")
)

type Language struct {
	Code       string `json:"code"`
	Name       string `json:"name"`
	NativeName string `json:"nativeName"`
}

type Chapter struct {
	Number          int     `json:"number"`
	SanskritTitle   string  `json:"sanskritTitle"`
	Transliteration string  `json:"transliteration"`
	EnglishTitle    *string `json:"englishTitle,omitempty"`
	VerseCount      int     `json:"verseCount"`
	Summary         *string `json:"summary,omitempty"`
}

type ScriptureSource struct {
	Title       string   `json:"title"`
	URL         string   `json:"url"`
	Publisher   string   `json:"publisher"`
	Authors     []string `json:"authors"`
	Citation    string   `json:"citation"`
	License     string   `json:"license"`
	LicenseURL  *string  `json:"licenseUrl,omitempty"`
	Attribution string   `json:"attribution"`
}

type ScriptureEdition struct {
	Slug                  string          `json:"slug"`
	Title                 string          `json:"title"`
	EditionStatement      string          `json:"editionStatement"`
	Publisher             string          `json:"publisher"`
	PublicationYear       *int            `json:"publicationYear,omitempty"`
	Reference             string          `json:"reference"`
	ReferenceURL          *string         `json:"referenceUrl,omitempty"`
	SourceRevision        string          `json:"sourceRevision"`
	TextualBasis          string          `json:"textualBasis"`
	NumberingConvention   string          `json:"numberingConvention"`
	TransliterationScheme string          `json:"transliterationScheme"`
	Source                ScriptureSource `json:"source"`
}

type VerseProvenance struct {
	Edition            ScriptureEdition `json:"edition"`
	SourceReference    *string          `json:"sourceReference,omitempty"`
	VerificationMethod string           `json:"verificationMethod"`
	VerifiedBy         string           `json:"verifiedBy"`
	VerifiedAt         time.Time        `json:"verifiedAt"`
}

type Verse struct {
	Chapter         int              `json:"chapter"`
	Verse           int              `json:"verse"`
	Sanskrit        string           `json:"sanskrit"`
	Transliteration *string          `json:"transliteration,omitempty"`
	Translation     *string          `json:"translation,omitempty"`
	Language        string           `json:"language"`
	Source          *string          `json:"source,omitempty"`
	Provenance      *VerseProvenance `json:"provenance,omitempty"`
}

type VerseReference struct {
	Chapter int `json:"chapter"`
	Verse   int `json:"verse"`
}

type WisdomReference struct {
	Chapter                       int       `json:"chapter"`
	Verse                         int       `json:"verse"`
	CanonicalRevisionID           int64     `json:"canonicalRevisionId"`
	CanonicalContentSHA256        string    `json:"canonicalContentSha256"`
	MappingRationale              string    `json:"mappingRationale"`
	SourceReference               *string   `json:"sourceReference,omitempty"`
	EditionSlug                   string    `json:"editionSlug"`
	EditionTitle                  string    `json:"editionTitle"`
	EditionReference              string    `json:"editionReference"`
	EditionURL                    string    `json:"editionUrl,omitempty"`
	EditionSourceRevision         string    `json:"editionSourceRevision"`
	SourceTitle                   string    `json:"sourceTitle"`
	SourceCitation                string    `json:"sourceCitation"`
	SourceURL                     string    `json:"sourceUrl"`
	SourcePublisher               string    `json:"sourcePublisher"`
	SourceLicense                 string    `json:"sourceLicense"`
	SourceLicenseURL              *string   `json:"sourceLicenseUrl,omitempty"`
	SourceAttribution             string    `json:"sourceAttribution"`
	ScriptureVerifiedBy           string    `json:"scriptureVerifiedBy"`
	ScriptureVerifiedAt           time.Time `json:"scriptureVerifiedAt"`
	ScriptureVerificationMethod   string    `json:"scriptureVerificationMethod"`
	ScriptureVerificationEvidence string    `json:"scriptureVerificationEvidence"`
	MappingReviewedBy             string    `json:"mappingReviewedBy"`
	MappingReviewedAt             time.Time `json:"mappingReviewedAt"`
}

type WisdomTopic struct {
	Slug               string            `json:"slug"`
	CategorySlug       string            `json:"categorySlug"`
	Title              string            `json:"title,omitempty"`
	TitleLanguage      string            `json:"titleLanguage,omitempty"`
	Summary            *string           `json:"summary,omitempty"`
	Body               *string           `json:"body,omitempty"`
	SafetyNote         *string           `json:"safetyNote,omitempty"`
	InterpretationType *string           `json:"interpretationType,omitempty"`
	Author             string            `json:"author,omitempty"`
	Attribution        string            `json:"attribution,omitempty"`
	Source             *ContentSource    `json:"source,omitempty"`
	IsAIAssisted       bool              `json:"isAiAssisted,omitempty"`
	Language           string            `json:"language"`
	ContentPublished   bool              `json:"contentPublished"`
	References         []WisdomReference `json:"references"`
}

type WisdomCategory struct {
	Slug                string         `json:"slug"`
	Title               string         `json:"title,omitempty"`
	TitleLanguage       string         `json:"titleLanguage,omitempty"`
	Description         *string        `json:"description,omitempty"`
	Author              string         `json:"author,omitempty"`
	Attribution         string         `json:"attribution,omitempty"`
	Source              *ContentSource `json:"source,omitempty"`
	IsAIAssisted        bool           `json:"isAiAssisted,omitempty"`
	Language            string         `json:"language"`
	TopicCount          int            `json:"topicCount"`
	PublishedTopicCount int            `json:"publishedTopicCount"`
	ContentPublished    bool           `json:"contentPublished"`
	Topics              []WisdomTopic  `json:"topics"`
}

type DailyWisdom struct {
	Date        time.Time      `json:"date"`
	Reference   VerseReference `json:"reference"`
	Sanskrit    string         `json:"sanskrit"`
	Translation string         `json:"translation"`
	Source      string         `json:"source"`
	Explanation string         `json:"explanation"`
	Reflection  string         `json:"reflection"`
	Language    string         `json:"language"`
}

type SearchResult struct {
	Type                string `json:"type"`
	Title               string `json:"title"`
	Description         string `json:"description,omitempty"`
	Reference           string `json:"reference,omitempty"`
	Href                string `json:"href"`
	Language            string `json:"language,omitempty"`
	TitleLanguage       string `json:"titleLanguage,omitempty"`
	DescriptionLanguage string `json:"descriptionLanguage,omitempty"`
	Translator          string `json:"translator,omitempty"`
	Author              string `json:"author,omitempty"`
	Source              string `json:"source,omitempty"`
	License             string `json:"license,omitempty"`
}

type Manifest struct {
	SchemaVersion         int               `json:"schemaVersion"`
	PublishedVerses       int64             `json:"publishedVerses"`
	PublishedTranslations map[string]int64  `json:"publishedTranslations"`
	ScriptureEdition      *ScriptureEdition `json:"scriptureEdition,omitempty"`
	Downloadable          bool              `json:"downloadable"`
}

type ScriptureReader interface {
	GetPublishedScriptureEdition(context.Context) (ScriptureEdition, error)
	ListPublishedScripture(context.Context) ([]Verse, error)
}

type WisdomReader interface {
	ListWisdomCategories(context.Context, string) ([]WisdomCategory, error)
	GetWisdomCategory(context.Context, string, string) (WisdomCategory, error)
	GetWisdomTopic(context.Context, string, string) (WisdomTopic, error)
}

type Repository interface {
	Ready(context.Context) error
	ListChapters(context.Context, string) ([]Chapter, error)
	GetChapter(context.Context, int, string) (Chapter, error)
	ListVerses(context.Context, int, string) ([]Verse, error)
	GetVerse(context.Context, int, int, string) (Verse, error)
	ListWisdomTopics(context.Context, string) ([]WisdomTopic, error)
	DailyWisdom(context.Context, string, time.Time) (DailyWisdom, error)
	Search(context.Context, string, string) ([]SearchResult, error)
	ContentManifest(context.Context) (Manifest, error)
}
