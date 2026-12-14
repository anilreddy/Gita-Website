package httpapi

import (
	"errors"
	"net/http"
	"strings"
	"strconv"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func registerScriptureGovernanceRoutes(api chi.Router, h *handler) {
	api.Get("/editorial/scripture/sources", h.listScriptureSources)
	api.Post("/editorial/scripture/sources", h.registerScriptureSource)
	api.Post("/editorial/scripture/sources/{id}/rights-review", h.reviewScriptureSourceRights)
	api.Get("/editorial/scripture/editions", h.listScriptureEditions)
	api.Post("/editorial/scripture/editions", h.registerScriptureEdition)
	api.Post("/editorial/scripture/editions/{id}/verification-review", h.reviewScriptureEdition)
}

func (h *handler) scriptureGovernanceRepository(w http.ResponseWriter, r *http.Request) (content.ScriptureGovernanceRepository, content.EditorialIdentity, bool) {
	if !h.requireRepository(w,r) { return nil,content.EditorialIdentity{},false }
	repository,ok:=h.repo.(content.ScriptureGovernanceRepository)
	if !ok { writeError(w,r,http.StatusServiceUnavailable,"scripture_governance_unavailable","Scripture source governance is not configured.");return nil,content.EditorialIdentity{},false }
	identity,ok:=h.editorialIdentity(w,r)
	if !ok{return nil,content.EditorialIdentity{},false}
	if !identity.HasRole(content.RoleWriter)&&!identity.HasRole(content.RoleScripturalReviewer)&&!identity.HasRole(content.RolePublisher){
		writeError(w,r,http.StatusForbidden,"editorial_permission_required","A scripture editorial role is required.");return nil,content.EditorialIdentity{},false
	}
	return repository,identity,true
}

func governanceStatusFilter(w http.ResponseWriter,r *http.Request,allowed ...string)(string,bool){
	status:=strings.TrimSpace(r.URL.Query().Get("status"))
	if status=="" { return "",true }
	for _,candidate:=range allowed { if status==candidate{return status,true} }
	writeError(w,r,http.StatusBadRequest,"invalid_status_filter","Use a supported governance status filter.")
	return "",false
}

func (h *handler) listScriptureSources(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	status,ok:=governanceStatusFilter(w,r,"pending","approved","rejected");if !ok{return}
	items,err:=repository.ListScriptureSources(r.Context(),identity,status)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusOK,listResponse[content.ScriptureSourceRecord]{Items:items})
}

func (h *handler) registerScriptureSource(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	var input content.ScriptureSourceInput
	if !decodeEditorialJSON(w,r,&input){return}
	item,err:=repository.RegisterScriptureSource(r.Context(),identity,input)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusCreated,item)
}

func (h *handler) reviewScriptureSourceRights(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	id,err:=strconv.ParseInt(chi.URLParam(r,"id"),10,64)
	if err!=nil||id<1{writeError(w,r,http.StatusBadRequest,"invalid_source_id","Source id must be a positive integer.");return}
	var input content.ScriptureRightsReviewInput
	if !decodeEditorialJSON(w,r,&input){return}
	item,err:=repository.ReviewScriptureSourceRights(r.Context(),identity,id,input)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusOK,item)
}

func (h *handler) listScriptureEditions(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	status,ok:=governanceStatusFilter(w,r,"pending","verified","rejected");if !ok{return}
	items,err:=repository.ListScriptureEditions(r.Context(),identity,status)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusOK,listResponse[content.ScriptureEditionRecord]{Items:items})
}

func (h *handler) registerScriptureEdition(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	var input content.ScriptureEditionInput
	if !decodeEditorialJSON(w,r,&input){return}
	item,err:=repository.RegisterScriptureEdition(r.Context(),identity,input)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusCreated,item)
}

func (h *handler) reviewScriptureEdition(w http.ResponseWriter,r *http.Request){
	repository,identity,ok:=h.scriptureGovernanceRepository(w,r);if !ok{return}
	id,err:=strconv.ParseInt(chi.URLParam(r,"id"),10,64)
	if err!=nil||id<1{writeError(w,r,http.StatusBadRequest,"invalid_edition_id","Edition id must be a positive integer.");return}
	var input content.ScriptureEditionReviewInput
	if !decodeEditorialJSON(w,r,&input){return}
	item,err:=repository.ReviewScriptureEdition(r.Context(),identity,id,input)
	if err!=nil{h.scriptureGovernanceFailure(w,r,err);return}
	writeNoStoreJSON(w,http.StatusOK,item)
}

func (h *handler) scriptureGovernanceFailure(w http.ResponseWriter,r *http.Request,err error){
	if errors.Is(err,content.ErrNotFound){writeError(w,r,http.StatusNotFound,"scripture_record_not_found","The requested scripture governance record was not found.");return}
	var databaseError *pgconn.PgError
	if errors.As(err,&databaseError){
		switch databaseError.Code{
		case "23505","23503","23514","22P02","22001","P0001":
			writeError(w,r,http.StatusConflict,"scripture_governance_rule_rejected","The scripture governance operation conflicts with an existing record or database rule.");return
		default:h.internalError(w,r,err);return
		}
	}
	message:=err.Error()
	if strings.Contains(message,"role required")||strings.Contains(message,"cannot review their own")||strings.Contains(message,"cannot verify their own"){
		writeError(w,r,http.StatusForbidden,"scripture_governance_permission_denied",message);return
	}
	for _,prefix:=range []string{"slug is required","title is required","publisher is required","citation is required","license is required","attribution is required","rights evidence is required","source URL must","license URL must","reference URL must","edition statement is required","reference is required","source revision is required","textual basis is required","numbering convention is required","transliteration scheme must","publication year must","a registered source is required","a registered, rights-approved source is required","source rights have not been approved","rights decision requires","edition decision requires","source rights have already","edition has already"}{
		if strings.HasPrefix(message,prefix){writeError(w,r,http.StatusBadRequest,"scripture_governance_request_rejected",message);return}
	}
	h.internalError(w,r,err)
}
