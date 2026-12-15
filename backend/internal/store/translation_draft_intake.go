package store

import (
	"context"
	"fmt"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func (p *Postgres) ListTranslationDraftIntake(ctx context.Context, filter content.TranslationDraftIntakeFilter) (content.TranslationDraftIntakeQueue, error) {
	if filter.Limit < 1 || filter.Limit > 100 {
		filter.Limit = 50
	}
	where := "WHERE record.review_status = 'pending'"
	args := []any{}
	if filter.Language != "" {
		args = append(args, filter.Language)
		where += fmt.Sprintf(" AND record.language_code = $%d", len(args))
	}
	if filter.Chapter > 0 {
		args = append(args, filter.Chapter)
		where += fmt.Sprintf(" AND record.chapter_number = $%d", len(args))
	}
	var total int
	countQuery := "SELECT count(*) FROM translation_draft_intake_records AS record " +
		"JOIN translation_draft_import_batches AS batch ON batch.batch_id = record.batch_id " + where
	if err := p.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return content.TranslationDraftIntakeQueue{}, fmt.Errorf("count private translation intake: %w", err)
	}
	args = append(args, filter.Limit)
	query := `SELECT record.intake_id, record.batch_id, record.chapter_number, record.verse_number,
		record.language_code, record.draft_text, record.source_reference, record.source_sanskrit,
		record.source_iast, record.generation_model, record.prompt_version, record.generated_at,
		record.content_origin, record.workflow_status, record.review_status, record.is_ai_assisted,
		record.reviewer, record.reviewed_at, batch.rights_review_status::text
		FROM translation_draft_intake_records AS record
		JOIN translation_draft_import_batches AS batch ON batch.batch_id = record.batch_id ` + where +
		fmt.Sprintf(" ORDER BY record.chapter_number, record.verse_number, record.language_code LIMIT $%d", len(args))
	rows, err := p.pool.Query(ctx, query, args...)
	if err != nil {
		return content.TranslationDraftIntakeQueue{}, fmt.Errorf("list private translation intake: %w", err)
	}
	defer rows.Close()
	items := make([]content.TranslationDraftIntakeItem, 0)
	for rows.Next() {
		var item content.TranslationDraftIntakeItem
		if err := rows.Scan(&item.ID, &item.BatchID, &item.Chapter, &item.Verse, &item.Language,
			&item.Text, &item.SourceReference, &item.SourceSanskrit, &item.SourceIAST,
			&item.GenerationModel, &item.PromptVersion, &item.GeneratedAt, &item.ContentOrigin,
			&item.WorkflowStatus, &item.ReviewStatus, &item.IsAIAssisted, &item.Reviewer,
			&item.ReviewedAt, &item.SourceRightsStatus); err != nil {
			return content.TranslationDraftIntakeQueue{}, fmt.Errorf("scan private translation intake: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return content.TranslationDraftIntakeQueue{}, err
	}
	return content.TranslationDraftIntakeQueue{Items: items, Total: total}, nil
}
