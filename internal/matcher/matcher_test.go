package matcher

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/prabhatdotdev/mockery/internal/config"
)

func TestFindCase_BodyPathsAndFallbackReuse(t *testing.T) {
	for _, path := range []string{"user.role", "$.user.role"} {
		t.Run(path, func(t *testing.T) {
			ep := config.Endpoint{Cases: []config.Case{
				{ID: "miss", Priority: 1, Match: config.Match{Body: map[string]string{path: "^guest$"}}},
				{ID: "match", Priority: 2, Match: config.Match{Body: map[string]string{path: "^admin$"}}},
			}}
			r := httptest.NewRequest("POST", "/users", strings.NewReader(`{"user":{"role":"admin"}}`))
			c, ok := FindCase(r, ep, config.Auth{})
			if !ok || c.ID != "match" {
				t.Fatal("canonical/legacy path or body reuse failed")
			}
		})
	}
}

func TestFindCase_EmptyMatchAlwaysMatches(t *testing.T) {
	endpoint := config.Endpoint{
		Cases: []config.Case{
			{ID: "catch-all", Priority: 99, Match: config.Match{}},
		},
	}
	req := mustNewRequest(t, "GET", "/users", nil)

	c, ok := FindCase(req, endpoint, config.Auth{})
	if !ok {
		t.Fatal("expected match")
	}
	if c.ID != "catch-all" {
		t.Fatalf("expected case catch-all, got %s", c.ID)
	}
}

func TestFindCase_QueryMatch(t *testing.T) {
	endpoint := config.Endpoint{
		Cases: []config.Case{
			{ID: "admin-query", Priority: 1, Match: config.Match{Query: map[string]string{"role": "admin"}}},
			{ID: "catch-all", Priority: 99, Match: config.Match{}},
		},
	}
	req := mustNewRequest(t, "GET", "/users?role=admin", nil)

	c, ok := FindCase(req, endpoint, config.Auth{})
	if !ok {
		t.Fatal("expected match")
	}
	if c.ID != "admin-query" {
		t.Fatalf("expected case admin-query, got %s", c.ID)
	}
}

func TestFindCase_AuthMatch(t *testing.T) {
	endpoint := config.Endpoint{
		Cases: []config.Case{
			{ID: "admin-auth", Priority: 1, Match: config.Match{Auth: "admin"}},
			{ID: "catch-all", Priority: 99, Match: config.Match{}},
		},
	}
	req := mustNewRequest(t, "GET", "/users", nil)
	req.Header.Set("Authorization", "Bearer admin-secret-token")

	auth := config.Auth{
		Enabled: true,
		Header:  "Authorization",
		Scheme:  "Bearer",
		Tokens:  []config.AuthToken{{Value: "admin-secret-token", Label: "admin"}},
	}

	c, ok := FindCase(req, endpoint, auth)
	if !ok {
		t.Fatal("expected match")
	}
	if c.ID != "admin-auth" {
		t.Fatalf("expected case admin-auth, got %s", c.ID)
	}
}

func TestFindCase_AuthTogglePreservesOtherRules(t *testing.T) {
	ep := config.Endpoint{Cases: []config.Case{
		{ID: "admin", Priority: 1, Match: config.Match{Auth: "admin", Query: map[string]string{"role": "^admin$"}, Headers: map[string]string{"X-Mode": "^test$"}, Body: map[string]string{"active": "^true$"}}},
		{ID: "fallback", Priority: 99},
	}}
	auth := config.Auth{Enabled: true, Header: "Authorization", Scheme: "Bearer", Tokens: []config.AuthToken{{Label: "admin", Value: "secret"}}}
	tests := []struct {
		name                             string
		enabled                          bool
		token, query, header, body, want string
	}{
		{"enabled valid token", true, "Bearer secret", "admin", "test", `{"active":true}`, "admin"},
		{"enabled missing token", true, "", "admin", "test", `{"active":true}`, "fallback"},
		{"enabled wrong token", true, "Bearer wrong", "admin", "test", `{"active":true}`, "fallback"},
		{"enabled wrong scheme", true, "Basic secret", "admin", "test", `{"active":true}`, "fallback"},
		{"disabled missing token", false, "", "admin", "test", `{"active":true}`, "admin"},
		{"disabled wrong token", false, "Bearer wrong", "admin", "test", `{"active":true}`, "admin"},
		{"disabled query mismatch", false, "", "guest", "test", `{"active":true}`, "fallback"},
		{"disabled header mismatch", false, "", "admin", "live", `{"active":true}`, "fallback"},
		{"disabled body mismatch", false, "", "admin", "test", `{"active":false}`, "fallback"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			auth.Enabled = tc.enabled
			r := httptest.NewRequest("POST", "/users?role="+tc.query, strings.NewReader(tc.body))
			r.Header.Set("Authorization", tc.token)
			r.Header.Set("X-Mode", tc.header)
			c, ok := FindCase(r, ep, auth)
			if !ok || c.ID != tc.want {
				t.Fatalf("want %s, got %#v", tc.want, c)
			}
		})
	}
	if ep.Cases[0].Match.Auth != "admin" {
		t.Fatal("disabling auth must preserve the saved token rule")
	}
}

func TestFindCase_NoMatch(t *testing.T) {
	endpoint := config.Endpoint{
		Cases: []config.Case{
			{ID: "admin-query", Priority: 1, Match: config.Match{Query: map[string]string{"role": "admin"}}},
		},
	}
	req := mustNewRequest(t, "GET", "/users?role=guest", nil)

	c, ok := FindCase(req, endpoint, config.Auth{})
	if ok {
		t.Fatalf("expected no match, got case %s", c.ID)
	}
}

func mustNewRequest(t *testing.T, method, rawURL string, body []byte) *http.Request {
	t.Helper()
	u, err := url.Parse(rawURL)
	if err != nil {
		t.Fatalf("parse url: %v", err)
	}
	var bodyReader *strings.Reader
	if body != nil {
		bodyReader = strings.NewReader(string(body))
	} else {
		bodyReader = strings.NewReader("")
	}
	req, err := http.NewRequest(method, u.String(), bodyReader)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.URL = u
	return req
}
