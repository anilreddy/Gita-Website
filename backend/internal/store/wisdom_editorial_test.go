package store

import (
	"testing"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func validWisdomTopicDraft() content.EditorialDraftInput {
	sourceID := int64(1)
	revisionID := int64(7)
	return content.EditorialDraftInput{
		ContentType:      content.ContentTypeWisdomTopic,
		TopicSlug:        "controlling-the-mind",
		Language:         "en",
		SourceID:         &sourceID,
		LicenseReference: "Approved editorial license",
		AuthorName:       "Editorial author",
		Payload: content.EditorialPayload{
			WisdomTitle:        "A reviewed title",
			WisdomSummary:      "A short summary.",
			WisdomBody:         "A clearly attributed interpretation.",
			WisdomSafetyNote:   "Reflection is not medical care.",
			InterpretationType: "practical_interpretation",
			WisdomReferences: []content.WisdomReferenceDraft{{
				Chapter: 2, Verse: 47, CanonicalRevisionID: &revisionID,
				MappingRationale: "A human reviewer must verify this exact mapping.",
			}},
		},
	}
}

func TestValidateEditorialDraftAcceptsExplicitWisdomMapping(t *testing.T) {
	if err := validateEditorialDraft(validWisdomTopicDraft()); err != nil {
		t.Fatalf("valid wisdom draft rejected: %v", err)
	}
}

func TestValidateEditorialDraftRequiresTraceableWisdomMapping(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(*content.EditorialDraftInput)
	}{
		{
			name: "missing mapping",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.WisdomReferences = nil
			},
		},
		{
			name: "invalid reference range",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.WisdomReferences[0].Chapter = 19
			},
		},
		{
			name: "missing rationale",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.WisdomReferences[0].MappingRationale = "  "
			},
		},
		{
			name: "duplicate reference",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.WisdomReferences = append(input.Payload.WisdomReferences, input.Payload.WisdomReferences[0])
			},
		},
		{
			name: "missing safety note",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.WisdomSafetyNote = ""
			},
		},
		{
			name: "unsupported interpretation kind",
			mutate: func(input *content.EditorialDraftInput) {
				input.Payload.InterpretationType = "scripture"
			},
		},
	}

	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			input := validWisdomTopicDraft()
			testCase.mutate(&input)
			if err := validateEditorialDraft(input); err == nil {
				t.Fatal("invalid wisdom draft was accepted")
			}
		})
	}
}

func TestValidateEditorialDraftRequiresLocalizedCategoryCopy(t *testing.T) {
	sourceID := int64(1)
	input := content.EditorialDraftInput{
		ContentType:      content.ContentTypeWisdomCategory,
		CategorySlug:     "mind-and-attention",
		Language:         "te",
		SourceID:         &sourceID,
		LicenseReference: "Approved editorial license",
		AuthorName:       "Editorial author",
		Payload:          content.EditorialPayload{WisdomTitle: "స్థానిక శీర్షిక", WisdomSummary: "స్థానిక వివరణ"},
	}
	if err := validateEditorialDraft(input); err != nil {
		t.Fatalf("valid localized category draft rejected: %v", err)
	}
	input.Payload.WisdomSummary = " "
	if err := validateEditorialDraft(input); err == nil {
		t.Fatal("category without localized description was accepted")
	}
}

func TestWisdomEditorialVersionKeyUsesTaxonomyTargetAndLocale(t *testing.T) {
	first := validWisdomTopicDraft()
	second := first
	second.TopicSlug = "discipline"
	third := first
	third.Language = "te"
	if editorialKeyForInput(first) == editorialKeyForInput(second) {
		t.Fatal("different topic targets share a version lock key")
	}
	if editorialKeyForInput(first) == editorialKeyForInput(third) {
		t.Fatal("different locales share a version lock key")
	}
}

func TestWisdomSourceKindsAreEditorialAndCommentaryOnly(t *testing.T) {
	if !validEditorialSourceKind(content.ContentTypeWisdomCategory, "editorial") {
		t.Fatal("editorial source should be valid for category content")
	}
	if validEditorialSourceKind(content.ContentTypeWisdomCategory, "scripture") {
		t.Fatal("scripture source should not be used as category commentary")
	}
	if !validEditorialSourceKind(content.ContentTypeWisdomTopic, "commentary") {
		t.Fatal("commentary source should be valid for topic content")
	}
	if validEditorialSourceKind(content.ContentTypeWisdomTopic, "translation") {
		t.Fatal("translation source should not be used for topic interpretation")
	}
}
