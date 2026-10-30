package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
	"github.com/prabhatdotdev/mockery/internal/server"
)

func TestRequestLogsRedactCredentialsBeforeStorage(t *testing.T) {
	for _, tc := range []struct {
		name, header, credential string
		enabled                  bool
		status                   int
	}{
		{"authenticated", "x-aPi-kEy", "custom-credential", true, 200},
		{"rejected credentials", "X-Api-Key", "rejected-credential", true, 404},
		{"authentication disabled", "X-Api-Key", "custom-credential", false, 200},
		{"different configured header", "X-Session-Secret", "custom-credential", true, 200},
		{"no configured header", "", "", false, 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mgr := server.NewManager()
			cfg := &config.Config{
				Server: config.Server{Port: 8080},
				Auth:   config.Auth{Enabled: tc.enabled, Header: tc.header, Tokens: []config.AuthToken{{Label: "admin", Value: "custom-credential"}}},
				Endpoints: []config.Endpoint{{ID: "private", Method: "GET", Path: "/private", Cases: []config.Case{{
					ID: "ok", Name: "authenticated", Match: config.Match{Auth: "admin", Headers: map[string]string{
						"Authorization": "^Bearer authorization-credential$", "Cookie": "^session=cookie-credential; other=second-cookie$",
					}}, Response: config.Response{Status: 200},
				}}}},
			}
			if !tc.enabled {
				cfg.Endpoints[0].Cases[0].Match.Auth = ""
			}
			mock, err := server.NewMockRouter(cfg, mgr.Logger())
			if err != nil {
				t.Fatal(err)
			}
			r := httptest.NewRequest("GET", "http://localhost:8080/private?page=2", nil)
			r.Header = http.Header{
				"Authorization":       {"Bearer authorization-credential", "second-authorization"},
				"aUtHoRiZaTiOn":       {"mixed-authorization"},
				"Cookie":              {"session=cookie-credential; other=second-cookie", "third-cookie"},
				"cOoKiE":              {"mixed-cookie"},
				"Proxy-Authorization": {"Basic proxy-credential"},
				"pRoXy-AuThOrIzAtIoN": {"mixed-proxy-credential"},
				"X-Request-Id":        {"trace-123", "trace-456"},
				"X-Empty":             {},
			}
			if tc.header != "" {
				r.Header.Set(tc.header, tc.credential)
				r.Header[strings.ToLower(tc.header)] = []string{"mixed-custom-credential", "second-custom-credential"}
			}
			originalHeaders := r.Header.Clone()
			w := httptest.NewRecorder()
			mock.ServeHTTP(w, r)
			if w.Code != tc.status {
				t.Fatalf("matching changed: got status %d, want %d", w.Code, tc.status)
			}
			if !reflect.DeepEqual(r.Header, originalHeaders) {
				t.Fatal("logging changed the original request headers")
			}

			entries := mgr.Logger().Entries()
			if len(entries) != 1 {
				t.Fatalf("stored %d logs, want 1", len(entries))
			}
			for name, values := range originalHeaders {
				if len(values) == 0 {
					if _, exists := entries[0].ReqHeaders[name]; exists {
						t.Errorf("empty header %q should still be omitted", name)
					}
					continue
				}
				want := "[REDACTED]"
				if name == "X-Request-Id" {
					want = "trace-123"
				}
				if entries[0].ReqHeaders[name] != want {
					t.Errorf("stored header %q was not projected safely", name)
				}
			}
			if entries[0].Status != tc.status || entries[0].QueryParams["page"] != "2" {
				t.Fatal("logging changed request metadata")
			}

			logs := request(NewAPIRouter(mgr, 4000), "GET", "/api/logs", nil)
			if logs.Code != http.StatusOK {
				t.Fatalf("logs API returned %d", logs.Code)
			}
			if strings.Contains(logs.Body.String(), "credential") || strings.Contains(logs.Body.String(), "cookie") {
				t.Fatal("logs API exposed a credential")
			}
			var exported []logger.LogEntry
			if err := json.Unmarshal(logs.Body.Bytes(), &exported); err != nil {
				t.Fatal(err)
			}
			if len(exported) != 1 || !reflect.DeepEqual(exported[0].ReqHeaders, entries[0].ReqHeaders) {
				t.Fatal("logs API did not preserve sanitized header data")
			}
		})
	}
}
