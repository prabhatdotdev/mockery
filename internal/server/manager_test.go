package server

import (
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
)

func serverConfig(port int) *config.Config {
	return &config.Config{Server: config.Server{Port: port}, Endpoints: []config.Endpoint{{ID: "users", Method: "GET", Path: "/users", Cases: []config.Case{{ID: "ok", Response: config.Response{Status: 200, Body: map[string]string{"name": "Alice"}}}}}}}
}

func freePort(t *testing.T) int {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := listener.Addr().(*net.TCPAddr).Port
	_ = listener.Close()
	return port
}

func TestStartBindsBeforeReportingSuccess(t *testing.T) {
	listener, err := net.Listen("tcp", ":0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	m := NewManager()
	c := serverConfig(listener.Addr().(*net.TCPAddr).Port)
	if err := m.Start(c); err == nil {
		_ = m.Stop()
		t.Fatal("occupied port reported success")
	}
	if m.IsRunning() {
		t.Fatal("failed start marked running")
	}
	_ = listener.Close()
	if err := m.Start(c); err != nil {
		t.Fatal("could not retry after port became free:", err)
	}
	t.Cleanup(func() { _ = m.Stop() })
	client := &http.Client{Timeout: 2 * time.Second}
	response, err := client.Get("http://127.0.0.1:" + strconv.Itoa(c.Server.Port) + "/users")
	if err != nil {
		t.Fatal("successful Start did not have a bound listener:", err)
	}
	defer response.Body.Close()
	if response.StatusCode != 200 {
		t.Fatal(response.StatusCode)
	}
}

func TestRunningConfigIsImmutableAndChangesRequireRestart(t *testing.T) {
	c := serverConfig(freePort(t))
	m := NewManager()
	if err := m.Start(c); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if m.IsRunning() {
			_ = m.Stop()
		}
	})
	activePort := c.Server.Port
	c.Server.Port = freePort(t)
	c.Endpoints[0].Path = "/changed"
	c.Endpoints[0].Cases[0].Response.Body.(map[string]string)["name"] = "Bob"
	exposed := m.Config()
	exposed.Endpoints[0].Cases[0].Response.Body.(map[string]string)["name"] = "Eve"
	if m.Config().Endpoints[0].Cases[0].Response.Body.(map[string]string)["name"] != "Alice" {
		t.Fatal("active snapshot aliases caller data")
	}
	status := m.Status(c)
	if !status.PendingChanges || status.Port != activePort {
		t.Fatalf("wrong active status: %+v", status)
	}
	client := &http.Client{Timeout: 2 * time.Second}
	response, err := client.Get("http://127.0.0.1:" + strconv.Itoa(activePort) + "/users")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(response.Body)
	_ = response.Body.Close()
	if response.StatusCode != 200 || !strings.Contains(string(body), "Alice") {
		t.Fatalf("draft changed active response: %d %s", response.StatusCode, body)
	}
	if err := m.Stop(); err != nil {
		t.Fatal(err)
	}
	if err := m.Start(c); err != nil {
		t.Fatal(err)
	}
	status = m.Status(c)
	if status.PendingChanges || status.Port != c.Server.Port {
		t.Fatalf("restart did not activate draft: %+v", status)
	}
	response, err = client.Get("http://127.0.0.1:" + strconv.Itoa(c.Server.Port) + "/changed")
	if err != nil {
		t.Fatal(err)
	}
	body, _ = io.ReadAll(response.Body)
	_ = response.Body.Close()
	if response.StatusCode != 200 || !strings.Contains(string(body), "Bob") {
		t.Fatalf("new config not active: %d %s", response.StatusCode, body)
	}
}

func TestRapidStartStopKeepsNewServerRunning(t *testing.T) {
	c := serverConfig(freePort(t))
	m := NewManager()
	for i := 0; i < 20; i++ {
		if err := m.Start(c); err != nil {
			t.Fatal(err)
		}
		if err := m.Stop(); err != nil {
			t.Fatal(err)
		}
	}
	if err := m.Start(c); err != nil {
		t.Fatal(err)
	}
	defer m.Stop()
	if !m.IsRunning() {
		t.Fatal("old Serve callback cleared the new server")
	}
}

func TestStopClosesListenerBeforeServeStarts(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	addr := listener.Addr().String()
	m := NewManager()
	m.srv, m.listener = &http.Server{}, listener
	if err := m.Stop(); err != nil {
		t.Fatal(err)
	}
	rebound, err := net.Listen("tcp", addr)
	if err != nil {
		t.Fatal("Stop left an unregistered listener bound:", err)
	}
	_ = rebound.Close()
}

type failedListener struct{}

func (failedListener) Accept() (net.Conn, error) { return nil, errors.New("listener failed") }
func (failedListener) Close() error              { return nil }
func (failedListener) Addr() net.Addr            { return &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 8080} }

func TestUnexpectedServeFailureClearsRunningAndExposesError(t *testing.T) {
	m := NewManager()
	srv := &http.Server{}
	c := serverConfig(8080)
	m.srv, m.cfg = srv, c
	m.serve(srv, failedListener{})
	status := m.Status(c)
	if status.Running || !strings.Contains(status.Error, "listener failed") {
		t.Fatalf("failure hidden: %+v", status)
	}
	newServer := &http.Server{}
	m.srv = newServer
	m.serve(&http.Server{}, failedListener{})
	if !m.IsRunning() {
		t.Fatal("old Serve callback cleared a new server")
	}
}

func TestStatusTreatsEquivalentJSONNumbersAsUnchanged(t *testing.T) {
	m := NewManager()
	c := serverConfig(8080)
	c.Endpoints[0].Cases[0].Response.Body = map[string]any{"id": 1}
	m.srv, m.cfg = &http.Server{}, c
	draft := config.Clone(c)
	draft.Endpoints[0].Cases[0].Response.Body = map[string]any{"id": float64(1)}
	if m.Status(draft).PendingChanges {
		t.Fatal("JSON/YAML numeric types created a false pending change")
	}
}

func TestMockRouterRejectsUnsafeConfigAndKeepsMockCORS(t *testing.T) {
	c := serverConfig(8080)
	c.Server.Latency = config.Latency{Min: 10, Max: 1}
	if _, err := NewMockRouter(c, logger.NewLogger()); err == nil {
		t.Fatal("unsafe latency activated")
	}
	c.Server.Latency = config.Latency{}
	c.Server.CORS = config.CORS{Enabled: true, Origins: []string{"*"}}
	h, err := NewMockRouter(c, logger.NewLogger())
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest("GET", "/users", nil)
	r.Header.Set("Origin", "https://frontend.example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 200 || w.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal("mock endpoint CORS was restricted with management CORS")
	}
}

func TestDocumentedExampleBodyRequest(t *testing.T) {
	c, err := config.Load("../../mockery.example.yaml")
	if err != nil {
		t.Fatal(err)
	}
	h, err := NewMockRouter(c, logger.NewLogger())
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest("POST", "/api/users", strings.NewReader(`{"role":"admin"}`))
	r.Header.Set("Authorization", "Bearer admin-secret-token")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 201 {
		t.Fatalf("documented body request failed: %d %s", w.Code, w.Body)
	}
}

func TestAuthToggleRequiresActivationAndCanBeReenabled(t *testing.T) {
	c := serverConfig(8080)
	c.Auth = config.Auth{Enabled: true, Header: "Authorization", Scheme: "Bearer", Tokens: []config.AuthToken{{Label: "admin", Value: "secret"}}}
	c.Endpoints[0].Cases[0].Match.Auth = "admin"
	c.Endpoints[0].Cases = append(c.Endpoints[0].Cases, config.Case{ID: "fallback", Priority: 99, Response: config.Response{Status: 401}})
	active, err := NewMockRouter(c, logger.NewLogger())
	if err != nil {
		t.Fatal(err)
	}
	check := func(h http.Handler, want int) {
		t.Helper()
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", "/users", nil))
		if w.Code != want {
			t.Fatalf("want %d without token, got %d", want, w.Code)
		}
	}
	check(active, 401)
	c.Auth.Enabled = false
	check(active, 401)
	disabled, err := NewMockRouter(c, logger.NewLogger())
	if err != nil {
		t.Fatal(err)
	}
	check(disabled, 200)
	c.Auth.Enabled = true
	reenabled, err := NewMockRouter(c, logger.NewLogger())
	if err != nil {
		t.Fatal(err)
	}
	check(reenabled, 401)
}
