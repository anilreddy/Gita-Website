package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type dailyDateCaptureRepository struct {
	stubRepository
	requestedDate time.Time
}

func (s *dailyDateCaptureRepository) DailyWisdom(_ context.Context, _ string, date time.Time) (content.DailyWisdom, error) {
	s.requestedDate = date
	return content.DailyWisdom{}, content.ErrNotFound
}

func TestDailyWisdomUsesAsiaKolkataCalendarDate(t *testing.T) {
	india := time.FixedZone("Asia/Kolkata", 5*60*60+30*60)
	now := time.Date(2026, time.December, 13, 19, 0, 0, 0, time.UTC)
	got := dayInLocation(now, india)
	if got.Format("2006-01-02") != "2026-12-14" {
		t.Fatalf("India calendar day = %s, want 2026-12-14", got.Format("2006-01-02"))
	}
	if got.Location().String() != "Asia/Kolkata" {
		t.Fatalf("location = %s, want Asia/Kolkata", got.Location())
	}
}

func TestDailyWisdomDateQueryIsInterpretedInAsiaKolkata(t *testing.T) {
	repo := &dailyDateCaptureRepository{}
	recorder := httptest.NewRecorder()
	testRouter(repo).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,
		"/api/v1/daily-wisdom?locale=en&date=2026-12-14", nil))
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404 for unpublished selection; body = %s", recorder.Code, recorder.Body.String())
	}
	if repo.requestedDate.Format("2006-01-02") != "2026-12-14" {
		t.Fatalf("requested date = %s, want 2026-12-14", repo.requestedDate.Format("2006-01-02"))
	}
	if repo.requestedDate.Location().String() != "Asia/Kolkata" {
		t.Fatalf("requested date location = %s, want Asia/Kolkata", repo.requestedDate.Location())
	}
}
