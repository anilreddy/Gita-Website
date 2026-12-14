package scripture

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"
)

const (
	BundleSchemaVersion = 1
	ImporterVersion     = "1.0.0"
	MaximumBundleBytes  = 4 << 20
)

// CanonicalVerseCounts is the Phase 1 reference map. It is metadata only; a
// valid bundle must still identify and document the edition it reproduces.
var CanonicalVerseCounts = [...]int{0, 47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78}

var slugPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
var sha256Pattern = regexp.MustCompile(`^[a-f0-9]{64}$`)

// Bundle contains Sanskrit mūla content only. Translations and commentaries
// intentionally have separate rights and review workflows.
type Bundle struct {
	SchemaVersion int             `json:"schemaVersion"`
	Source        SourceMetadata  `json:"source"`
	Edition       EditionMetadata `json:"edition"`
	Verification  Verification    `json:"verification"`
	Verses        []VerseRecord   `json:"verses"`
}

type SourceMetadata struct {
	Slug           string   `json:"slug"`
	Title          string   `json:"title"`
	URL            string   `json:"url"`
	Publisher      string   `json:"publisher"`
	Authors        []string `json:"authors"`
	Citation       string   `json:"citation"`
	License        string   `json:"license"`
	LicenseURL     string   `json:"licenseUrl,omitempty"`
	Attribution    string   `json:"attribution"`
	RightsEvidence string   `json:"rightsEvidence"`
}

type EditionMetadata struct {
	Slug                  string `json:"slug"`
	Title                 string `json:"title"`
	EditionStatement      string `json:"editionStatement"`
	Publisher             string `json:"publisher"`
	PublicationYear       int    `json:"publicationYear,omitempty"`
	Reference             string `json:"reference"`
	ReferenceURL          string `json:"referenceUrl,omitempty"`
	SourceRevision        string `json:"sourceRevision"`
	TextualBasis          string `json:"textualBasis"`
	NumberingConvention   string `json:"numberingConvention"`
	TransliterationScheme string `json:"transliterationScheme"`
}

type Verification struct {
	Method            string `json:"method"`
	ClaimedVerifier   string `json:"claimedVerifier"`
	ClaimedVerifiedAt string `json:"claimedVerifiedAt"`
	EvidenceReference string `json:"evidenceReference"`
	ReportSHA256      string `json:"reportSha256,omitempty"`
}

type VerseRecord struct {
	Chapter         int    `json:"chapter"`
	Verse           int    `json:"verse"`
	Devanagari      string `json:"devanagari"`
	Roman           string `json:"roman"`
	SourceReference string `json:"sourceReference,omitempty"`
}

type Reference struct {
	Chapter int `json:"chapter"`
	Verse   int `json:"verse"`
}

type ChapterReport struct {
	Chapter  int `json:"chapter"`
	Expected int `json:"expected"`
	Received int `json:"received"`
	Missing  int `json:"missing"`
}

type Report struct {
	Valid               bool            `json:"valid"`
	ExpectedReferences  int             `json:"expectedReferences"`
	ReceivedRecords     int             `json:"receivedRecords"`
	UniqueReferences    int             `json:"uniqueReferences"`
	ChapterCoverage     []ChapterReport `json:"chapterCoverage"`
	MissingReferences   []Reference     `json:"missingReferences,omitempty"`
	DuplicateReferences []Reference     `json:"duplicateReferences,omitempty"`
	InvalidReferences   []Reference     `json:"invalidReferences,omitempty"`
	EmptyText           []Reference     `json:"emptyText,omitempty"`
	NonNFCText          []Reference     `json:"nonNfcText,omitempty"`
	MissingDevanagari   []Reference     `json:"missingDevanagari,omitempty"`
	InvalidDevanagari   []Reference     `json:"invalidDevanagari,omitempty"`
	InvalidRoman        []Reference     `json:"invalidRoman,omitempty"`
	Errors              []string        `json:"errors,omitempty"`
}

func DecodeBundle(reader io.Reader) (Bundle, error) {
	limited := io.LimitReader(reader, MaximumBundleBytes+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		return Bundle{}, fmt.Errorf("read bundle: %w", err)
	}
	if len(data) > MaximumBundleBytes {
		return Bundle{}, fmt.Errorf("bundle exceeds %d bytes", MaximumBundleBytes)
	}
	if err := rejectDuplicateJSONKeys(data); err != nil {
		return Bundle{}, fmt.Errorf("decode bundle: %w", err)
	}

	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	var bundle Bundle
	if err := decoder.Decode(&bundle); err != nil {
		return Bundle{}, fmt.Errorf("decode bundle: %w", err)
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		if err == nil {
			return Bundle{}, fmt.Errorf("decode bundle: trailing JSON value")
		}
		return Bundle{}, fmt.Errorf("decode bundle: %w", err)
	}
	return bundle, nil
}

func rejectDuplicateJSONKeys(data []byte) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	if err := scanJSONValue(decoder); err != nil {
		return err
	}
	if _, err := decoder.Token(); err != io.EOF {
		if err == nil {
			return fmt.Errorf("trailing JSON value")
		}
		return fmt.Errorf("trailing JSON data: %w", err)
	}
	return nil
}

func scanJSONValue(decoder *json.Decoder) error {
	token, err := decoder.Token()
	if err != nil {
		return err
	}
	delimiter, isDelimiter := token.(json.Delim)
	if !isDelimiter {
		return nil
	}

	switch delimiter {
	case '{':
		seen := make(map[string]struct{})
		for decoder.More() {
			keyToken, err := decoder.Token()
			if err != nil {
				return err
			}
			key, ok := keyToken.(string)
			if !ok {
				return fmt.Errorf("object key is not a string")
			}
			if _, exists := seen[key]; exists {
				return fmt.Errorf("duplicate JSON object key %q", key)
			}
			seen[key] = struct{}{}
			if err := scanJSONValue(decoder); err != nil {
				return err
			}
		}
		closing, err := decoder.Token()
		if err != nil {
			return err
		}
		if closing != json.Delim('}') {
			return fmt.Errorf("object is missing its closing delimiter")
		}
	case '[':
		for decoder.More() {
			if err := scanJSONValue(decoder); err != nil {
				return err
			}
		}
		closing, err := decoder.Token()
		if err != nil {
			return err
		}
		if closing != json.Delim(']') {
			return fmt.Errorf("array is missing its closing delimiter")
		}
	default:
		return fmt.Errorf("unexpected JSON delimiter %q", delimiter)
	}
	return nil
}

func Validate(bundle Bundle) Report {
	report := Report{
		ExpectedReferences:  700,
		ReceivedRecords:     len(bundle.Verses),
		ChapterCoverage:     make([]ChapterReport, 0, 18),
		MissingReferences:   make([]Reference, 0),
		DuplicateReferences: make([]Reference, 0),
		InvalidReferences:   make([]Reference, 0),
		EmptyText:           make([]Reference, 0),
		NonNFCText:          make([]Reference, 0),
		MissingDevanagari:   make([]Reference, 0),
		InvalidDevanagari:   make([]Reference, 0),
		InvalidRoman:        make([]Reference, 0),
		Errors:              make([]string, 0),
	}

	validateMetadata(bundle, &report)

	seen := make(map[Reference]int, len(bundle.Verses))
	receivedByChapter := [19]int{}
	for _, record := range bundle.Verses {
		ref := Reference{Chapter: record.Chapter, Verse: record.Verse}
		if !validReference(ref) {
			report.InvalidReferences = append(report.InvalidReferences, ref)
			continue
		}
		seen[ref]++
		receivedByChapter[ref.Chapter]++
		if seen[ref] > 1 {
			report.DuplicateReferences = append(report.DuplicateReferences, ref)
		}
		if strings.TrimSpace(record.Devanagari) == "" || strings.TrimSpace(record.Roman) == "" {
			report.EmptyText = append(report.EmptyText, ref)
		}
		if !norm.NFC.IsNormalString(record.Devanagari) || !norm.NFC.IsNormalString(record.Roman) {
			report.NonNFCText = append(report.NonNFCText, ref)
		}
		if !containsDevanagariLetter(record.Devanagari) {
			report.MissingDevanagari = append(report.MissingDevanagari, ref)
		}
		if !validDevanagariText(record.Devanagari) {
			report.InvalidDevanagari = append(report.InvalidDevanagari, ref)
		}
		if !validRomanText(record.Roman) {
			report.InvalidRoman = append(report.InvalidRoman, ref)
		}
	}
	report.UniqueReferences = len(seen)

	for chapter := 1; chapter <= 18; chapter++ {
		expected := CanonicalVerseCounts[chapter]
		missing := 0
		for verse := 1; verse <= expected; verse++ {
			if seen[Reference{Chapter: chapter, Verse: verse}] == 0 {
				missing++
				report.MissingReferences = append(report.MissingReferences, Reference{Chapter: chapter, Verse: verse})
			}
		}
		report.ChapterCoverage = append(report.ChapterCoverage, ChapterReport{
			Chapter: chapter, Expected: expected, Received: receivedByChapter[chapter], Missing: missing,
		})
	}

	report.Valid = len(report.Errors) == 0 &&
		len(report.MissingReferences) == 0 &&
		len(report.DuplicateReferences) == 0 &&
		len(report.InvalidReferences) == 0 &&
		len(report.EmptyText) == 0 &&
		len(report.NonNFCText) == 0 &&
		len(report.MissingDevanagari) == 0 &&
		len(report.InvalidDevanagari) == 0 &&
		len(report.InvalidRoman) == 0 &&
		report.ReceivedRecords == report.ExpectedReferences &&
		report.UniqueReferences == report.ExpectedReferences
	return report
}

func validateMetadata(bundle Bundle, report *Report) {
	if bundle.SchemaVersion != BundleSchemaVersion {
		report.Errors = append(report.Errors, fmt.Sprintf("schemaVersion must be %d", BundleSchemaVersion))
	}
	if !slugPattern.MatchString(bundle.Source.Slug) {
		report.Errors = append(report.Errors, "source.slug must be a lowercase hyphenated identifier")
	}
	requireText(report, "source.title", bundle.Source.Title)
	requireHTTPS(report, "source.url", bundle.Source.URL)
	requireText(report, "source.publisher", bundle.Source.Publisher)
	requireText(report, "source.citation", bundle.Source.Citation)
	requireText(report, "source.license", bundle.Source.License)
	if bundle.Source.LicenseURL != "" {
		requireHTTPS(report, "source.licenseUrl", bundle.Source.LicenseURL)
	}
	requireText(report, "source.attribution", bundle.Source.Attribution)
	requireText(report, "source.rightsEvidence", bundle.Source.RightsEvidence)
	for index, author := range bundle.Source.Authors {
		if strings.TrimSpace(author) == "" {
			report.Errors = append(report.Errors, fmt.Sprintf("source.authors[%d] must not be blank", index))
		}
	}

	if !slugPattern.MatchString(bundle.Edition.Slug) {
		report.Errors = append(report.Errors, "edition.slug must be a lowercase hyphenated identifier")
	}
	requireText(report, "edition.title", bundle.Edition.Title)
	requireText(report, "edition.editionStatement", bundle.Edition.EditionStatement)
	requireText(report, "edition.publisher", bundle.Edition.Publisher)
	requireText(report, "edition.reference", bundle.Edition.Reference)
	requireText(report, "edition.sourceRevision", bundle.Edition.SourceRevision)
	requireText(report, "edition.textualBasis", bundle.Edition.TextualBasis)
	requireText(report, "edition.numberingConvention", bundle.Edition.NumberingConvention)
	if bundle.Edition.PublicationYear < 0 || bundle.Edition.PublicationYear > time.Now().UTC().Year() {
		report.Errors = append(report.Errors, "edition.publicationYear must be a year no later than the current year")
	}
	if bundle.Edition.ReferenceURL != "" {
		requireHTTPS(report, "edition.referenceUrl", bundle.Edition.ReferenceURL)
	}
	if strings.TrimSpace(bundle.Edition.TransliterationScheme) != "IAST" {
		report.Errors = append(report.Errors, "edition.transliterationScheme must identify IAST explicitly")
	}

	requireText(report, "verification.method", bundle.Verification.Method)
	requireText(report, "verification.claimedVerifier", bundle.Verification.ClaimedVerifier)
	requireText(report, "verification.claimedVerifiedAt", bundle.Verification.ClaimedVerifiedAt)
	requireText(report, "verification.evidenceReference", bundle.Verification.EvidenceReference)
	if bundle.Verification.ClaimedVerifiedAt != "" {
		if _, err := time.Parse(time.RFC3339, bundle.Verification.ClaimedVerifiedAt); err != nil {
			report.Errors = append(report.Errors, "verification.claimedVerifiedAt must be RFC3339")
		}
	}
	if bundle.Verification.ReportSHA256 != "" && !sha256Pattern.MatchString(bundle.Verification.ReportSHA256) {
		report.Errors = append(report.Errors, "verification.reportSha256 must be a lowercase SHA-256 hex digest")
	}
}

func requireText(report *Report, field, value string) {
	if strings.TrimSpace(value) == "" {
		report.Errors = append(report.Errors, field+" is required")
	}
}

func requireHTTPS(report *Report, field, value string) {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil {
		report.Errors = append(report.Errors, field+" must be an absolute HTTPS URL")
	}
}

func validReference(ref Reference) bool {
	return ref.Chapter >= 1 && ref.Chapter <= 18 && ref.Verse >= 1 && ref.Verse <= CanonicalVerseCounts[ref.Chapter]
}

func containsDevanagariLetter(text string) bool {
	for _, r := range text {
		if unicode.In(r, unicode.Devanagari) && unicode.IsLetter(r) {
			return true
		}
	}
	return false
}

func validDevanagariText(text string) bool {
	if strings.TrimSpace(text) == "" || !utf8.ValidString(text) || !containsDevanagariLetter(text) {
		return false
	}
	for _, r := range text {
		switch {
		case unicode.IsLetter(r), unicode.IsMark(r), unicode.IsDigit(r):
			if !unicode.In(r, unicode.Devanagari) {
				return false
			}
		case unicode.IsSpace(r):
			// Allow whitespace between Sanskrit words or pāda divisions.
		case unicode.IsPunct(r):
			if !unicode.In(r, unicode.Common) && !unicode.In(r, unicode.Devanagari) {
				return false
			}
		case r == '\u200c' || r == '\u200d':
			// Preserve join controls only where the source edition includes them.
		default:
			return false
		}
	}
	return true
}

func validRomanText(text string) bool {
	if strings.TrimSpace(text) == "" || !utf8.ValidString(text) {
		return false
	}
	hasLatin := false
	for _, r := range text {
		switch {
		case unicode.IsLetter(r):
			if !unicode.In(r, unicode.Latin) {
				return false
			}
			hasLatin = true
		case unicode.IsMark(r):
			if r < 0x0300 || r > 0x036F {
				return false
			}
		case unicode.IsSpace(r), unicode.IsDigit(r), unicode.IsPunct(r), unicode.IsSymbol(r):
			// Preserve IAST verse numbers, dandas, and punctuation.
		case r == '\u200c' || r == '\u200d':
			// Join controls are retained if they are present in a source transcription.
		default:
			return false
		}
	}
	return hasLatin
}

func BundleSHA256(bundle Bundle) (string, error) {
	encoded, err := json.Marshal(bundle)
	if err != nil {
		return "", fmt.Errorf("canonicalize bundle: %w", err)
	}
	digest := sha256.Sum256(encoded)
	return hex.EncodeToString(digest[:]), nil
}

func VerseSHA256(record VerseRecord) string {
	digest := sha256.Sum256([]byte(record.Devanagari + "\x00" + record.Roman))
	return hex.EncodeToString(digest[:])
}

func SortReferences(references []Reference) {
	sort.Slice(references, func(i, j int) bool {
		if references[i].Chapter == references[j].Chapter {
			return references[i].Verse < references[j].Verse
		}
		return references[i].Chapter < references[j].Chapter
	})
}
