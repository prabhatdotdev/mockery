package api

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/prabhatdotdev/mockery/internal/server"
)

func NewAPIRouter(mgr *server.Manager) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(middleware.Logger)
	r.Use(cors.AllowAll().Handler)

	r.Get("/api/config", getConfig)
	r.Put("/api/config/server", updateServer)
	r.Put("/api/config/auth", updateAuth)

	r.Get("/api/endpoints", listEndpoints)
	r.Post("/api/endpoints", createEndpoint)
	r.Put("/api/endpoints/{id}", updateEndpoint)
	r.Delete("/api/endpoints/{id}", deleteEndpoint)

	r.Post("/api/server/start", startServer(mgr))
	r.Post("/api/server/stop", stopServer(mgr))
	r.Get("/api/server/status", serverStatus(mgr))

	r.Get("/api/logs", getLogs(mgr))
	r.Delete("/api/logs", clearLogs(mgr))

	r.Get("/api/config/export", exportYAML)
	r.Post("/api/config/import", importYAML)

	return r
}
