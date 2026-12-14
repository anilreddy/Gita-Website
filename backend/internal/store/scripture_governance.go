package store

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func validHTTPS(raw string) bool {
	parsed, err := url.ParseRequestURI(strings.TrimSpace(raw))
	return err == nil && parsed.Scheme == "https" && parsed.Host != ""
}

func validateSourceInput(input content.ScriptureSourceInput) error {
	for name, value := range map[string]string{
		"slug": input.Slug, "title": input.Title, "publisher": input.Publisher,
		"citation": input.Citation, "license": input.License,
		"attribution": input.Attribution, "rights evidence": input.RightsEvidence,
	} {
		if strings.TrimSpace(value) == "" {
			return fmt.Errorf("%s is required", name)
		}
	}
	if !validHTTPS(input.URL) {
		return errors.New("source URL must be HTTPS")
	}
	if input.LicenseURL != nil && !validHTTPS(*input.LicenseURL) {
		return errors.New("license URL must be HTTPS")
	}
	return nil
}

func validateEditionInput(input content.ScriptureEditionInput) error {
	if input.SourceID < 1 {
		return errors.New("a registered source is required")
	}
	for name, value := range map[string]string{
		"slug": input.Slug, "title": input.Title, "edition statement": input.EditionStatement,
		"publisher": input.Publisher, "reference": input.Reference,
		"source revision": input.SourceRevision, "textual basis": input.TextualBasis,
		"numbering convention": input.NumberingConvention,
	} {
		if strings.TrimSpace(value) == "" {
			return fmt.Errorf("%s is required", name)
		}
	}
	if input.TransliterationScheme != "IAST" {
		return errors.New("transliteration scheme must be IAST")
	}
	if input.ReferenceURL != nil && !validHTTPS(*input.ReferenceURL) {
		return errors.New("edition reference URL must be HTTPS")
	}
	if input.PublicationYear != nil && (*input.PublicationYear < 1 || *input.PublicationYear > 3000) {
		return errors.New("publication year must be between 1 and 3000")
	}
	return nil
}

func canRegisterScripture(identity content.EditorialIdentity) bool {
	return identity.HasRole(content.RoleWriter) || identity.HasRole(content.RoleScripturalReviewer)
}

func canReviewScripture(identity content.EditorialIdentity) bool {
	return identity.HasRole(content.RoleScripturalReviewer)
}

func (p *Postgres) ListScriptureSources(ctx context.Context, identity content.EditorialIdentity, status string) ([]content.ScriptureSourceRecord, error) {
	if len(identity.Roles) == 0 {
		return nil, errors.New("authenticated editorial identity is required")
	}
	if err := p.validateGovernanceIdentity(ctx, identity); err != nil {
		return nil, err
	}
	rows, err := p.pool.Query(ctx, `
		SELECT source_id, slug, title, source_url, publisher, authors, citation,
		       license_name, license_url, attribution_text, rights_evidence, rights_status::text,
		       created_by, created_at, rights_reviewed_by, rights_reviewed_at, rights_review_note
		FROM scripture_sources
		WHERE ($1::text = '' OR rights_status::text = $1)
		ORDER BY created_at DESC, source_id DESC`, status)
	if err != nil {
		return nil, fmt.Errorf("list scripture sources: %w", err)
	}
	defer rows.Close()
	items := make([]content.ScriptureSourceRecord, 0)
	for rows.Next() {
		var item content.ScriptureSourceRecord
		var licenseURL, reviewer, reviewNote pgtype.Text
		var reviewedAt pgtype.Timestamptz
		if err := rows.Scan(&item.ID, &item.Slug, &item.Title, &item.URL, &item.Publisher,
			&item.Authors, &item.Citation, &item.License, &licenseURL, &item.Attribution,
			&item.RightsEvidence, &item.RightsStatus, &item.CreatedBy, &item.CreatedAt,
			&reviewer, &reviewedAt, &reviewNote); err != nil {
			return nil, fmt.Errorf("scan scripture source: %w", err)
		}
		if licenseURL.Valid { item.LicenseURL = &licenseURL.String }
		if reviewer.Valid { item.RightsReviewedBy = reviewer.String }
		if reviewedAt.Valid { item.RightsReviewedAt = &reviewedAt.Time }
		if reviewNote.Valid { item.RightsReviewNote = reviewNote.String }
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *Postgres) RegisterScriptureSource(ctx context.Context, identity content.EditorialIdentity, input content.ScriptureSourceInput) (content.ScriptureSourceRecord, error) {
	if !canRegisterScripture(identity) { return content.ScriptureSourceRecord{}, errors.New("writer or scriptural reviewer role required") }
	if err := validateSourceInput(input); err != nil { return content.ScriptureSourceRecord{}, err }
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil { return content.ScriptureSourceRecord{}, err }
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil { return content.ScriptureSourceRecord{}, err }
	var item content.ScriptureSourceRecord
	var licenseURL pgtype.Text
	err = tx.QueryRow(ctx, `
		INSERT INTO scripture_sources (slug, title, source_url, publisher, authors, citation,
		  license_name, license_url, attribution_text, rights_evidence, rights_status, created_by)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11)
		RETURNING source_id, slug, title, source_url, publisher, authors, citation,
		  license_name, license_url, attribution_text, rights_evidence, rights_status::text,
		  created_by, created_at`,
		strings.TrimSpace(input.Slug), strings.TrimSpace(input.Title), strings.TrimSpace(input.URL),
		strings.TrimSpace(input.Publisher), input.Authors, strings.TrimSpace(input.Citation),
		strings.TrimSpace(input.License), input.LicenseURL, strings.TrimSpace(input.Attribution),
		strings.TrimSpace(input.RightsEvidence), identity.ID,
	).Scan(&item.ID, &item.Slug, &item.Title, &item.URL, &item.Publisher, &item.Authors,
		&item.Citation, &item.License, &licenseURL, &item.Attribution, &item.RightsEvidence,
		&item.RightsStatus, &item.CreatedBy, &item.CreatedAt)
	if err != nil { return content.ScriptureSourceRecord{}, fmt.Errorf("register scripture source: %w", err) }
	if licenseURL.Valid { item.LicenseURL = &licenseURL.String }
	if err := tx.Commit(ctx); err != nil { return content.ScriptureSourceRecord{}, err }
	return item, nil
}

func (p *Postgres) ReviewScriptureSourceRights(ctx context.Context, identity content.EditorialIdentity, id int64, input content.ScriptureRightsReviewInput) (content.ScriptureSourceRecord, error) {
	if !canReviewScripture(identity) { return content.ScriptureSourceRecord{}, errors.New("scriptural reviewer role required") }
	if id < 1 || (input.Decision != "approved" && input.Decision != "rejected") ||
		strings.TrimSpace(input.Rationale) == "" || strings.TrimSpace(input.EvidenceReference) == "" {
		return content.ScriptureSourceRecord{}, errors.New("rights decision requires approved or rejected, a rationale, and an evidence reference")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil { return content.ScriptureSourceRecord{}, err }
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil { return content.ScriptureSourceRecord{}, err }
	var createdBy, previous string
	err = tx.QueryRow(ctx, `SELECT created_by, rights_status::text FROM scripture_sources WHERE source_id=$1 FOR UPDATE`, id).Scan(&createdBy, &previous)
	if errors.Is(err, pgx.ErrNoRows) { return content.ScriptureSourceRecord{}, content.ErrNotFound }
	if err != nil { return content.ScriptureSourceRecord{}, err }
	if createdBy == identity.ID { return content.ScriptureSourceRecord{}, errors.New("source registrant cannot review their own rights record") }
	if previous != "pending" { return content.ScriptureSourceRecord{}, errors.New("source rights have already received a decision; register a new source record for changed evidence") }
	note := strings.TrimSpace(input.Rationale) + " Evidence reference: " + strings.TrimSpace(input.EvidenceReference)
	_, err = tx.Exec(ctx, `UPDATE scripture_sources SET rights_status=$2::rights_review_status,
		rights_reviewed_by=$3, rights_reviewed_at=now(), rights_review_note=$4 WHERE source_id=$1`,
		id, input.Decision, identity.ID, note)
	if err != nil { return content.ScriptureSourceRecord{}, fmt.Errorf("record source rights decision: %w", err) }
	item, err := loadScriptureSource(ctx, tx, id)
	if err != nil { return content.ScriptureSourceRecord{}, err }
	if err := tx.Commit(ctx); err != nil { return content.ScriptureSourceRecord{}, err }
	return item, nil
}

func loadScriptureSource(ctx context.Context, tx pgx.Tx, id int64) (content.ScriptureSourceRecord, error) {
	var item content.ScriptureSourceRecord
	var licenseURL, reviewer, reviewNote pgtype.Text
	var reviewedAt pgtype.Timestamptz
	err := tx.QueryRow(ctx, `SELECT source_id,slug,title,source_url,publisher,authors,citation,license_name,
		license_url,attribution_text,rights_evidence,rights_status::text,created_by,created_at,
		rights_reviewed_by,rights_reviewed_at,rights_review_note FROM scripture_sources WHERE source_id=$1`, id).
		Scan(&item.ID,&item.Slug,&item.Title,&item.URL,&item.Publisher,&item.Authors,&item.Citation,&item.License,
			&licenseURL,&item.Attribution,&item.RightsEvidence,&item.RightsStatus,&item.CreatedBy,&item.CreatedAt,
			&reviewer,&reviewedAt,&reviewNote)
	if errors.Is(err, pgx.ErrNoRows) { return item, content.ErrNotFound }
	if err != nil { return item, err }
	if licenseURL.Valid { item.LicenseURL=&licenseURL.String }
	if reviewer.Valid { item.RightsReviewedBy=reviewer.String }
	if reviewedAt.Valid { item.RightsReviewedAt=&reviewedAt.Time }
	if reviewNote.Valid { item.RightsReviewNote=reviewNote.String }
	return item,nil
}

func (p *Postgres) ListScriptureEditions(ctx context.Context, identity content.EditorialIdentity, status string) ([]content.ScriptureEditionRecord, error) {
	if len(identity.Roles)==0 { return nil, errors.New("authenticated editorial identity is required") }
	if err:=p.validateGovernanceIdentity(ctx,identity); err!=nil { return nil,err }
	rows,err:=p.pool.Query(ctx,`
		SELECT edition_id,source_id,slug,title,edition_statement,publisher,publication_year,
		  reference,reference_url,source_revision,textual_basis,numbering_convention,transliteration_scheme,
		  verification_status::text,created_by,created_at,verified_by,verified_at,verification_method,verification_evidence
		FROM scripture_editions WHERE ($1::text='' OR verification_status::text=$1)
		ORDER BY created_at DESC,edition_id DESC`,status)
	if err!=nil{return nil,fmt.Errorf("list scripture editions: %w",err)}
	defer rows.Close()
	items:=make([]content.ScriptureEditionRecord,0)
	for rows.Next(){
		item,err:=scanScriptureEdition(rows)
		if err!=nil{return nil,err}
		items=append(items,item)
	}
	return items,rows.Err()
}

func scanScriptureEdition(row pgx.Row)(content.ScriptureEditionRecord,error){
	var item content.ScriptureEditionRecord
	var year pgtype.Int2
	var refURL,reviewer,method,evidence pgtype.Text
	var verifiedAt pgtype.Timestamptz
	err:=row.Scan(&item.ID,&item.SourceID,&item.Slug,&item.Title,&item.EditionStatement,&item.Publisher,
		&year,&item.Reference,&refURL,&item.SourceRevision,&item.TextualBasis,&item.NumberingConvention,
		&item.TransliterationScheme,&item.VerificationStatus,&item.CreatedBy,&item.CreatedAt,
		&reviewer,&verifiedAt,&method,&evidence)
	if err!=nil{return item,err}
	if year.Valid{v:=int(year.Int16);item.PublicationYear=&v}
	if refURL.Valid{item.ReferenceURL=&refURL.String}
	if reviewer.Valid{item.VerifiedBy=reviewer.String}
	if verifiedAt.Valid{item.VerifiedAt=&verifiedAt.Time}
	if method.Valid{item.VerificationMethod=method.String}
	if evidence.Valid{item.VerificationEvidence=evidence.String}
	return item,nil
}

func (p *Postgres) RegisterScriptureEdition(ctx context.Context, identity content.EditorialIdentity, input content.ScriptureEditionInput)(content.ScriptureEditionRecord,error){
	if !canRegisterScripture(identity){return content.ScriptureEditionRecord{},errors.New("writer or scriptural reviewer role required")}
	if err:=validateEditionInput(input);err!=nil{return content.ScriptureEditionRecord{},err}
	tx,err:=p.pool.BeginTx(ctx,pgx.TxOptions{});if err!=nil{return content.ScriptureEditionRecord{},err};defer tx.Rollback(ctx)
	if err:=p.editorialIdentityTx(ctx,tx,identity);err!=nil{return content.ScriptureEditionRecord{},err}
	var rights string
	err=tx.QueryRow(ctx,`SELECT rights_status::text FROM scripture_sources WHERE source_id=$1`,input.SourceID).Scan(&rights)
	if errors.Is(err,pgx.ErrNoRows){return content.ScriptureEditionRecord{},content.ErrNotFound}
	if err!=nil{return content.ScriptureEditionRecord{},err}
	if rights!="approved"{return content.ScriptureEditionRecord{},errors.New("source rights have not been approved")}
	var item content.ScriptureEditionRecord
	var year pgtype.Int2
	var refURL pgtype.Text
	err=tx.QueryRow(ctx,`
		INSERT INTO scripture_editions(source_id,slug,title,edition_statement,publisher,publication_year,
		  reference,reference_url,source_revision,textual_basis,numbering_convention,transliteration_scheme,
		  verification_status,created_by)
		VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending',$13)
		RETURNING edition_id,source_id,slug,title,edition_statement,publisher,publication_year,reference,
		  reference_url,source_revision,textual_basis,numbering_convention,transliteration_scheme,
		  verification_status::text,created_by,created_at`,
		input.SourceID,strings.TrimSpace(input.Slug),strings.TrimSpace(input.Title),strings.TrimSpace(input.EditionStatement),
		strings.TrimSpace(input.Publisher),input.PublicationYear,strings.TrimSpace(input.Reference),input.ReferenceURL,
		strings.TrimSpace(input.SourceRevision),strings.TrimSpace(input.TextualBasis),strings.TrimSpace(input.NumberingConvention),
		input.TransliterationScheme,identity.ID).Scan(&item.ID,&item.SourceID,&item.Slug,&item.Title,&item.EditionStatement,
		&item.Publisher,&year,&item.Reference,&refURL,&item.SourceRevision,&item.TextualBasis,&item.NumberingConvention,
		&item.TransliterationScheme,&item.VerificationStatus,&item.CreatedBy,&item.CreatedAt)
	if err!=nil{return content.ScriptureEditionRecord{},fmt.Errorf("register scripture edition: %w",err)}
	if year.Valid{v:=int(year.Int16);item.PublicationYear=&v};if refURL.Valid{item.ReferenceURL=&refURL.String}
	if err:=tx.Commit(ctx);err!=nil{return content.ScriptureEditionRecord{},err}
	return item,nil
}

func (p *Postgres) ReviewScriptureEdition(ctx context.Context,identity content.EditorialIdentity,id int64,input content.ScriptureEditionReviewInput)(content.ScriptureEditionRecord,error){
	if !canReviewScripture(identity){return content.ScriptureEditionRecord{},errors.New("scriptural reviewer role required")}
	if id<1||(input.Decision!="verified"&&input.Decision!="rejected")||strings.TrimSpace(input.Method)==""||
		strings.TrimSpace(input.EvidenceReference)==""||strings.TrimSpace(input.Rationale)==""{
		return content.ScriptureEditionRecord{},errors.New("edition decision requires verified or rejected, a method, evidence reference, and rationale")
	}
	tx,err:=p.pool.BeginTx(ctx,pgx.TxOptions{});if err!=nil{return content.ScriptureEditionRecord{},err};defer tx.Rollback(ctx)
	if err:=p.editorialIdentityTx(ctx,tx,identity);err!=nil{return content.ScriptureEditionRecord{},err}
	var createdBy,previous,rights string
	err=tx.QueryRow(ctx,`SELECT e.created_by,e.verification_status::text,s.rights_status::text
		FROM scripture_editions e JOIN scripture_sources s ON s.source_id=e.source_id
		WHERE e.edition_id=$1 FOR UPDATE OF e`,id).Scan(&createdBy,&previous,&rights)
	if errors.Is(err,pgx.ErrNoRows){return content.ScriptureEditionRecord{},content.ErrNotFound};if err!=nil{return content.ScriptureEditionRecord{},err}
	if createdBy==identity.ID{return content.ScriptureEditionRecord{},errors.New("edition registrant cannot verify their own edition")}
	if previous!="pending"{return content.ScriptureEditionRecord{},errors.New("edition has already received a verification decision; register a new edition for changed metadata")}
	if input.Decision=="verified"&&rights!="approved"{return content.ScriptureEditionRecord{},errors.New("source rights have not been approved")}
	evidence:=strings.TrimSpace(input.EvidenceReference)+" — "+strings.TrimSpace(input.Rationale)
	_,err=tx.Exec(ctx,`UPDATE scripture_editions SET verification_status=$2::scripture_verification_status,
		verified_by=$3,verified_at=now(),verification_method=$4,verification_evidence=$5 WHERE edition_id=$1`,
		id,input.Decision,identity.ID,strings.TrimSpace(input.Method),evidence)
	if err!=nil{return content.ScriptureEditionRecord{},fmt.Errorf("record edition verification: %w",err)}
	var item content.ScriptureEditionRecord
	var year pgtype.Int2;var refURL,reviewer,method,evidenceValue pgtype.Text;var verifiedAt pgtype.Timestamptz
	err=tx.QueryRow(ctx,`SELECT edition_id,source_id,slug,title,edition_statement,publisher,publication_year,
		reference,reference_url,source_revision,textual_basis,numbering_convention,transliteration_scheme,
		verification_status::text,created_by,created_at,verified_by,verified_at,verification_method,verification_evidence
		FROM scripture_editions WHERE edition_id=$1`,id).Scan(&item.ID,&item.SourceID,&item.Slug,&item.Title,&item.EditionStatement,
		&item.Publisher,&year,&item.Reference,&refURL,&item.SourceRevision,&item.TextualBasis,&item.NumberingConvention,
		&item.TransliterationScheme,&item.VerificationStatus,&item.CreatedBy,&item.CreatedAt,&reviewer,&verifiedAt,&method,&evidenceValue)
	if err!=nil{return content.ScriptureEditionRecord{},err}
	if year.Valid{v:=int(year.Int16);item.PublicationYear=&v};if refURL.Valid{item.ReferenceURL=&refURL.String}
	if reviewer.Valid{item.VerifiedBy=reviewer.String};if verifiedAt.Valid{item.VerifiedAt=&verifiedAt.Time}
	if method.Valid{item.VerificationMethod=method.String};if evidenceValue.Valid{item.VerificationEvidence=evidenceValue.String}
	if err:=tx.Commit(ctx);err!=nil{return content.ScriptureEditionRecord{},err}
	return item,nil
}

func (p *Postgres) validateGovernanceIdentity(ctx context.Context,identity content.EditorialIdentity)error{
	tx,err:=p.pool.BeginTx(ctx,pgx.TxOptions{});if err!=nil{return err};defer tx.Rollback(ctx)
	if err:=p.editorialIdentityTx(ctx,tx,identity);err!=nil{return err}
	return tx.Commit(ctx)
}
