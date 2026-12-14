package store

import (
	"context"

	"github.com/anilreddy/Gita-Website/backend/internal/scripture"
)

func (p *Postgres) StageScriptureImport(ctx context.Context, bundle scripture.Bundle, actor string) (scripture.StageResult, error) {
	return scripture.StageImport(ctx, p.pool, bundle, actor)
}

func (p *Postgres) ScriptureDatabaseIntegrity(ctx context.Context, importID int64) (scripture.DatabaseReport, error) {
	return scripture.DatabaseIntegrity(ctx, p.pool, importID)
}
