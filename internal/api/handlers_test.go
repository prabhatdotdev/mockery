package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/server"
)

func setupAPI(t *testing.T) http.Handler {
	t.Helper()
	old := currentConfig()
	t.Cleanup(func() {
		if err := SetConfig(old); err != nil {
			t.Error(err)
		}
	})
	initial := &config.Config{Version: "0.1.0", Server: config.Server{Port: 8080, Prefix: "/api"}, Auth: config.Auth{Tokens: []config.AuthToken{{Label: "admin", Value: "test-secret"}}}, Endpoints: []config.Endpoint{}}
	if err := SetConfig(initial); err != nil {
		t.Fatal(err)
	}
	return NewAPIRouter(server.NewManager(), 4000)
}

func request(h http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	data, _ := json.Marshal(body)
	r := httptest.NewRequest(method, "http://127.0.0.1:4000"+path, bytes.NewReader(data))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func endpoint(id string) config.Endpoint {
	return config.Endpoint{ID: id, Method: "GET", Path: "/" + id, Cases: []config.Case{{ID: "ok", Response: config.Response{Status: 200}}}}
}

func TestManagementRejectsForeignHostsAndBrowserOrigins(t *testing.T) {
	h := setupAPI(t)
	tests := []struct{ name, host, origin, referer, fetchSite string }{
		{"DNS rebinding host", "attacker.example:4000", "", "", ""},
		{"localhost suffix", "localhost.attacker.example:4000", "", "", ""},
		{"wrong management port", "127.0.0.1:8080", "", "", ""},
		{"foreign origin", "127.0.0.1:4000", "https://attacker.example", "", ""},
		{"null origin", "127.0.0.1:4000", "null", "", ""},
		{"origin userinfo", "127.0.0.1:4000", "http://attacker@localhost:4000", "", ""},
		{"origin path", "127.0.0.1:4000", "http://localhost:4000/path", "", ""},
		{"origin empty query", "127.0.0.1:4000", "http://localhost:4000?", "", ""},
		{"origin empty fragment", "127.0.0.1:4000", "http://localhost:4000#", "", ""},
		{"foreign local service", "127.0.0.1:4000", "http://localhost:8080", "", ""},
		{"foreign referer", "127.0.0.1:4000", "", "https://attacker.example/page", ""},
		{"headerless cross site", "127.0.0.1:4000", "", "", "cross-site"},
		{"headerless same site", "127.0.0.1:4000", "", "", "same-site"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			for _, method := range []string{"GET", "POST", "OPTIONS"} {
				path := "/api/config"
				if method == "POST" {
					path = "/api/server/start"
				}
				r := httptest.NewRequest(method, "http://127.0.0.1:4000"+path, nil)
				r.Host = tc.host
				if tc.origin != "" {
					r.Header.Set("Origin", tc.origin)
				}
				if tc.referer != "" {
					r.Header.Set("Referer", tc.referer)
				}
				if tc.fetchSite != "" {
					r.Header.Set("Sec-Fetch-Site", tc.fetchSite)
				}
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				if w.Code != 403 || strings.Contains(w.Body.String(), "test-secret") {
					t.Errorf("%s leaked or executed: %d %s", method, w.Code, w.Body)
				}
				if w.Header().Get("Access-Control-Allow-Origin") == "*" {
					t.Fatal("wildcard CORS survived")
				}
			}
		})
	}
	r := httptest.NewRequest("GET", "http://127.0.0.1:4000/api/config", nil)
	r.Header.Add("Origin", "http://localhost:4000")
	r.Header.Add("Origin", "https://attacker.example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal("multiple origins accepted")
	}
}

func TestManagementPreservesLocalUIProxyAndCLIClients(t *testing.T) {
	h := setupAPI(t)
	for _, origin := range []string{"", "http://127.0.0.1:4000", "http://localhost:4000", "http://[::1]:4000", "http://localhost:5173", "http://127.0.0.1:5173"} {
		data, _ := json.Marshal(currentConfig().Server)
		r := httptest.NewRequest("PUT", "http://127.0.0.1:4000/api/config/server", bytes.NewReader(data))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Errorf("legitimate origin %q failed: %d %s", origin, w.Code, w.Body)
		}
	}
	r := httptest.NewRequest("GET", "http://127.0.0.1:4000/api/config", nil)
	r.Header.Set("Referer", "http://localhost:5173/editor?case=1")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "test-secret") {
		t.Fatal("trusted editor cannot read its editable config")
	}
}

func TestInvalidEditsAreRejectedWithoutChangingConfig(t *testing.T) {
	h := setupAPI(t)
	original := currentConfig()
	badServer := original.Server
	badServer.Latency = config.Latency{Min: 10, Max: 1}
	if w := request(h, "PUT", "/api/config/server", badServer); w.Code != 400 {
		t.Fatalf("invalid latency accepted: %d", w.Code)
	}
	if currentConfig().Server.Latency != original.Server.Latency {
		t.Fatal("rejected edit changed stored config")
	}
	badEndpoint := endpoint("bad")
	badEndpoint.Path = "/users/{id"
	if w := request(h, "POST", "/api/endpoints", badEndpoint); w.Code != 400 {
		t.Fatalf("invalid route accepted: %d", w.Code)
	}
	if len(currentConfig().Endpoints) != 0 {
		t.Fatal("rejected endpoint was saved")
	}
	if w := request(h, "POST", "/api/endpoints", endpoint("good")); w.Code != 201 {
		t.Fatalf("valid endpoint rejected: %d %s", w.Code, w.Body)
	}
	badEndpoint = endpoint("good")
	badEndpoint.Cases[0].Response.Status = 999
	if w := request(h, "PUT", "/api/endpoints/good", badEndpoint); w.Code != 400 {
		t.Fatalf("invalid status accepted: %d", w.Code)
	}
	if currentConfig().Endpoints[0].Cases[0].Response.Status != 200 {
		t.Fatal("invalid response changed the endpoint")
	}
}

func TestValidationMessagesReachEditsAndImportsWithoutChangingSavedData(t *testing.T) {
	h := setupAPI(t)
	ep := endpoint("users")
	ep.Cases[0].Name = "Admin users"
	if w := request(h, "POST", "/api/endpoints", ep); w.Code != 201 {
		t.Fatalf("setup failed: %s", w.Body)
	}
	ep.Cases[0].Response.Status = 999
	check := func(w *httptest.ResponseRecorder) {
		t.Helper()
		var body struct {
			Error string `json:"error"`
		}
		if w.Code != 400 || json.Unmarshal(w.Body.Bytes(), &body) != nil {
			t.Fatalf("unexpected error response: %d %s", w.Code, w.Body)
		}
		for _, part := range []string{"Endpoint #1 (GET /users)", `case #1 "Admin users"`, "response.status", "100 to 599"} {
			if !strings.Contains(body.Error, part) {
				t.Errorf("message %q is missing %q", body.Error, part)
			}
		}
		if currentConfig().Endpoints[0].Cases[0].Response.Status != 200 {
			t.Fatal("rejected validation changed saved data")
		}
	}
	check(request(h, "PUT", "/api/endpoints/users", ep))
	bad := currentConfig()
	bad.Endpoints[0] = ep
	check(request(h, "POST", "/api/config/import", bad))

	r := httptest.NewRequest("POST", "http://127.0.0.1:4000/api/config/import", strings.NewReader("server:\n  port: not-a-number\n"))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 400 || !strings.Contains(w.Body.String(), "line 2") || !strings.Contains(w.Body.String(), "field types") {
		t.Fatalf("YAML error lacks a location and correction: %s", w.Body)
	}
}

func TestMalformedJSONMessagesExplainTheFieldTypeOrSyntax(t *testing.T) {
	h := setupAPI(t)
	tests := []struct {
		method, path, body string
		want               []string
	}{
		{"PUT", "/api/config/server", `{"port":8080.5}`, []string{"Server settings", "port", "byte", "use a whole number"}},
		{"PUT", "/api/config/auth", `{"enabled":"yes"}`, []string{"Authentication", "enabled", "use true or false"}},
		{"PUT", "/api/config/auth", `{"tokens":{}}`, []string{"tokens", "use a JSON array"}},
		{"POST", "/api/endpoints", `{"cases":[{"response":{"status":200.5}}]}`, []string{"Endpoint", "cases.response.status", "use a whole number"}},
		{"PUT", "/api/endpoints/users", `{"path":123}`, []string{`Endpoint "users"`, "path", "use text in double quotes"}},
		{"PUT", "/api/config/server", `{"port":8080,}`, []string{"JSON at byte", "check commas", "double quotes"}},
		{"PUT", "/api/config/server", ``, []string{"Request body", "provide a complete JSON object"}},
	}
	for _, tt := range tests {
		t.Run(tt.path+tt.body, func(t *testing.T) {
			r := httptest.NewRequest(tt.method, "http://127.0.0.1:4000"+tt.path, strings.NewReader(tt.body))
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			var body struct {
				Error string `json:"error"`
			}
			if w.Code != 400 || json.Unmarshal(w.Body.Bytes(), &body) != nil {
				t.Fatalf("unexpected error response: %d %s", w.Code, w.Body)
			}
			for _, part := range tt.want {
				if !strings.Contains(body.Error, part) {
					t.Errorf("message %q is missing %q", body.Error, part)
				}
			}
			if strings.Contains(body.Error, "Go struct") {
				t.Fatal("decoder internals leaked into user guidance")
			}
		})
	}
}

func TestConcurrentConfigReadsAndWrites(t *testing.T) {
	h := setupAPI(t)
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if w := request(h, "POST", "/api/endpoints", endpoint(fmt.Sprintf("ep-%d", i))); w.Code != 201 {
				t.Errorf("lost create: %d %s", w.Code, w.Body)
			}
			for _, path := range []string{"/api/config", "/api/config/export", "/api/endpoints", "/api/server/status"} {
				if w := request(h, "GET", path, nil); w.Code != 200 {
					t.Errorf("read failed: %d", w.Code)
				}
			}
		}(i)
	}
	wg.Wait()
	if len(currentConfig().Endpoints) != 20 {
		t.Fatal("concurrent creates overwrote one another")
	}
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(write bool) {
			defer wg.Done()
			for j := 0; j < 30; j++ {
				if write {
					if err := SetConfig(currentConfig()); err != nil {
						t.Error(err)
					}
				} else {
					_ = request(h, "GET", "/api/config", nil)
				}
			}
		}(i == 0)
	}
	wg.Wait()
}

func TestConfigSnapshotsDoNotAliasCallers(t *testing.T) {
	_ = setupAPI(t)
	input := currentConfig()
	if err := SetConfig(input); err != nil {
		t.Fatal(err)
	}
	input.Auth.Tokens[0].Value = "changed"
	snapshot := currentConfig()
	snapshot.Auth.Tokens[0].Value = "changed-again"
	if currentConfig().Auth.Tokens[0].Value != "test-secret" {
		t.Fatal("external mutation reached stored config")
	}
}
