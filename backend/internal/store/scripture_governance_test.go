package store

import (
	"testing"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func TestValidateScriptureSourceInputRequiresProvenanceAndHTTPS(t *testing.T) {
	valid := content.ScriptureSourceInput{
		Slug:"sanskrit-wikisource", Title:"Bhagavad Gita transcription",
		URL:"https://sa.wikisource.org/wiki/Bhagavad_Gita", Publisher:"Sanskrit Wikisource",
		Citation:"Bhagavad Gita, pinned page revision", License:"CC BY-SA 4.0",
		Attribution:"Sanskrit Wikisource contributors", RightsEvidence:"Pinned page license statement",
	}
	if err:=validateSourceInput(valid);err!=nil{t.Fatalf("valid source rejected: %v",err)}
	invalid:=valid;invalid.URL="http://example.org/source"
	if err:=validateSourceInput(invalid);err==nil{t.Fatal("expected non-HTTPS source URL to fail")}
	invalid=valid;invalid.RightsEvidence=" "
	if err:=validateSourceInput(invalid);err==nil{t.Fatal("expected missing rights evidence to fail")}
}

func TestValidateScriptureEditionInputRequiresPinnedEvidence(t *testing.T) {
	valid:=content.ScriptureEditionInput{
		SourceID:1,Slug:"gita-edition-r1",Title:"Bhagavad Gita",
		EditionStatement:"Pinned digital transcription",Publisher:"Sanskrit Wikisource",
		Reference:"Page revision 407843",ReferenceURL:stringPointer("https://sa.wikisource.org/w/index.php?title=Bhagavad_Gita&oldid=407843"),
		SourceRevision:"407843",TextualBasis:"Pinned source transcription",
		NumberingConvention:"Canonical 700-reference map; Chapter 13 exception unresolved",
		TransliterationScheme:"IAST",
	}
	if err:=validateEditionInput(valid);err!=nil{t.Fatalf("valid edition rejected: %v",err)}
	invalid:=valid;invalid.SourceRevision=""
	if err:=validateEditionInput(invalid);err==nil{t.Fatal("expected missing pinned revision to fail")}
	invalid=valid;invalid.TransliterationScheme="ISO"
	if err:=validateEditionInput(invalid);err==nil{t.Fatal("expected unsupported transliteration scheme to fail")}
}

func stringPointer(value string)*string{return &value}
