# Changelog

All notable changes to mockery will be documented in this file.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.0] - 2026-04-25

### Added

Backend:
- YAML schema with full type safety (Config, Server, Auth, Endpoint, Case, Match, Response, Latency, AuthToken)
- YAML parser: Load, Marshal, Validate
- Semantic validator with field-level error messages
- Request matcher engine: auth token, query params, headers, JSONPath body, priority ordering, first match wins
- Mock HTTP server (chi router) with CORS, per-case latency simulation, 404 fallback
- Server lifecycle manager: thread-safe start/stop without process restart
- Config REST API on :4000 with full CRUD for endpoints and cases, start/stop/status controls
- YAML import: POST /api/config/import
- YAML export: GET /api/config/export
- In-memory request logger (ring buffer, 500 entries max, newest first); GET /api/logs, DELETE /api/logs
- Cobra CLI with `serve` and `ui` commands
- `--version` flag injected via ldflags

Frontend:
- React 18 + Vite + Tailwind CSS 4
- Zustand global store synced to Go API
- ServerConfig panel: port, prefix, CORS, global latency
- AuthConfig panel: toggle, header, scheme, token list with add/delete
- EndpointList sidebar: method badges, selection state, add button
- EndpointEditor: method, path, description, case list
- CaseEditor: collapsible, priority, match builder, Monaco JSON editor, per-case latency override
- KeyValueBuilder: reusable key/value editor for query, headers, body, response headers
- Toolbar: Export YAML download + Import YAML upload
- LogPanel: auto-polling every 2s, method/status badges, latency, matched case name, clear action
- Embedded frontend in Go binary via `embed.FS` with SPA fallback

Infra:
- GitHub Actions CI: build + test on every push and PR to main
- GitHub Actions release: cross-compile linux/amd64, darwin/amd64, darwin/arm64, windows/amd64 binaries attached to GitHub Release on version tag push
- `make release` local cross-compile target
- MIT LICENSE
- README: install, quickstart (UI + CLI), YAML reference, match rules table, CLI flags, contributing guide
- CHANGELOG (this file)
- `.gitignore`

---

## [Unreleased]

### Planned
- Drag to reorder cases by priority
- Toast notifications on save/error
- Response templating (echo request fields)
- Request logging panel enhancements
- Homebrew formula
- GoReleaser integration
- Playwright automated screenshots

---

[0.1.0]: https://github.com/prabhatdotdev/mockery/releases/tag/v0.1.0
[Unreleased]: https://github.com/prabhatdotdev/mockery/compare/v0.1.0...HEAD
