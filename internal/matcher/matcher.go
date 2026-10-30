package matcher

import (
	"bytes"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strings"

	"github.com/tidwall/gjson"

	"github.com/prabhatdotdev/mockery/internal/config"
)

func FindCase(r *http.Request, endpoint config.Endpoint, auth config.Auth) (*config.Case, bool) {
	cases := make([]config.Case, len(endpoint.Cases))
	copy(cases, endpoint.Cases)

	sort.Slice(cases, func(i, j int) bool {
		return cases[i].Priority < cases[j].Priority
	})

	for i := range cases {
		if matchCase(r, &cases[i], auth) {
			return &cases[i], true
		}
	}

	return nil, false
}

func matchCase(r *http.Request, c *config.Case, auth config.Auth) bool {
	if auth.Enabled && c.Match.Auth != "" {
		if !matchAuth(r, c.Match.Auth, auth) {
			return false
		}
	}

	for key, pattern := range c.Match.Query {
		value := r.URL.Query().Get(key)
		if !matchPattern(value, pattern) {
			return false
		}
	}

	for key, pattern := range c.Match.Headers {
		value := r.Header.Get(key)
		if !matchPattern(value, pattern) {
			return false
		}
	}

	if len(c.Match.Body) > 0 {
		if r.Body == nil {
			return false
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			return false
		}
		r.Body = io.NopCloser(bytes.NewReader(body))

		bodyStr := string(body)
		for path, pattern := range c.Match.Body {
			// Keep configs from earlier JSONPath examples working; GJSON is canonical.
			result := gjson.Get(bodyStr, strings.TrimPrefix(path, "$.")).String()
			if !matchPattern(result, pattern) {
				return false
			}
		}
	}

	return true
}

func matchAuth(r *http.Request, requiredLabel string, auth config.Auth) bool {
	authHeader := r.Header.Get(auth.Header)
	if authHeader == "" {
		return false
	}

	if auth.Scheme != "" {
		prefix := auth.Scheme + " "
		if !strings.HasPrefix(authHeader, prefix) {
			return false
		}
		authHeader = strings.TrimPrefix(authHeader, prefix)
	}

	for _, token := range auth.Tokens {
		if token.Label == requiredLabel && token.Value == authHeader {
			return true
		}
	}

	return false
}

func matchPattern(value, pattern string) bool {
	matched, err := regexp.MatchString(pattern, value)
	if err != nil {
		return false
	}
	return matched
}
