package config

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

var validMethods = map[string]bool{
	"GET":     true,
	"POST":    true,
	"PUT":     true,
	"PATCH":   true,
	"DELETE":  true,
	"OPTIONS": true,
	"HEAD":    true,
}

func Validate(cfg *Config) error {
	if cfg == nil {
		return fmt.Errorf("config: required")
	}
	if cfg.Server.Port < 1 || cfg.Server.Port > 65535 {
		return fmt.Errorf("server.port: must be 1-65535")
	}
	if cfg.Server.Prefix != "" && !strings.HasPrefix(cfg.Server.Prefix, "/") {
		return fmt.Errorf("server.prefix: must be empty or start with /")
	}
	if err := validateLatency(cfg.Server.Latency); err != nil {
		return fmt.Errorf("server.latency: %w", err)
	}

	seenIDs := make(map[string]int)
	seenRoutes := make(map[string]bool)
	router := chi.NewRouter()
	for i, ep := range cfg.Endpoints {
		prefix := fmt.Sprintf("endpoints[%d]", i)

		if strings.TrimSpace(ep.ID) == "" {
			return fmt.Errorf("%s.id: required", prefix)
		}
		if prev, ok := seenIDs[ep.ID]; ok {
			return fmt.Errorf("%s.id: duplicate id %q (first seen at endpoints[%d])", prefix, ep.ID, prev)
		}
		seenIDs[ep.ID] = i

		if !strings.HasPrefix(ep.Path, "/") {
			return fmt.Errorf("%s.path: must start with /", prefix)
		}
		route := cfg.Server.Prefix + ep.Path
		if err := validateRoute(router, ep.Method, route); err != nil {
			return fmt.Errorf("%s.path: %w", prefix, err)
		}
		key := ep.Method + " " + route
		if seenRoutes[key] {
			return fmt.Errorf("%s.path: duplicate route %q", prefix, key)
		}
		seenRoutes[key] = true

		if !validMethods[ep.Method] {
			return fmt.Errorf("%s.method: must be one of GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD", prefix)
		}

		if len(ep.Cases) == 0 {
			return fmt.Errorf("%s.cases: at least one case required", prefix)
		}

		seenCases := make(map[string]bool)
		for j, c := range ep.Cases {
			cprefix := fmt.Sprintf("%s.cases[%d]", prefix, j)

			if strings.TrimSpace(c.ID) == "" {
				return fmt.Errorf("%s.id: required", cprefix)
			}
			if seenCases[c.ID] {
				return fmt.Errorf("%s.id: duplicate id %q", cprefix, c.ID)
			}
			seenCases[c.ID] = true

			if c.Response.Status < 100 || c.Response.Status > 599 {
				return fmt.Errorf("%s.response.status: must be 100-599", cprefix)
			}
			if c.Response.Latency != nil {
				if err := validateLatency(*c.Response.Latency); err != nil {
					return fmt.Errorf("%s.response.latency: %w", cprefix, err)
				}
			}
			for name, patterns := range map[string]map[string]string{"query": c.Match.Query, "headers": c.Match.Headers, "body": c.Match.Body} {
				for field, pattern := range patterns {
					if _, err := regexp.Compile(pattern); err != nil {
						return fmt.Errorf("%s.match.%s[%q]: invalid regex: %w", cprefix, name, field, err)
					}
				}
			}
			if _, err := json.Marshal(c.Response.Body); err != nil {
				return fmt.Errorf("%s.response.body: must be JSON encodable: %w", cprefix, err)
			}
		}
	}

	registered := 0
	_ = chi.Walk(router, func(string, string, http.Handler, ...func(http.Handler) http.Handler) error { registered++; return nil })
	if registered != len(cfg.Endpoints) {
		return fmt.Errorf("endpoints: conflicting route patterns; parameter names do not distinguish routes")
	}
	return nil
}

func validateLatency(latency Latency) error {
	if latency.Min < 0 || latency.Max < latency.Min {
		return fmt.Errorf("must satisfy 0 <= min <= max")
	}
	if int64(latency.Max) > math.MaxInt64/int64(time.Millisecond) {
		return fmt.Errorf("max exceeds the supported duration")
	}
	return nil
}

// Use the router's own parser so parameter and regex routes keep their semantics.
func validateRoute(router chi.Router, method, route string) (err error) {
	defer func() {
		if panicValue := recover(); panicValue != nil {
			err = fmt.Errorf("invalid route: %v", panicValue)
		}
	}()
	router.MethodFunc(method, route, func(http.ResponseWriter, *http.Request) {})
	return nil
}
