package config

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"regexp"
	"sort"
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
		return fmt.Errorf("Configuration: provide a YAML document with server settings and an endpoints list")
	}
	if cfg.Server.Port < 1 || cfg.Server.Port > 65535 {
		return fmt.Errorf("Server settings — Port (server.port): enter a whole number from 1 to 65535, for example 8080")
	}
	if cfg.Server.Prefix != "" && !strings.HasPrefix(cfg.Server.Prefix, "/") {
		return fmt.Errorf("Server settings — API prefix (server.prefix): start the prefix with /, for example /api, or leave it empty")
	}
	if err := validateLatency(cfg.Server.Latency, "server.latency"); err != nil {
		return fmt.Errorf("Server settings — %w", err)
	}

	seenIDs := make(map[string]int)
	seenRoutes := make(map[string]int)
	router := chi.NewRouter()
	for i, ep := range cfg.Endpoints {
		prefix := endpointLabel(i, ep)

		if strings.TrimSpace(ep.ID) == "" {
			return fmt.Errorf("%s — ID (id): provide a non-empty, unique endpoint ID in the YAML configuration", prefix)
		}
		if prev, ok := seenIDs[ep.ID]; ok {
			return fmt.Errorf("%s — ID (id): %q is already used by %s; give each endpoint a different ID", prefix, ep.ID, endpointLabel(prev, cfg.Endpoints[prev]))
		}
		seenIDs[ep.ID] = i

		if !strings.HasPrefix(ep.Path, "/") {
			return fmt.Errorf("%s — Endpoint path (path): start the path with /, for example /users", prefix)
		}
		if !validMethods[ep.Method] {
			return fmt.Errorf("%s — HTTP method (method): choose GET, POST, PUT, PATCH, DELETE, OPTIONS or HEAD in uppercase", prefix)
		}
		route := cfg.Server.Prefix + ep.Path
		if err := validateRoute(router, ep.Method, route); err != nil {
			return fmt.Errorf("%s — Route (server.prefix + path): %w; close route parameters like {id}, use a valid regex in {id:pattern}, and place * only at the end", prefix, err)
		}
		key := ep.Method + " " + route
		if prev, exists := seenRoutes[key]; exists {
			return fmt.Errorf("%s — Endpoint path (path): route %q is already used by %s; change the method or path so each route is unique", prefix, key, endpointLabel(prev, cfg.Endpoints[prev]))
		}
		seenRoutes[key] = i

		if len(ep.Cases) == 0 {
			return fmt.Errorf("%s — Response cases (cases): add at least one case using Add case, then set its status code", prefix)
		}

		seenCases := make(map[string]int)
		for j, c := range ep.Cases {
			name := c.Name
			if name == "" {
				name = c.ID
			}
			cprefix := fmt.Sprintf("%s, case #%d %q", prefix, j+1, name)

			if strings.TrimSpace(c.ID) == "" {
				return fmt.Errorf("%s — Case ID (id): provide a non-empty ID in the YAML configuration", cprefix)
			}
			if prev, exists := seenCases[c.ID]; exists {
				return fmt.Errorf("%s — Case ID (id): %q is already used by case #%d; give each case in this endpoint a different ID", cprefix, c.ID, prev+1)
			}
			seenCases[c.ID] = j

			if c.Response.Status < 100 || c.Response.Status > 599 {
				return fmt.Errorf("%s — Status code (response.status): enter a whole number from 100 to 599, for example 200 (received %d)", cprefix, c.Response.Status)
			}
			if c.Response.Latency != nil {
				if err := validateLatency(*c.Response.Latency, "response.latency"); err != nil {
					return fmt.Errorf("%s — %w", cprefix, err)
				}
			}
			for _, group := range []struct {
				name     string
				patterns map[string]string
			}{{"query", c.Match.Query}, {"headers", c.Match.Headers}, {"body", c.Match.Body}} {
				fields := make([]string, 0, len(group.patterns))
				for field := range group.patterns {
					fields = append(fields, field)
				}
				sort.Strings(fields)
				for _, field := range fields {
					if _, err := regexp.Compile(group.patterns[field]); err != nil {
						return fmt.Errorf("%s — Match rules (match.%s[%q]): fix the regular expression: %v; for example, ^admin$ matches only admin", cprefix, group.name, field, err)
					}
				}
			}
			if _, err := json.Marshal(c.Response.Body); err != nil {
				return fmt.Errorf("%s — Response body (response.body): use JSON-compatible values and string keys in objects; %w", cprefix, err)
			}
		}
	}

	if routeCount(router) != len(cfg.Endpoints) {
		// Only replay invalid configurations to locate the route that overwrites an earlier one.
		probe := chi.NewRouter()
		for i, ep := range cfg.Endpoints {
			_ = validateRoute(probe, ep.Method, cfg.Server.Prefix+ep.Path)
			if routeCount(probe) != i+1 {
				conflict := "an earlier " + ep.Method + " endpoint"
				for j, previous := range cfg.Endpoints[:i] {
					if previous.Method != ep.Method {
						continue
					}
					pair := chi.NewRouter()
					_ = validateRoute(pair, previous.Method, cfg.Server.Prefix+previous.Path)
					_ = validateRoute(pair, ep.Method, cfg.Server.Prefix+ep.Path)
					if routeCount(pair) == 1 {
						conflict = endpointLabel(j, previous)
						break
					}
				}
				return fmt.Errorf("%s — Endpoint path (path): this pattern conflicts with %s; change a literal path segment or the method, since renaming a parameter does not create a different route", endpointLabel(i, ep), conflict)
			}
		}
	}
	return nil
}

func endpointLabel(index int, ep Endpoint) string {
	return fmt.Sprintf("Endpoint #%d (%s %s)", index+1, ep.Method, ep.Path)
}

func routeCount(router chi.Router) int {
	count := 0
	_ = chi.Walk(router, func(string, string, http.Handler, ...func(http.Handler) http.Handler) error { count++; return nil })
	return count
}

func validateLatency(latency Latency, field string) error {
	if latency.Min < 0 {
		return fmt.Errorf("Minimum latency (%s.min): enter a whole number of milliseconds greater than or equal to 0", field)
	}
	if latency.Max < latency.Min {
		return fmt.Errorf("Maximum latency (%s.max): enter a value greater than or equal to the minimum (%d ms)", field, latency.Min)
	}
	if int64(latency.Max) > math.MaxInt64/int64(time.Millisecond) {
		return fmt.Errorf("Maximum latency (%s.max): enter a value no greater than %d ms", field, math.MaxInt64/int64(time.Millisecond))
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
