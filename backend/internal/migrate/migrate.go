package migrate

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed migrations/*.up.sql
var migrationFiles embed.FS

// Apply records a SHA-256 checksum of each migration file in schema_migrations
// and refuses to proceed when an already-applied migration's file no longer
// matches the recorded checksum (drift). Migrations are forward-only: a
// drifted migration must be repaired with a reviewed forward fix, never by
// editing the recorded checksum or re-running the file.
//
// Legacy rows: databases migrated before checksum tracking have a NULL
// checksum. A NULL (or empty) checksum is backfilled with the current file's
// hash on the next run, recording the file as the baseline for future drift
// checks without rewriting migration history. Backfilling cannot prove the
// file was unchanged since it was first applied; it only guarantees that any
// later edit is detected. The backfill happens inside the same advisory-locked
// run, before any new migration is applied.
func Apply(ctx context.Context, pool *pgxpool.Pool) error {
	if _, err := pool.Exec(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return fmt.Errorf("create migration ledger: %w", err)
	}
	if _, err := pool.Exec(ctx, `ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT`); err != nil {
		return fmt.Errorf("add migration checksum column: %w", err)
	}
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("acquire migration connection: %w", err)
	}
	defer conn.Release()
	if _, err := conn.Exec(ctx, `SELECT pg_advisory_lock(728140621)`); err != nil {
		return fmt.Errorf("lock migrations: %w", err)
	}
	defer conn.Exec(context.Background(), `SELECT pg_advisory_unlock(728140621)`)

	entries, err := fs.ReadDir(migrationFiles, "migrations")
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}
	versions := make([]string, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".up.sql") {
			versions = append(versions, entry.Name())
		}
	}
	sort.Strings(versions)
	for _, version := range versions {
		script, err := migrationFiles.ReadFile("migrations/" + version)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", version, err)
		}
		checksum := sha256Hex(script)
		var recorded *string
		err = conn.QueryRow(ctx, `SELECT checksum FROM schema_migrations WHERE version = $1`, version).Scan(&recorded)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			tx, err := conn.Begin(ctx)
			if err != nil {
				return fmt.Errorf("begin migration %s: %w", version, err)
			}
			if _, err = tx.Exec(ctx, string(script)); err == nil {
				_, err = tx.Exec(ctx, `INSERT INTO schema_migrations(version, checksum) VALUES ($1, $2)`, version, checksum)
			}
			if err != nil {
				_ = tx.Rollback(ctx)
				return fmt.Errorf("apply migration %s: %w", version, err)
			}
			if err = tx.Commit(ctx); err != nil {
				return fmt.Errorf("commit migration %s: %w", version, err)
			}
		case err != nil:
			return fmt.Errorf("check migration %s: %w", version, err)
		case recorded == nil || *recorded == "":
			// Legacy row recorded before checksum tracking: backfill the
			// current file hash as the drift-detection baseline. See the
			// Apply doc comment; this does not rewrite migration history.
			if _, err := conn.Exec(ctx, `UPDATE schema_migrations SET checksum = $2 WHERE version = $1 AND (checksum IS NULL OR checksum = '')`, version, checksum); err != nil {
				return fmt.Errorf("backfill migration checksum %s: %w", version, err)
			}
		case *recorded != checksum:
			return fmt.Errorf("migration drift detected for %s: recorded checksum %s does not match current file checksum %s; refusing to proceed — repair with a reviewed forward fix, do not edit the ledger", version, *recorded, checksum)
		default:
			// Recorded checksum matches the current file; nothing to do.
		}
	}
	return nil
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
