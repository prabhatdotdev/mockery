package server

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
	"github.com/prabhatdotdev/mockery/internal/matcher"
)

func NewMockRouter(cfg *config.Config, log *logger.Logger) (http.Handler, error) {
	if err := config.Validate(cfg); err != nil {
		return nil, err
	}
	cfg = config.Clone(cfg)
	r := chi.NewRouter()
	r.Use(middleware.Recoverer)

	if cfg.Server.CORS.Enabled {
		r.Use(cors.Handler(cors.Options{
			AllowedOrigins: cfg.Server.CORS.Origins,
			AllowedMethods: []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"},
			AllowedHeaders: []string{"*"},
		}))
	}

	for _, ep := range cfg.Endpoints {
		route := cfg.Server.Prefix + ep.Path
		r.MethodFunc(ep.Method, route, makeHandler(ep, cfg, log))
	}

	return r, nil
}

type responseRecorder struct {
	http.ResponseWriter
	status  int
	written bool
}

func (rr *responseRecorder) WriteHeader(code int) {
	if !rr.written {
		rr.status = code
		rr.written = true
		rr.ResponseWriter.WriteHeader(code)
	}
}

func (rr *responseRecorder) Write(b []byte) (int, error) {
	if !rr.written {
		rr.status = http.StatusOK
		rr.written = true
	}
	return rr.ResponseWriter.Write(b)
}

func makeHandler(ep config.Endpoint, cfg *config.Config, log *logger.Logger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		c, ok := matcher.FindCase(r, ep, cfg.Auth)

		matchedCase := "no match"
		if ok {
			matchedCase = c.Name
		}

		rr := &responseRecorder{ResponseWriter: w, status: http.StatusOK}

		if !ok {
			rr.Header().Set("Content-Type", "application/json")
			rr.WriteHeader(http.StatusNotFound)
			json.NewEncoder(rr).Encode(map[string]interface{}{
				"error":    "no matching case",
				"endpoint": ep.ID,
			})
		} else {
			latency := cfg.Server.Latency
			if c.Response.Latency != nil {
				latency = *c.Response.Latency
			}
			if latency.Max > 0 {
				delay := int64(latency.Min) + rand.Int63n(int64(latency.Max)-int64(latency.Min)+1)
				timer := time.NewTimer(time.Duration(delay) * time.Millisecond)
				defer timer.Stop()
				select {
				case <-timer.C:
				case <-r.Context().Done():
					return
				}
			}

			for k, v := range c.Response.Headers {
				rr.Header().Set(k, v)
			}

			if c.Response.Body != nil {
				if rr.Header().Get("Content-Type") == "" {
					rr.Header().Set("Content-Type", "application/json")
				}
			}

			rr.WriteHeader(c.Response.Status)

			if c.Response.Body != nil {
				if err := json.NewEncoder(rr).Encode(c.Response.Body); err != nil {
					fmt.Fprintf(rr, `{"error":"encode body: %s"}`, err)
				}
			}
		}

		elapsed := time.Since(start).Milliseconds()

		queryParams := make(map[string]string)
		for k, v := range r.URL.Query() {
			if len(v) > 0 {
				queryParams[k] = v[0]
			}
		}

		reqHeaders := make(map[string]string)
		for k, v := range r.Header {
			if len(v) > 0 {
				value := v[0]
				if strings.EqualFold(k, "Authorization") || strings.EqualFold(k, "Proxy-Authorization") ||
					strings.EqualFold(k, "Cookie") || (cfg.Auth.Header != "" && strings.EqualFold(k, cfg.Auth.Header)) {
					value = "[REDACTED]"
				}
				reqHeaders[k] = value
			}
		}

		log.Add(logger.LogEntry{
			Timestamp:   time.Now(),
			Method:      r.Method,
			Path:        r.URL.Path,
			Status:      rr.status,
			MatchedCase: matchedCase,
			Latency:     elapsed,
			QueryParams: queryParams,
			ReqHeaders:  reqHeaders,
		})
	}
}
