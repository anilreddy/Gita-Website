package community

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type GoogleIdentity struct {
	Subject       string
	Email         string
	DisplayName   string
	EmailVerified bool
}

type GoogleIdentityProvider interface {
	ExchangeAndLoad(context.Context, string, string, string, string, string) (GoogleIdentity, error)
}

type GoogleHTTPProvider struct {
	client *http.Client
}

func NewGoogleHTTPProvider() *GoogleHTTPProvider {
	return &GoogleHTTPProvider{client: &http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}}
}

func (provider *GoogleHTTPProvider) ExchangeAndLoad(ctx context.Context, code, redirectURL, verifier, clientID, clientSecret string) (GoogleIdentity, error) {
	form := url.Values{
		"code":          {code},
		"client_id":     {clientID},
		"client_secret": {clientSecret},
		"redirect_uri":  {redirectURL},
		"grant_type":    {"authorization_code"},
		"code_verifier": {verifier},
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	if err != nil {
		return GoogleIdentity{}, fmt.Errorf("create Google token request: %w", err)
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	request.Header.Set("Accept", "application/json")
	response, err := provider.client.Do(request)
	if err != nil {
		return GoogleIdentity{}, fmt.Errorf("exchange Google authorization code: %w", err)
	}
	var token struct {
		AccessToken string `json:"access_token"`
		TokenType   string `json:"token_type"`
	}
	if response.StatusCode != http.StatusOK {
		response.Body.Close()
		return GoogleIdentity{}, errors.New("Google authorization code exchange was rejected")
	}
	if err := decodeBoundedJSON(response.Body, 32<<10, &token); err != nil {
		return GoogleIdentity{}, fmt.Errorf("decode Google token response: %w", err)
	}
	if token.AccessToken == "" || !strings.EqualFold(token.TokenType, "Bearer") {
		return GoogleIdentity{}, errors.New("Google token response is incomplete")
	}
	profileRequest, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://openidconnect.googleapis.com/v1/userinfo", nil)
	if err != nil {
		return GoogleIdentity{}, fmt.Errorf("create Google profile request: %w", err)
	}
	profileRequest.Header.Set("Authorization", "Bearer "+token.AccessToken)
	profileRequest.Header.Set("Accept", "application/json")
	profileResponse, err := provider.client.Do(profileRequest)
	if err != nil {
		return GoogleIdentity{}, fmt.Errorf("load Google profile: %w", err)
	}
	if profileResponse.StatusCode != http.StatusOK {
		profileResponse.Body.Close()
		return GoogleIdentity{}, errors.New("Google profile request was rejected")
	}
	var profile struct {
		Subject       string `json:"sub"`
		Email         string `json:"email"`
		DisplayName   string `json:"name"`
		EmailVerified bool   `json:"email_verified"`
	}
	if err := decodeBoundedJSON(profileResponse.Body, 32<<10, &profile); err != nil {
		return GoogleIdentity{}, fmt.Errorf("decode Google profile response: %w", err)
	}
	if profile.Subject == "" || profile.Email == "" || !profile.EmailVerified {
		return GoogleIdentity{}, errors.New("Google profile does not contain a verified email identity")
	}
	return GoogleIdentity{
		Subject: profile.Subject, Email: profile.Email,
		DisplayName: profile.DisplayName, EmailVerified: profile.EmailVerified,
	}, nil
}

func decodeBoundedJSON(reader io.ReadCloser, maximum int64, target any) error {
	defer reader.Close()
	decoder := json.NewDecoder(io.LimitReader(reader, maximum+1))
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var trailing any
	if err := decoder.Decode(&trailing); err != io.EOF {
		return errors.New("provider response contains trailing data")
	}
	if decoder.InputOffset() > maximum {
		return errors.New("provider response exceeds the size limit")
	}
	return nil
}
