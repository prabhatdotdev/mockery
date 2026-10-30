package config

import (
	"testing"
)

func validConfig() *Config {
	return &Config{Server: Server{Port: 8080, Prefix: "/api"}, Endpoints: []Endpoint{{ID: "users", Method: "GET", Path: "/users", Cases: []Case{{ID: "ok", Response: Response{Status: 200, Body: map[string]any{"ok": true}}}}}}}
}

func TestValidateRejectsUnsafeConfiguration(t *testing.T) {
	tests := map[string]func(*Config){
		"port":                 func(c *Config) { c.Server.Port = 65536 },
		"prefix":               func(c *Config) { c.Server.Prefix = "api" },
		"negative latency":     func(c *Config) { c.Server.Latency.Min = -1 },
		"inverted latency":     func(c *Config) { c.Server.Latency = Latency{Min: 10, Max: 1} },
		"case latency":         func(c *Config) { c.Endpoints[0].Cases[0].Response.Latency = &Latency{Min: 10, Max: 1} },
		"missing slash":        func(c *Config) { c.Endpoints[0].Path = "users" },
		"broken parameter":     func(c *Config) { c.Endpoints[0].Path = "/users/{id" },
		"broken route regex":   func(c *Config) { c.Endpoints[0].Path = "/users/{id:(}" },
		"misplaced wildcard":   func(c *Config) { c.Endpoints[0].Path = "/users/*/suffix" },
		"low status":           func(c *Config) { c.Endpoints[0].Cases[0].Response.Status = 99 },
		"high status":          func(c *Config) { c.Endpoints[0].Cases[0].Response.Status = 600 },
		"invalid query regex":  func(c *Config) { c.Endpoints[0].Cases[0].Match.Query = map[string]string{"role": "["} },
		"invalid header regex": func(c *Config) { c.Endpoints[0].Cases[0].Match.Headers = map[string]string{"X-Id": "["} },
		"invalid body regex":   func(c *Config) { c.Endpoints[0].Cases[0].Match.Body = map[string]string{"role": "["} },
		"duplicate route":      func(c *Config) { ep := c.Endpoints[0]; ep.ID = "another"; c.Endpoints = append(c.Endpoints, ep) },
		"duplicate case":       func(c *Config) { c.Endpoints[0].Cases = append(c.Endpoints[0].Cases, c.Endpoints[0].Cases[0]) },
		"non JSON body":        func(c *Config) { c.Endpoints[0].Cases[0].Response.Body = map[any]any{1: "value"} },
	}
	tests["aliased parameter route"] = func(c *Config) {
		c.Endpoints[0].Path = "/users/{id}"
		ep := c.Endpoints[0]
		ep.ID = "other"
		ep.Path = "/users/{name}"
		c.Endpoints = append(c.Endpoints, ep)
	}
	tests["aliased regex route"] = func(c *Config) {
		c.Endpoints[0].Path = "/users/{id:[0-9]+}"
		ep := c.Endpoints[0]
		ep.ID = "other"
		ep.Path = "/users/{name:^[0-9]+$}"
		c.Endpoints = append(c.Endpoints, ep)
	}
	for name, mutate := range tests {
		t.Run(name, func(t *testing.T) {
			c := validConfig()
			mutate(c)
			if err := Validate(c); err == nil {
				t.Fatal("unsafe config accepted")
			}
		})
	}
	if err := Validate(nil); err == nil {
		t.Fatal("nil config accepted")
	}
}

func TestValidatePreservesParameterRoutesAndLatencyBounds(t *testing.T) {
	for _, path := range []string{"/users/{id}", "/users/{id:[0-9]{2,3}}", "/files/*"} {
		c := validConfig()
		c.Endpoints[0].Path = path
		c.Server.Latency = Latency{Min: 10, Max: 10}
		if err := Validate(c); err != nil {
			t.Errorf("valid path %q rejected: %v", path, err)
		}
	}
	c := validConfig()
	c.Endpoints = nil
	if err := Validate(c); err != nil {
		t.Fatal("empty workspace should be valid:", err)
	}
}

func TestCloneOwnsNestedMutableDataAndPreservesNumbers(t *testing.T) {
	c := validConfig()
	c.Server.CORS.Origins = []string{"http://localhost:3000"}
	c.Auth.Tokens = []AuthToken{{Label: "admin", Value: "secret"}}
	c.Endpoints[0].Cases[0].Match.Query = map[string]string{"role": "admin"}
	c.Endpoints[0].Cases[0].Response.Latency = &Latency{Min: 1, Max: 2}
	c.Endpoints[0].Cases[0].Response.Body = map[string]any{"rows": []any{map[string]any{"id": int64(9007199254740993)}}}
	snapshot := Clone(c)
	c.Server.CORS.Origins[0] = "changed"
	c.Auth.Tokens[0].Value = "changed"
	c.Endpoints[0].Cases[0].Match.Query["role"] = "changed"
	c.Endpoints[0].Cases[0].Response.Latency.Max = 100
	c.Endpoints[0].Cases[0].Response.Body.(map[string]any)["rows"].([]any)[0].(map[string]any)["id"] = 0
	if snapshot.Server.CORS.Origins[0] != "http://localhost:3000" || snapshot.Auth.Tokens[0].Value != "secret" || snapshot.Endpoints[0].Cases[0].Match.Query["role"] != "admin" || snapshot.Endpoints[0].Cases[0].Response.Latency.Max != 2 {
		t.Fatal("snapshot shares mutable config fields")
	}
	if got := snapshot.Endpoints[0].Cases[0].Response.Body.(map[string]any)["rows"].([]any)[0].(map[string]any)["id"]; got != int64(9007199254740993) {
		t.Fatalf("body value or precision changed: %v", got)
	}
	c.Endpoints[0].Cases[0].Response.Body = map[string]string{"name": "Alice"}
	snapshot = Clone(c)
	c.Endpoints[0].Cases[0].Response.Body.(map[string]string)["name"] = "changed"
	if snapshot.Endpoints[0].Cases[0].Response.Body.(map[string]string)["name"] != "Alice" {
		t.Fatal("typed body map aliases input")
	}
}
