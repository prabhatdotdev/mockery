package api

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"
	"gopkg.in/yaml.v3"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/server"
)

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

func SetConfig(c *config.Config) { cfg = c }

func getConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, cfg)
}

func updateServer(w http.ResponseWriter, r *http.Request) {
	var s config.Server
	if err := json.NewDecoder(r.Body).Decode(&s); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	cfg.Server = s
	writeJSON(w, http.StatusOK, s)
}

func updateAuth(w http.ResponseWriter, r *http.Request) {
	var a config.Auth
	if err := json.NewDecoder(r.Body).Decode(&a); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	cfg.Auth = a
	writeJSON(w, http.StatusOK, a)
}

func listEndpoints(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, cfg.Endpoints)
}

func createEndpoint(w http.ResponseWriter, r *http.Request) {
	var ep config.Endpoint
	if err := json.NewDecoder(r.Body).Decode(&ep); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	cfg.Endpoints = append(cfg.Endpoints, ep)
	writeJSON(w, http.StatusCreated, ep)
}

func updateEndpoint(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var ep config.Endpoint
	if err := json.NewDecoder(r.Body).Decode(&ep); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	for i := range cfg.Endpoints {
		if cfg.Endpoints[i].ID == id {
			cfg.Endpoints[i] = ep
			writeJSON(w, http.StatusOK, ep)
			return
		}
	}
	writeError(w, http.StatusNotFound, "endpoint not found")
}

func deleteEndpoint(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	for i := range cfg.Endpoints {
		if cfg.Endpoints[i].ID == id {
			cfg.Endpoints = append(cfg.Endpoints[:i], cfg.Endpoints[i+1:]...)
			writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
			return
		}
	}
	writeError(w, http.StatusNotFound, "endpoint not found")
}

func startServer(mgr *server.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := mgr.Start(cfg); err != nil {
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
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"running": mgr.IsRunning(),
			"port":    cfg.Server.Port,
		})
	}
}

func exportYAML(w http.ResponseWriter, r *http.Request) {
	data, err := config.Marshal(cfg)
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
		writeError(w, http.StatusBadRequest, "read body failed")
		return
	}
	defer r.Body.Close()

	var newCfg config.Config
	if err := yaml.Unmarshal(body, &newCfg); err != nil {
		writeError(w, http.StatusBadRequest, "invalid yaml: "+err.Error())
		return
	}

	if err := config.Validate(&newCfg); err != nil {
		writeError(w, http.StatusBadRequest, "validation failed: "+err.Error())
		return
	}

	*cfg = newCfg
	writeJSON(w, http.StatusOK, cfg)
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
