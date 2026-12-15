package draftintake

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var canonicalCounts = [...]int{0,47,72,43,42,29,47,30,28,34,42,55,20,34,27,20,24,28,78}
var expectedLanguages = map[string]bool{"en":true,"te":true,"hi":true}

type Bundle struct {
	SchemaVersion int `json:"schemaVersion"`
	TranslationMethod string `json:"translationMethod"`
	GeneratedAt time.Time `json:"generatedAt"`
	SourceBundleSHA256 string `json:"sourceBundleSha256,omitempty"`
	Source Source `json:"source"`
	Languages []Language `json:"languages"`
	Records []Record `json:"records"`
}
type Source struct {
	EditionTitle string `json:"editionTitle"`
	URL string `json:"sourceUrl"`
	Revision string `json:"sourceRevision"`
	License string `json:"sourceLicense"`
	Attribution string `json:"sourceAttribution"`
	RightsStatus string `json:"rightsReviewStatus"`
}
type Language struct { Code string `json:"code"`; Name string `json:"name,omitempty"`; NativeName string `json:"nativeName,omitempty"`; Method string `json:"translationMethod"` }
type Record struct {
	Chapter int `json:"chapter"`
	Verse int `json:"verse"`
	Language string `json:"language"`
	Text string `json:"text"`
	ContentOrigin string `json:"contentOrigin"`
	WorkflowStatus string `json:"workflowStatus"`
	ReviewStatus string `json:"reviewStatus"`
	IsAIAssisted bool `json:"isAiAssisted"`
	Reviewer *string `json:"reviewer"`
	ReviewedAt *time.Time `json:"reviewedAt"`
	SourceSanskrit string `json:"sourceSanskrit"`
	SourceIAST string `json:"sourceIast"`
	SourceReference string `json:"sourceReference"`
	GenerationModel string `json:"generationModel"`
	PromptVersion string `json:"promptVersion"`
	GeneratedAt time.Time `json:"generatedAt"`
}
type Result struct { BatchID int64 `json:"batchId"`; BundleSHA256 string `json:"bundleSha256"`; RecordsInserted int `json:"recordsInserted"`; DuplicateImport bool `json:"duplicateImport"`; Status string `json:"status"` }

func Read(path string) (Bundle, string, error) {
	f, err := os.Open(path); if err != nil { return Bundle{},"",err }; defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, 8<<20+1)); if err != nil { return Bundle{},"",err }
	if len(data)>8<<20 { return Bundle{},"",errors.New("translation bundle exceeds 8 MiB") }
	dec:=json.NewDecoder(strings.NewReader(string(data))); dec.DisallowUnknownFields()
	var b Bundle; if err:=dec.Decode(&b); err!=nil{return b,"",fmt.Errorf("decode translation bundle: %w",err)}
	if dec.Decode(new(any))!=io.EOF{return b,"",errors.New("translation bundle contains trailing JSON")}
	sum:=sha256.Sum256(data); return b,hex.EncodeToString(sum[:]),nil
}

func Validate(b Bundle) error {
	if b.SchemaVersion!=1 || b.TranslationMethod!="original_ai_assisted_draft" { return errors.New("unsupported schema or translation method") }
	if b.Source.RightsStatus!="pending" { return errors.New("only rights-pending source bundles may enter private draft intake; approved/blocked states require separate handling") }
	for name,value:=range map[string]string{"editionTitle":b.Source.EditionTitle,"sourceRevision":b.Source.Revision,"sourceLicense":b.Source.License,"sourceAttribution":b.Source.Attribution} { if strings.TrimSpace(value)=="" { return fmt.Errorf("source.%s is required",name) } }
	if !strings.HasPrefix(b.Source.URL,"https://") { return errors.New("sourceUrl must use HTTPS") }
	if b.GeneratedAt.IsZero() { return errors.New("generatedAt is required") }
	if b.SourceBundleSHA256 != "" && (len(b.SourceBundleSHA256) != 64 || strings.Trim(b.SourceBundleSHA256, "0123456789abcdef") != "") { return errors.New("sourceBundleSha256 must be a lowercase SHA-256 hex digest") }
	if len(b.Languages)!=3 { return errors.New("bundle must declare exactly en, te and hi") }
	langs:=map[string]bool{}
	for _,l:=range b.Languages { if !expectedLanguages[l.Code] || l.Method!="original_ai_assisted_draft" || langs[l.Code] { return fmt.Errorf("invalid or duplicate language metadata: %q",l.Code) }; langs[l.Code]=true }
	for code:=range expectedLanguages { if !langs[code] { return fmt.Errorf("missing language metadata: %s",code) } }
	if len(b.Records)!=2100 { return fmt.Errorf("expected 2,100 records, got %d",len(b.Records)) }
	seen:=make(map[string]bool,2100); counts:=map[string]int{}
	for i,r:=range b.Records {
		if !expectedLanguages[r.Language] { return fmt.Errorf("record %d: unsupported language %q",i+1,r.Language) }
		if r.Chapter<1 || r.Chapter>18 || r.Verse<1 || r.Verse>canonicalCounts[r.Chapter] { return fmt.Errorf("record %d: invalid canonical reference %d.%d",i+1,r.Chapter,r.Verse) }
		key:=fmt.Sprintf("%s:%d:%d",r.Language,r.Chapter,r.Verse); if seen[key] { return fmt.Errorf("duplicate record %s",key) }; seen[key]=true; counts[r.Language]++
		if strings.TrimSpace(r.Text)=="" || strings.TrimSpace(r.SourceSanskrit)=="" || strings.TrimSpace(r.SourceIAST)=="" || strings.TrimSpace(r.SourceReference)=="" || strings.TrimSpace(r.GenerationModel)=="" || strings.TrimSpace(r.PromptVersion)=="" { return fmt.Errorf("record %s has missing text or provenance",key) }
		if r.ContentOrigin!="original_ai_assisted_draft" || r.WorkflowStatus!="draft" || r.ReviewStatus!="pending" || !r.IsAIAssisted || r.Reviewer!=nil || r.ReviewedAt!=nil { return fmt.Errorf("record %s is not an untouched AI-assisted pending draft",key) }
		if r.GeneratedAt.IsZero() { return fmt.Errorf("record %s has no generation timestamp",key) }
	}
	for code:=range expectedLanguages { if counts[code]!=700 { return fmt.Errorf("language %s must have 700 records, got %d",code,counts[code]) } }
	return nil
}

func Stage(ctx context.Context,pool *pgxpool.Pool,b Bundle,hash,actor string)(Result,error) {
	if err:=Validate(b);err!=nil{return Result{},err}; if strings.TrimSpace(actor)=="" {return Result{},errors.New("actor is required")}
	tx,err:=pool.BeginTx(ctx,pgx.TxOptions{}); if err!=nil{return Result{},err}; defer tx.Rollback(ctx)
	var existing int64
	err=tx.QueryRow(ctx,`SELECT batch_id FROM translation_draft_import_batches WHERE bundle_sha256=$1 FOR UPDATE`,hash).Scan(&existing)
	if err==nil {
		_,err=tx.Exec(ctx,`INSERT INTO translation_draft_intake_audit(batch_id,action,actor,details) VALUES($1,'duplicate_import_skipped',$2,'{"recordsInserted":0}'::jsonb)`,existing,actor)
		if err!=nil{return Result{},err}; if err=tx.Commit(ctx);err!=nil{return Result{},err}
		return Result{BatchID:existing,BundleSHA256:hash,DuplicateImport:true,Status:"staged"},nil
	}
	if !errors.Is(err,pgx.ErrNoRows){return Result{},err}
	var batchID int64
	err=tx.QueryRow(ctx,`INSERT INTO translation_draft_import_batches(bundle_sha256,schema_version,translation_method,source_edition_title,source_url,source_revision,source_license,source_attribution,rights_review_status,generated_at,record_count,created_by)
	VALUES($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,2100,$10) RETURNING batch_id`,
		hash,b.SchemaVersion,b.TranslationMethod,b.Source.EditionTitle,b.Source.URL,b.Source.Revision,b.Source.License,b.Source.Attribution,b.GeneratedAt,actor).Scan(&batchID)
	if err!=nil{return Result{},err}
	inserted:=0
	for _,r:=range b.Records {
		var exists bool
		if err=tx.QueryRow(ctx,`SELECT EXISTS(SELECT 1 FROM verses WHERE chapter_number=$1 AND verse_number=$2)`,r.Chapter,r.Verse).Scan(&exists);err!=nil{return Result{},err}
		if !exists{return Result{},fmt.Errorf("canonical Sanskrit reference %d.%d is absent from the database",r.Chapter,r.Verse)}
		_,err=tx.Exec(ctx,`INSERT INTO translation_draft_intake_records(batch_id,chapter_number,verse_number,language_code,draft_text,source_reference,source_sanskrit,source_iast,generation_model,prompt_version,generated_at,content_origin)
		VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'original_ai_assisted_draft')`,batchID,r.Chapter,r.Verse,r.Language,r.Text,r.SourceReference,r.SourceSanskrit,r.SourceIAST,r.GenerationModel,r.PromptVersion,r.GeneratedAt)
		if err!=nil{return Result{},fmt.Errorf("stage %s %d.%d: %w",r.Language,r.Chapter,r.Verse,err)}; inserted++
	}
	_,err=tx.Exec(ctx,`INSERT INTO translation_draft_intake_audit(batch_id,action,actor,details) VALUES($1,'staged',$2,jsonb_build_object('recordsInserted',$3,'rightsReviewStatus','pending','workflowStatus','draft'))`,batchID,actor,inserted)
	if err!=nil{return Result{},err}; if err=tx.Commit(ctx);err!=nil{return Result{},err}
	return Result{BatchID:batchID,BundleSHA256:hash,RecordsInserted:inserted,Status:"staged"},nil
}
