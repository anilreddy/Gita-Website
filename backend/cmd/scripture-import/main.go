package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/scripture"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	if err := run(os.Args[1:], os.Stdout, os.Stderr); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(args []string, stdout, stderr io.Writer) error {
	if len(args) == 0 {
		return errors.New("usage: scripture-import <validate|stage|report> [options]")
	}
	switch args[0] {
	case "validate":
		return validateCommand(args[1:], stdout, stderr)
	case "stage":
		return stageCommand(args[1:], stdout, stderr)
	case "report":
		return reportCommand(args[1:], stdout, stderr)
	default:
		return fmt.Errorf("unknown command %q; use validate, stage, or report", args[0])
	}
}

func validateCommand(args []string, stdout, stderr io.Writer) error {
	flags := flag.NewFlagSet("validate", flag.ContinueOnError)
	flags.SetOutput(stderr)
	input := flags.String("input", "", "path to a complete JSON scripture bundle")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *input == "" {
		return errors.New("validate requires --input")
	}
	bundle, err := readBundle(*input)
	if err != nil {
		return err
	}
	report := scripture.Validate(bundle)
	if err := writeJSON(stdout, report); err != nil {
		return err
	}
	if !report.Valid {
		return errors.New("bundle failed validation; no database changes were made")
	}
	return nil
}

func stageCommand(args []string, stdout, stderr io.Writer) error {
	flags := flag.NewFlagSet("stage", flag.ContinueOnError)
	flags.SetOutput(stderr)
	input := flags.String("input", "", "path to a complete JSON scripture bundle")
	actor := flags.String("actor", "", "editorial actor label recorded in the audit trail")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *input == "" || *actor == "" {
		return errors.New("stage requires --input and --actor")
	}
	bundle, err := readBundle(*input)
	if err != nil {
		return err
	}
	if report := scripture.Validate(bundle); !report.Valid {
		if err := writeJSON(stdout, report); err != nil {
			return err
		}
		return errors.New("bundle failed validation; no database changes were made")
	}
	pool, err := databasePool()
	if err != nil {
		return err
	}
	defer pool.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	result, err := scripture.StageImport(ctx, pool, bundle, *actor)
	if err != nil {
		return err
	}
	return writeJSON(stdout, result)
}

func reportCommand(args []string, stdout, stderr io.Writer) error {
	flags := flag.NewFlagSet("report", flag.ContinueOnError)
	flags.SetOutput(stderr)
	importID := flags.Int64("import-id", 0, "report one import id; defaults to the latest import")
	if err := flags.Parse(args); err != nil {
		return err
	}
	pool, err := databasePool()
	if err != nil {
		return err
	}
	defer pool.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	report, err := scripture.DatabaseIntegrity(ctx, pool, *importID)
	if err != nil {
		return err
	}
	if err := writeJSON(stdout, report); err != nil {
		return err
	}
	if report.Status == "blocked" || report.Status == "incomplete_import" || report.Status == "rejected" {
		return fmt.Errorf("scripture integrity report status is %q", report.Status)
	}
	return nil
}

func readBundle(path string) (scripture.Bundle, error) {
	file, err := os.Open(path)
	if err != nil {
		return scripture.Bundle{}, fmt.Errorf("open bundle: %w", err)
	}
	defer file.Close()
	bundle, err := scripture.DecodeBundle(file)
	if err != nil {
		return scripture.Bundle{}, err
	}
	return bundle, nil
}

func databasePool() (*pgxpool.Pool, error) {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return nil, errors.New("DATABASE_URL is required for stage/report")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, fmt.Errorf("configure database connection: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to database: %w", err)
	}
	return pool, nil
}

func writeJSON(writer io.Writer, value any) error {
	encoder := json.NewEncoder(writer)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(value); err != nil {
		return fmt.Errorf("write JSON output: %w", err)
	}
	return nil
}
