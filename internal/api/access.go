package api

import (
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

// Management is local-only. The fixed Vite origin supports the development proxy.
func managementAccess(port int) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			host, ok := localURL("http://" + r.Host)
			if !ok || host.Host != r.Host || urlPort(host) != port || host.Path != "" || host.RawQuery != "" || host.Fragment != "" {
				writeError(w, http.StatusForbidden, "management host is not allowed")
				return
			}
			trusted := false
			if values, present := r.Header["Origin"]; present {
				if len(values) == 1 {
					origin, valid := localURL(values[0])
					trusted = valid && values[0] == "http://"+origin.Host && (urlPort(origin) == port || urlPort(origin) == 5173)
				}
			} else if values, present := r.Header["Referer"]; present {
				if len(values) == 1 {
					referer, valid := localURL(values[0])
					trusted = valid && (urlPort(referer) == port || urlPort(referer) == 5173)
				}
			} else {
				site := r.Header.Get("Sec-Fetch-Site")
				trusted = site == "" || site == "none" || site == "same-origin"
			}
			if !trusted {
				writeError(w, http.StatusForbidden, "management origin is not allowed")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func localURL(raw string) (*url.URL, bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "http" || u.User != nil || u.Opaque != "" || u.Host == "" {
		return nil, false
	}
	host := strings.ToLower(u.Hostname())
	ip := net.ParseIP(host)
	if host != "localhost" && (ip == nil || !ip.IsLoopback()) {
		return nil, false
	}
	if port := urlPort(u); port < 1 || port > 65535 {
		return nil, false
	}
	return u, true
}

func urlPort(u *url.URL) int {
	if u.Port() == "" {
		return 80
	}
	port, err := strconv.Atoi(u.Port())
	if err != nil {
		return 0
	}
	return port
}
