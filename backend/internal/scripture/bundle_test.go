package scripture

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

func testBundle() Bundle {
	bundle := Bundle{
		SchemaVersion: BundleSchemaVersion,
		Source: SourceMetadata{
			Slug: "test-source", Title: "Non-scriptural validation fixture", URL: "https://example.org/source",
			Publisher: "Test publisher", Authors: []string{"Test author"}, Citation: "Test citation",
			License: "Test license", LicenseURL: "https://example.org/license",
			Attribution: "Test attribution", RightsEvidence: "Test evidence record",
		},
		Edition: EditionMetadata{
			Slug: "test-edition", Title: "Non-scriptural validation fixture",
			EditionStatement: "Test edition statement", Publisher: "Test publisher",
			PublicationYear: 2000, Reference: "Test reference", ReferenceURL: "https://example.org/edition",
			SourceRevision: "test-revision", TextualBasis: "Test textual basis",
			NumberingConvention: "Test reference convention", TransliterationScheme: "IAST",
		},
		Verification: Verification{
			Method: "Non-scriptural structural test only", ClaimedVerifier: "Fixture author",
			ClaimedVerifiedAt: "2026-01-01T00:00:00Z", EvidenceReference: "test-only; not a verification claim",
		},
		Verses: make([]VerseRecord, 0, 700),
	}
	for chapter := 1; chapter <= 18; chapter++ {
		for verse := 1; verse <= CanonicalVerseCounts[chapter]; verse++ {
			bundle.Verses = append(bundle.Verses, VerseRecord{
				Chapter: chapter, Verse: verse,
				Devanagari: "अ",
				Roman:      "a",
			})
		}
	}
	return bundle
}

func TestValidateFullReferenceSet(t *testing.T) {
	report := Validate(testBundle())
	if !report.Valid {
		t.Fatalf("test fixture did not validate: %+v", report)
	}
	if report.ExpectedReferences != 700 || report.ReceivedRecords != 700 || report.UniqueReferences != 700 {
		t.Fatalf("unexpected totals: %+v", report)
	}
	if len(report.ChapterCoverage) != 18 {
		t.Fatalf("chapter coverage length = %d, want 18", len(report.ChapterCoverage))
	}
	if report.ChapterCoverage[12].Chapter != 13 || report.ChapterCoverage[12].Expected != 34 {
		t.Fatalf("chapter 13 numbering was not represented as 34 canonical references: %+v", report.ChapterCoverage[12])
	}
}

func TestValidateRejectsGapsDuplicatesAndMalformedText(t *testing.T) {
	bundle := testBundle()
	bundle.Verses = append(bundle.Verses[1:], bundle.Verses[1])
	bundle.Verses[0].Roman = "क"
	bundle.Verses[1].Roman = "a\u0304" // decomposed macron: rejected, not silently normalized.

	report := Validate(bundle)
	if report.Valid {
		t.Fatal("invalid dataset was accepted")
	}
	if len(report.MissingReferences) != 1 || report.MissingReferences[0] != (Reference{Chapter: 1, Verse: 1}) {
		t.Fatalf("missing references = %+v, want only 1.1", report.MissingReferences)
	}
	if len(report.DuplicateReferences) != 1 || report.DuplicateReferences[0] != (Reference{Chapter: 1, Verse: 2}) {
		t.Fatalf("duplicate references = %+v, want only 1.2", report.DuplicateReferences)
	}
	if len(report.InvalidRoman) == 0 || len(report.NonNFCText) == 0 {
		t.Fatalf("text validation did not report malformed Roman/NFC input: %+v", report)
	}
}

func TestValidateRejectsMixedScriptsAndNonIASTLetters(t *testing.T) {
	bundle := testBundle()
	bundle.Verses[0].Devanagari = "अEnglish"
	bundle.Verses[1].Roman = "राम"

	report := Validate(bundle)
	if report.Valid {
		t.Fatal("bundle with mixed-script Sanskrit and Devanagari in the Roman field was accepted")
	}
	if len(report.InvalidDevanagari) != 1 || report.InvalidDevanagari[0] != (Reference{Chapter: 1, Verse: 1}) {
		t.Fatalf("invalid Devanagari references = %+v", report.InvalidDevanagari)
	}
	if len(report.InvalidRoman) != 1 || report.InvalidRoman[0] != (Reference{Chapter: 1, Verse: 2}) {
		t.Fatalf("invalid IAST references = %+v", report.InvalidRoman)
	}
}

func TestValidateRejectsUnclearMetadataAndUnsupportedScheme(t *testing.T) {
	bundle := testBundle()
	bundle.Source.License = ""
	bundle.Source.URL = "http://example.org/source"
	bundle.Edition.TransliterationScheme = "IAST-like"
	bundle.Verification.ClaimedVerifiedAt = "yesterday"

	report := Validate(bundle)
	if report.Valid {
		t.Fatal("bundle with incomplete provenance was accepted")
	}
	joined := strings.Join(report.Errors, "\n")
	for _, expected := range []string{"source.url must be an absolute HTTPS URL", "source.license is required", "edition.transliterationScheme must identify IAST explicitly", "verification.claimedVerifiedAt must be RFC3339"} {
		if !strings.Contains(joined, expected) {
			t.Errorf("error report %q does not include %q", joined, expected)
		}
	}
}

func TestDecodeRejectsUnknownFieldsAndTrailingValues(t *testing.T) {
	bundle := testBundle()
	encoded, err := json.Marshal(bundle)
	if err != nil {
		t.Fatal(err)
	}
	unknown := strings.TrimSuffix(string(encoded), "}") + `,"translation":"must-not-be-imported"}`
	if _, err := DecodeBundle(strings.NewReader(unknown)); err == nil {
		t.Fatal("unknown field was silently accepted")
	}
	if _, err := DecodeBundle(strings.NewReader(string(encoded) + ` {}`)); err == nil {
		t.Fatal("trailing JSON value was silently accepted")
	}
	if _, err := DecodeBundle(strings.NewReader(`{"schemaVersion":1,"schemaVersion":1}`)); err == nil {
		t.Fatal("duplicate JSON object keys were silently accepted")
	}
}

func TestDecodeRejectsOversizedBundle(t *testing.T) {
	if _, err := DecodeBundle(bytes.NewReader(bytes.Repeat([]byte{' '}, MaximumBundleBytes+1))); err == nil {
		t.Fatal("oversized bundle was accepted")
	}
}

func TestBundleSHA256IsStable(t *testing.T) {
	bundle := testBundle()
	first, err := BundleSHA256(bundle)
	if err != nil {
		t.Fatal(err)
	}
	second, err := BundleSHA256(bundle)
	if err != nil {
		t.Fatal(err)
	}
	if first != second || !sha256Pattern.MatchString(first) {
		t.Fatalf("bundle digest is unstable or malformed: %q != %q", first, second)
	}
}
