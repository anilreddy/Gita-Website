package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/draftintake"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	if err:=run(); err!=nil { fmt.Fprintln(os.Stderr,err); os.Exit(1) }
}
func run() error {
	flags:=flag.NewFlagSet("translation-draft-import",flag.ExitOnError)
	input:=flags.String("input","data/translations/drafts.bundle.json","translation draft bundle path")
	actor:=flags.String("actor","","operator identity recorded in the intake audit")
	validateOnly:=flags.Bool("validate-only",false,"validate without connecting to PostgreSQL")
	_ = flags.Parse(os.Args[1:])
	bundle,hash,err:=draftintake.Read(*input); if err!=nil{return err}
	if err=draftintake.Validate(bundle);err!=nil{return err}
	if *validateOnly { return output(map[string]any{"valid":true,"bundleSha256":hash,"records":len(bundle.Records),"languages":[]string{"en","te","hi"},"rightsReviewStatus":"pending","workflowStatus":"draft"}) }
	if *actor=="" { return fmt.Errorf("--actor is required unless --validate-only is used") }
	dsn:=os.Getenv("DATABASE_URL"); if dsn=="" {return fmt.Errorf("DATABASE_URL is required")}
	ctx,cancel:=context.WithTimeout(context.Background(),3*time.Minute); defer cancel()
	pool,err:=pgxpool.New(ctx,dsn); if err!=nil{return err}; defer pool.Close()
	if err=pool.Ping(ctx);err!=nil{return err}
	result,err:=draftintake.Stage(ctx,pool,bundle,hash,*actor);if err!=nil{return err}
	return output(result)
}
func output(value any) error { enc:=json.NewEncoder(os.Stdout);enc.SetIndent("","  ");return enc.Encode(value) }
