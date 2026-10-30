package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sync"

	"github.com/go-chi/chi/v5"
	"gopkg.in/yaml.v3"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/server"
)

var cfgMu sync.RWMutex
var errEndpointNotFound = errors.New("endpoint not found")
var cfg = &config.Config{
	Version: "0.1.0",
	Server: config.Server{
		Port:   8080,
		Prefix: "/api",
		CORS: config.CORS{
			Enabled: true,
			Origins: []string{"*"},
		},
		Latency: config.Latency{Min: 0, Max: 0},
	},
	Auth:      config.Auth{Enabled: false, Header: "", Scheme: "", Tokens: []config.AuthToken{}},
	Endpoints: []config.Endpoint{},
}

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func writeDecodeError(w http.ResponseWriter, scope string, err error) {
	var fieldError *json.UnmarshalTypeError
	if errors.As(err, &fieldError) {
		expected := "a JSON object"
		switch fieldError.Type.Kind().String() {
		case "int":
			expected = "a whole number"
		case "bool":
			expected = "true or false"
		case "string":
			expected = "text in double quotes"
		case "slice":
			expected = "a JSON array"
		}
		field := fieldError.Field
		if field == "" {
			field = "Request body"
		}
		writeError(w, http.StatusBadRequest, fmt.Sprintf("%s — %s (byte %d): use %s instead of %s", scope, field, fieldError.Offset, expected, fieldError.Value))
		return
	}
	var syntaxError *json.SyntaxError
	if errors.As(err, &syntaxError) {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("%s — JSON at byte %d: check commas and matching braces, and use double quotes around keys and strings", scope, syntaxError.Offset))
		return
	}
	writeError(w, http.StatusBadRequest, scope+" — Request body: provide a complete JSON object with double-quoted keys and matching braces")
}

func SetConfig(c *config.Config) error {
	if err := config.Validate(c); err != nil {
		return err
	}
	cfgMu.Lock()
	defer cfgMu.Unlock()
	cfg = config.Clone(c)
	return nil
}

func currentConfig() *config.Config {
	cfgMu.RLock()
	defer cfgMu.RUnlock()
	return config.Clone(cfg)
}

func changeConfig(change func(*config.Config) error) error {
	cfgMu.Lock()
	defer cfgMu.Unlock()
	next := config.Clone(cfg)
	if err := change(next); err != nil {
		return err
	}
	if err := config.Validate(next); err != nil {
		return err
	}
	cfg = next
	return nil
}

func configError(w http.ResponseWriter, err error) {
	status := http.StatusBadRequest
	if errors.Is(err, errEndpointNotFound) {
		status = http.StatusNotFound
	}
	writeError(w, status, err.Error())
}

func getConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, currentConfig())
}

func updateServer(w http.ResponseWriter, r *http.Request) {
	var s config.Server
	if err := json.NewDecoder(r.Body).Decode(&s); err != nil {
		writeDecodeError(w, "Server settings", err)
		return
	}
	if err := changeConfig(func(c *config.Config) error { c.Server = s; return nil }); err != nil {
		configError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, s)
}

func updateAuth(w http.ResponseWriter, r *http.Request) {
	var a config.Auth
	if err := json.NewDecoder(r.Body).Decode(&a); err != nil {
		writeDecodeError(w, "Authentication", err)
		return
	}
	if err := changeConfig(func(c *config.Config) error { c.Auth = a; return nil }); err != nil {
		configError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, a)
}

func listEndpoints(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, currentConfig().Endpoints)
}

func createEndpoint(w http.ResponseWriter, r *http.Request) {
	var ep config.Endpoint
	if err := json.NewDecoder(r.Body).Decode(&ep); err != nil {
		writeDecodeError(w, "Endpoint", err)
		return
	}
	if err := changeConfig(func(c *config.Config) error { c.Endpoints = append(c.Endpoints, ep); return nil }); err != nil {
		configError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, ep)
}

func updateEndpoint(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var ep config.Endpoint
	if err := json.NewDecoder(r.Body).Decode(&ep); err != nil {
		writeDecodeError(w, fmt.Sprintf("Endpoint %q", id), err)
		return
	}
	if err := changeConfig(func(c *config.Config) error {
		if ep.ID != id {
			return fmt.Errorf("Endpoint %q — ID (id): the ID cannot be changed by editing an endpoint; keep id set to %q, or create a new endpoint", id, id)
		}
		for i := range c.Endpoints {
			if c.Endpoints[i].ID == id {
				c.Endpoints[i] = ep
				return nil
			}
		}
		return errEndpointNotFound
	}); err != nil {
		configError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ep)
}

func deleteEndpoint(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := changeConfig(func(c *config.Config) error {
		for i := range c.Endpoints {
			if c.Endpoints[i].ID == id {
				c.Endpoints = append(c.Endpoints[:i], c.Endpoints[i+1:]...)
				return nil
			}
		}
		return errEndpointNotFound
	}); err != nil {
		configError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func startServer(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := mgr.Start(currentConfig()); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	}
}

func stopServer(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := mgr.Stop(); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	}
}

func serverStatus(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, mgr.Status(currentConfig()))
	}
}

func exportYAML(w http.ResponseWriter, r *http.Request) {
	data, err := config.Marshal(currentConfig())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "marshal failed")
		return
	}
	w.Header().Set("Content-Type", "text/yaml")
	w.Header().Set("Content-Disposition", "attachment; filename=mockery.yaml")
	w.WriteHeader(http.StatusOK)
	w.Write(data)
}

func importYAML(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body)
	if err != nil {
		writeError(w, http.StatusBadRequest, "YAML configuration: could not read the file contents; select the file again and retry the import")
		return
	}
	defer r.Body.Close()

	var newCfg config.Config
	if err := yaml.Unmarshal(body, &newCfg); err != nil {
		writeError(w, http.StatusBadRequest, "YAML configuration: "+err.Error()+". Check the indicated line's indentation and field types; use spaces instead of tabs")
		return
	}

	if err := SetConfig(&newCfg); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, currentConfig())
}

func getLogs(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, mgr.Logger().Entries())
	}
}

func clearLogs(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		mgr.Logger().Clear()
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	}
}
