# Changelog

All notable changes to mockery will be documented in this file.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Planned

- Drag to reorder cases by priority
- Response templating (echo request fields)
- Request logging panel enhancements
- Homebrew formula
- GoReleaser integration

---

## [0.2.0] - 2026-10-30

### Added

- Example project, helpful empty states, and copyable requests for a first successful mock response.
- Distinct Saving, Saved, Save failed, and Restart required feedback, with retry actions that preserve edits.
- Repeatable `make test` acceptance checklist covering frontend lint, store/API regression tests, Go race tests, and production browser flows.
- Browser checks for settings navigation, editing, save recovery, validation, restarting, keyboard navigation, contrast, and layouts at laptop, desktop, wide desktop, and mobile sizes.
- Browser failure screenshots, traces, and HTML reports uploaded by CI.
- Native release-binary smoke tests on Linux, Windows, and both macOS architectures, including version, YAML serving, example loading, saving, restart activation, and redacted request logs.

### Changed

- Redesigned the API workspace with graphite navigation, a white editing area, and a tabbed case editor.
- Improved keyboard navigation, visible focus, focus restoration, readable contrast, and responsive layouts.
- Validation messages identify the endpoint, case, or field and explain how to correct the value; invalid JSON remains editable until corrected.
- Release builds and publishing now require the shared acceptance workflow to pass. RC, alpha, beta, and other prerelease tags publish as prereleases; build metadata does not change classification.
- Source builds report `v0.2.0` by default; release builds continue to use the version injected from their tag.
- Installation and contributor instructions now include frontend dependencies, embedded asset builds, and regression checks.

### Fixed

- Serialized autosaves preserve newer edits and support retrying failed saves, imports, and endpoint actions.
- Running servers retain an isolated configuration snapshot until restart; rejected saves block activation and status reports the active port and pending changes accurately.
- Configuration updates validate atomically, and listener startup and serving failures are reported correctly.
- Disabling authentication ignores token rules while preserving query, header, and body matching; restarting applies the toggle and reenabling authentication restores token checks.
- Stopping a server closes its bound listener even when the serving goroutine has not started.
- Body matching examples use GJSON paths while retaining compatibility with legacy `$.` prefixes.

### Security

- Bound the management listener to loopback and added Host and browser-origin checks while preserving local CLI and Vite development access.
- Redact Authorization, Proxy-Authorization, Cookie, and the configured authentication header before storing request logs, including failed matches and disabled authentication. `/api/logs` returns the sanitized values.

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

[Unreleased]: https://github.com/prabhatdotdev/mockery/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/prabhatdotdev/mockery/releases/tag/v0.2.0
[0.1.0]: https://github.com/prabhatdotdev/mockery/releases/tag/v0.1.0
