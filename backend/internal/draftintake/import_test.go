package draftintake

import (
 "strings"
 "testing"
 "time"
)

func validBundle() Bundle {
 b:=Bundle{SchemaVersion:1,TranslationMethod:"original_ai_assisted_draft",GeneratedAt:time.Date(2026,12,15,0,0,0,0,time.UTC),
 Source:Source{EditionTitle:"Test edition",URL:"https://example.org/gita",Revision:"rev-1",License:"CC BY-SA 4.0",Attribution:"Test attribution",RightsStatus:"pending"},
 Languages:[]Language{{Code:"en",Method:"original_ai_assisted_draft"},{Code:"te",Method:"original_ai_assisted_draft"},{Code:"hi",Method:"original_ai_assisted_draft"}}}
 for lang:=range expectedLanguages { for ch:=1;ch<=18;ch++ { for v:=1;v<=canonicalCounts[ch];v++ {
 b.Records=append(b.Records,Record{Chapter:ch,Verse:v,Language:lang,Text:"Draft",ContentOrigin:"original_ai_assisted_draft",WorkflowStatus:"draft",ReviewStatus:"pending",IsAIAssisted:true,SourceSanskrit:"संस्कृत",SourceIAST:"sanskrit",SourceReference:"1.1",GenerationModel:"test-model",PromptVersion:"test-v1",GeneratedAt:b.GeneratedAt})
 }}}
 return b
}
func TestValidateAcceptsCompletePendingBundle(t *testing.T) { if err:=Validate(validBundle());err!=nil{t.Fatalf("valid bundle rejected: %v",err)} }
func TestValidateRejectsRightsNotPending(t *testing.T) { b:=validBundle();b.Source.RightsStatus="approved";if err:=Validate(b);err==nil||!strings.Contains(err.Error(),"only rights-pending"){t.Fatalf("expected rights gate, got %v",err)} }
func TestValidateRejectsIncompleteLanguage(t *testing.T) { b:=validBundle();b.Records=b.Records[:len(b.Records)-1];if err:=Validate(b);err==nil{t.Fatal("expected incomplete bundle rejection")} }
func TestValidateRejectsApprovedRecord(t *testing.T) { b:=validBundle();b.Records[0].ReviewStatus="approved";if err:=Validate(b);err==nil{t.Fatal("expected approved record rejection")} }
func TestValidateRejectsDuplicateReference(t *testing.T) { b:=validBundle();b.Records[1].Chapter=b.Records[0].Chapter;b.Records[1].Verse=b.Records[0].Verse;b.Records[1].Language=b.Records[0].Language;if err:=Validate(b);err==nil{t.Fatal("expected duplicate reference rejection")} }
