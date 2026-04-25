package config

import (
	"fmt"
	"strings"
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
	if cfg.Server.Port < 1 || cfg.Server.Port > 65535 {
		return fmt.Errorf("server.port: must be 1-65535")
	}

	seenIDs := make(map[string]int)
	for i, ep := range cfg.Endpoints {
		prefix := fmt.Sprintf("endpoints[%d]", i)

		if strings.TrimSpace(ep.ID) == "" {
			return fmt.Errorf("%s.id: required", prefix)
		}
		if prev, ok := seenIDs[ep.ID]; ok {
			return fmt.Errorf("%s.id: duplicate id %q (first seen at endpoints[%d])", prefix, ep.ID, prev)
		}
		seenIDs[ep.ID] = i

		if strings.TrimSpace(ep.Path) == "" {
			return fmt.Errorf("%s.path: required", prefix)
		}

		if !validMethods[ep.Method] {
			return fmt.Errorf("%s.method: must be one of GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD", prefix)
		}

		if len(ep.Cases) == 0 {
			return fmt.Errorf("%s.cases: at least one case required", prefix)
		}

		for j, c := range ep.Cases {
			cprefix := fmt.Sprintf("%s.cases[%d]", prefix, j)

			if strings.TrimSpace(c.ID) == "" {
				return fmt.Errorf("%s.id: required", cprefix)
			}

			if c.Response.Status == 0 {
				return fmt.Errorf("%s.response.status: required", cprefix)
			}
		}
	}

	return nil
}
