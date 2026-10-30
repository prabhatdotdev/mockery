package config

import (
	"strings"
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

func TestValidationMessagesIdentifyLocationAndCorrection(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*Config)
		want   []string
	}{
		{"port", func(c *Config) { c.Server.Port = 0 }, []string{"Server settings", "server.port", "1 to 65535", "8080"}},
		{"prefix", func(c *Config) { c.Server.Prefix = "api" }, []string{"server.prefix", "start the prefix with /", "leave it empty"}},
		{"minimum latency", func(c *Config) { c.Server.Latency.Min = -1 }, []string{"server.latency.min", "greater than or equal to 0"}},
		{"maximum latency", func(c *Config) { c.Server.Latency = Latency{Min: 10, Max: 1} }, []string{"server.latency.max", "minimum (10 ms)"}},
		{"endpoint ID", func(c *Config) { c.Endpoints[0].ID = "" }, []string{"Endpoint #1 (GET /users)", "ID (id)", "non-empty, unique endpoint ID"}},
		{"method", func(c *Config) { c.Endpoints[0].Method = "get" }, []string{"Endpoint #1 (get /users)", "HTTP method", "uppercase"}},
		{"path", func(c *Config) { c.Endpoints[0].Path = "users" }, []string{"Endpoint #1 (GET users)", "Endpoint path", "start the path with /"}},
		{"route syntax", func(c *Config) { c.Endpoints[0].Path = "/users/{id" }, []string{"Endpoint #1 (GET /users/{id)", "Route (server.prefix + path)", "close route parameters like {id}"}},
		{"no cases", func(c *Config) { c.Endpoints[0].Cases = nil }, []string{"Endpoint #1 (GET /users)", "Response cases", "Add case"}},
		{"case ID", func(c *Config) { c.Endpoints[0].Cases[0].ID = "" }, []string{"case #1", "Case ID (id)", "non-empty ID"}},
		{"status", func(c *Config) { c.Endpoints[0].Cases[0].Response.Status = 999 }, []string{"Endpoint #1 (GET /users)", `case #1 "Admin users"`, "response.status", "100 to 599", "received 999"}},
		{"case latency", func(c *Config) { c.Endpoints[0].Cases[0].Response.Latency = &Latency{Min: 20, Max: 2} }, []string{`case #1 "Admin users"`, "response.latency.max", "minimum (20 ms)"}},
		{"regex", func(c *Config) { c.Endpoints[0].Cases[0].Match.Query = map[string]string{"role": "["} }, []string{"Endpoint #1 (GET /users)", `case #1 "Admin users"`, `match.query["role"]`, "regular expression", "^admin$"}},
		{"duplicate ID", func(c *Config) { ep := c.Endpoints[0]; ep.Path = "/other"; c.Endpoints = append(c.Endpoints, ep) }, []string{"Endpoint #2 (GET /other)", "already used by Endpoint #1 (GET /users)", "different ID"}},
		{"duplicate route", func(c *Config) { ep := c.Endpoints[0]; ep.ID = "another"; c.Endpoints = append(c.Endpoints, ep) }, []string{"Endpoint #2 (GET /users)", "already used by Endpoint #1 (GET /users)", "change the method or path"}},
		{"duplicate case", func(c *Config) { c.Endpoints[0].Cases = append(c.Endpoints[0].Cases, c.Endpoints[0].Cases[0]) }, []string{`case #2 "Admin users"`, "already used by case #1", "different ID"}},
		{"alias route", func(c *Config) {
			c.Endpoints[0].Path = "/users/{id}"
			ep := c.Endpoints[0]
			ep.ID = "other"
			ep.Path = "/users/{name}"
			c.Endpoints = append(c.Endpoints, ep)
		}, []string{"Endpoint #2 (GET /users/{name})", "conflicts with Endpoint #1 (GET /users/{id})", "change a literal path segment", "renaming a parameter"}},
		{"response body", func(c *Config) { c.Endpoints[0].Cases[0].Response.Body = map[any]any{1: "value"} }, []string{`case #1 "Admin users"`, "response.body", "JSON-compatible", "string keys"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := validConfig()
			c.Endpoints[0].Cases[0].Name = "Admin users"
			tt.mutate(c)
			err := Validate(c)
			if err == nil {
				t.Fatal("invalid configuration accepted")
			}
			for _, part := range tt.want {
				if !strings.Contains(err.Error(), part) {
					t.Errorf("message %q is missing %q", err, part)
				}
			}
		})
	}
}

func TestRegexValidationReportsTheSameFieldUntilCorrected(t *testing.T) {
	c := validConfig()
	c.Endpoints[0].Cases[0].Match.Query = map[string]string{"z": "[", "a": "["}
	c.Endpoints[0].Cases[0].Match.Headers = map[string]string{"X-Id": "["}
	for i := 0; i < 20; i++ {
		err := Validate(c)
		if err == nil || !strings.Contains(err.Error(), `match.query["a"]`) {
			t.Fatalf("expected the first query field, got %v", err)
		}
	}
	c.Endpoints[0].Cases[0].Match.Query["a"] = "^admin$"
	if err := Validate(c); err == nil || !strings.Contains(err.Error(), `match.query["z"]`) {
		t.Fatalf("expected the next query field, got %v", err)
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
