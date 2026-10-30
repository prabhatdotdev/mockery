# mockery

![Go Version](https://img.shields.io/badge/Go-1.26.2-blue)
![License](https://img.shields.io/badge/License-MIT-green)
[![CI](https://github.com/prabhatdotdev/mockery/actions/workflows/ci.yml/badge.svg)](https://github.com/prabhatdotdev/mockery/actions/workflows/ci.yml)

A lightweight mock REST server for frontend developers and API designers. Define endpoints, match rules, and responses in YAML or via the built-in browser UI. Single binary. No runtime dependencies.

---

## What is mockery?

mockery is a standalone mock HTTP server that lets you define REST API endpoints and their responses declaratively. You can configure it in two ways:

- **Browser UI** (`mockery ui`) — a visual editor to build endpoints, cases, and responses
- **YAML config** (`mockery serve --config mockery.yaml`) — version-controlled, CI-friendly configuration

Each endpoint can have multiple **cases** with priority-ordered match rules (auth token, query params, headers, JSON body fields). The first matching case wins, making it easy to simulate different API behaviors for different request scenarios.

---

## Features

- **Visual Workspace** — Sidebar navigation for endpoints, server settings, authentication, and request logs, with a tabbed case editor
- **Quick Start** — Load a working Tasks API example and copy a cURL request to get your first response
- **Clear Save Feedback** — Saving, Saved, Save failed, and Restart required states; retry failed saves while keeping your edits
- **YAML-First** — Store config in version control, share across teams, deploy to CI
- **Request Matching** — Match by auth token, query parameters, request headers, and JSON body fields (GJSON paths)
- **Priority-Ordered Cases** — Lower priority number = evaluated first; perfect for catch-all fallbacks
- **Actionable Validation** — Errors identify the endpoint, case, or field and explain how to correct it
- **Response Latency Simulation** — Simulate real-world network delay per case
- **CORS Support** — Built-in CORS configuration for frontend development
- **Request Logs** — Inspect status, matched case, and latency; credential headers are redacted before storage
- **Keyboard and Layout Support** — Visible focus, keyboard tab controls, focus restoration, and layouts checked across laptop, desktop, and mobile sizes
- **Import / Export YAML** — Round-trip between UI and config files
- **Single Binary** — Embedded frontend; no separate web server or runtime to install
- **Cross-Platform** — Pre-built binaries for macOS (Intel & Apple Silicon), Linux, and Windows

See the [changelog](CHANGELOG.md) for the complete 0.2.0 changes.

---

## Installation

### Download a Pre-built Binary

Choose a release from [GitHub Releases](https://github.com/prabhatdotdev/mockery/releases). The downloads below use the latest stable release; RC, alpha, and beta builds are listed separately as prereleases.

| Platform | Asset |
| --- | --- |
| macOS, Apple Silicon | `mockery-darwin-arm64` |
| macOS, Intel | `mockery-darwin-amd64` |
| Linux, x86-64 | `mockery-linux-amd64` |
| Windows, x86-64 | `mockery-windows-amd64.exe` |

```bash
# macOS (Apple Silicon)
curl -L -o mockery https://github.com/prabhatdotdev/mockery/releases/latest/download/mockery-darwin-arm64
chmod +x mockery

# Linux
wget https://github.com/prabhatdotdev/mockery/releases/latest/download/mockery-linux-amd64 -O mockery
chmod +x mockery
```

### Verify Installation

```bash
./mockery --version
# mockery version v0.2.0
```

The version reflects the downloaded release tag. Local source builds default to `v0.2.0`.

To compile locally, follow [Building from Source](#building-from-source). The frontend must be built before it can be embedded in the Go binary.

---

## How to Use

### UI Mode

Launch the browser-based configuration UI and mock server manager.

```bash
./mockery ui
```

The UI opens automatically at `http://127.0.0.1:4000`. Use `./mockery ui --no-open` to start it without opening a browser.

![First-run workspace](docs/screenshots/getting-started.png)

**Get your first response:**

1. In an empty workspace, choose **Load example project**. This adds `GET /tasks` (200) and `POST /tasks` (201) with static JSON responses and no token requirement, using your existing port and API prefix.
2. Wait for **Saved**, then choose **Start server**.
3. Select `GET /tasks`, choose **Copy request** under **Try this endpoint**, and run the command in your terminal.
4. Open **Request logs** to see the status, matched case, and latency.
5. Customize the endpoints and response cases, or use **Server settings** and **Authentication** in the sidebar. Choose **Restart server** when prompted to activate saved changes.
6. Choose **Export YAML** to keep a copy of your configuration. Use **Import YAML**, or launch `./mockery ui --config mockery.yaml`, to load it later.

You can also choose **Create an endpoint** to start from scratch. For endpoints with route parameters or match rules, replace placeholders and add the required tokens, query parameters, headers, or body fields to the copied request. The example responses are static; creating a task does not change the task list.

**Saving and running are separate:**

| Feedback | Meaning and next step |
| --- | --- |
| **Saving…** | The UI is saving your draft. Wait before starting or restarting. |
| **Saved** | The management process has accepted the draft. Export YAML to keep it between sessions. |
| **Save failed** | Edits remain in the current browser session. Correct the reported field or choose **Retry save**; unresolved save failures block starting and restarting. |
| **Restart required** | The saved draft differs from the running configuration. Choose **Restart server** to apply it. |

A running mock API keeps an isolated snapshot until restart, including its active port, prefix, and authentication settings. The top bar continues to show the active port while edits are pending. Validation errors identify the endpoint, case, or field to correct; invalid response JSON stays editable until it is valid.

UI configuration is held in memory. Autosave does not write changes back to a YAML file, including a file loaded with `--config`; use **Export YAML** to preserve your work after the management process exits.

![Config Panel](docs/screenshots/config-panel.png)
![Endpoint Editor](docs/screenshots/endpoint-editor.png)
![Case Editor](docs/screenshots/case-editor.png)

### CLI Mode

Run the mock server directly from a YAML configuration file.

Download the [example configuration](mockery.example.yaml), or export one from the UI:

```bash
./mockery serve --config mockery.example.yaml
```

Override the server port from the command line:

```bash
./mockery serve --config mockery.example.yaml --port 9090
```

In another terminal, request the example's authenticated user list (use port 9090 if you applied the override):

```bash
curl -i 'http://localhost:8080/api/users?role=admin' \
  --header 'Authorization: Bearer admin-secret-token'
```

This returns a 200 JSON response. Without the token and query match, the example's fallback returns 401. Stop the process with Ctrl+C and run it again to apply YAML edits.

![CLI Serve](docs/screenshots/cli-serve.png)

---

## YAML Reference

The configuration format version remains `0.1.0`; it is separate from the application release version. See [mockery.example.yaml](mockery.example.yaml) for a complete runnable configuration.

```yaml
version: "0.1.0"                  # config format version
server:
  port: 8080                      # port the mock server listens on (1-65535)
  prefix: /api                    # path prefix prepended to all endpoint routes
  cors:
    enabled: true                 # enable CORS headers
    origins:                      # allowed origins; ["*"] allows everything
      - "http://localhost:3000"
      - "http://localhost:5173"
  latency:
    min: 50                       # minimum artificial delay in milliseconds
    max: 200                      # maximum artificial delay in milliseconds

auth:
  enabled: true                   # enforce token rules in case matching
  header: Authorization           # request header to inspect
  scheme: Bearer                  # token prefix (e.g. "Bearer")
  tokens:
    - value: admin-secret-token   # raw token string
      label: admin                # logical name used in case match rules
    - value: readonly-secret-token
      label: readonly

endpoints:
  - id: get-users                 # unique endpoint identifier
    path: /users                  # route path (appended to server.prefix)
    method: GET                   # HTTP method: GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD
    description: List all users   # human-readable summary
    cases:                        # ordered list of match/response rules
      - id: admin-users           # unique case identifier
        name: Admin user list     # human-readable case name
        priority: 1               # lower number = evaluated first
        match:
          auth: admin             # require token labelled "admin"
          query:                  # regex match against URL query params
            role: "^admin$"
        response:
          status: 200             # HTTP response status code
          headers:                # response headers
            Content-Type: application/json
          body:                   # JSON response body
            users:
              - id: 1
                name: Alice
                role: admin
              - id: 2
                name: Bob
                role: admin
      - id: catch-all-users       # fallback case (no match rules)
        name: Catch-all
        priority: 99
        match: {}
        response:
          status: 401
          headers:
            Content-Type: application/json
          body:
            error: unauthorized

  - id: create-user
    path: /users
    method: POST
    description: Create a new user
    cases:
      - id: admin-create
        name: Admin create user
        priority: 1
        match:
          auth: admin
          body:                     # gjson path -> regex match on JSON body
            'role': "admin"
        response:
          status: 201
          headers:
            Content-Type: application/json
          body:
            id: 3
            name: Charlie
            role: admin
```

---

## Match Rules

| Field   | Type                  | Example                | Notes                                      |
|---------|----------------------|------------------------|--------------------------------------------|
| auth    | token label          | `admin`                | matches `Auth.Tokens[].label`              |
| query   | key: regex           | `role: "^admin$"`      | URL query param                            |
| headers | key: regex           | `X-Trace: ".*"`       | request header                             |
| body    | gjson path: regex    | `user.role: "admin"`| JSON body, uses [tidwall/gjson](https://github.com/tidwall/gjson) paths |

Body paths use GJSON syntax, such as `role` or `user.role`. A legacy `$.` prefix is also accepted on these paths for compatibility.

With `auth.enabled: true`, a case with an `auth` rule requires its configured token; cases without an auth rule remain unrestricted. With `auth.enabled: false`, token rules are ignored while all query, header, and body rules still apply. Token definitions and case rules are preserved, so enabling auth again restores token checks. Restart a running server to apply the toggle.

Cases are evaluated in ascending priority order. The first matching case wins. Use an empty `match: {}` with a high priority number as a catch-all fallback.

All specified rules in a case must match. A configured endpoint with no matching case returns 404. Invalid methods, duplicate or conflicting routes, malformed route patterns, invalid regular expressions, out-of-range status codes, and invalid latency ranges are rejected before configuration is activated.

---

## Request Logs

**Request logs** shows the latest 500 requests handled by configured endpoints, newest first, and refreshes every two seconds. Each row includes the method, path, status, matched case, and latency. Use **Clear logs** to empty the buffer.

`GET /api/logs` on the management port also includes query parameters and request headers. `Authorization`, `Proxy-Authorization`, `Cookie`, and the configured authentication header (such as `X-Api-Key`) are replaced with `[REDACTED]` before storage. Redaction is case-insensitive and applies even when authentication is disabled or a case does not match. Request matching still receives the original headers.

Logs are held in memory, survive mock-server restarts within the same UI process, and are discarded when that process exits.

![Request logs](docs/screenshots/request-logs.png)

---

## Commands

| Command | Description                           | Flags                                   |
|---------|---------------------------------------|-----------------------------------------|
| `serve` | Run the mock server from a YAML file  | `--config, -c` (required), `--port, -p`   |
| `ui`    | Launch the browser-based config UI    | `--port, -p` (default: 4000), `--config, -c`, `--no-open` |

Use `--help` on any command for full flag details:

```bash
./mockery serve --help
./mockery ui --help
./mockery --version
```

---

## Building from Source

Requires Go 1.26.2 or newer, Node.js 22 (22.13.0+) or 24+, npm, and Make.

```bash
# Clone the repository
git clone https://github.com/prabhatdotdev/mockery.git
cd mockery

# Install frontend build dependencies
npm --prefix web ci

# Build everything (frontend + Go binary)
make build

# Run locally
./bin/mockery ui
```

`make build` compiles the frontend, embeds its assets, and writes the binary to `bin/mockery`.

### Tests and acceptance checks

Install Chromium once, then run the same checklist used by CI and tag releases:

```bash
(cd web && npx playwright install --with-deps chromium)
make test
```

`make test` runs frontend lint, store/API regression tests, Go race tests, a fresh production build, and 24 Chromium checks across laptop (1280 × 720), desktop (1440 × 1000), wide desktop (1920 × 1080), and mobile (390 × 844) layouts. Browser flows cover settings navigation, editing, saving and retry, validation, restart activation, keyboard focus, contrast, and page overflow.

The browser suite starts an isolated server on port 14576 and uses disposable in-memory configuration. Reports, screenshots, and failure traces are written under `mockery-acceptance` in the system temporary directory (`RUNNER_TEMP` in CI); CI uploads the evidence when checks fail. See the [acceptance checklist](docs/acceptance.md) for details and coverage limits.

For focused checks:

| Command | Checks |
| --- | --- |
| `go test -race ./... -timeout 60s` | Go regression tests and race detection |
| `npm --prefix web run lint` | Frontend lint |
| `npm --prefix web test` | Store and API regression tests |
| `npm --prefix web run build` | Frontend type checking and production build |
| `npm --prefix web run test:e2e` | Production build and browser acceptance flows |

### Development

After the initial build, run these in separate terminals from the repository root:

```bash
# Backend and management API on port 4000
go run ./cmd/mockery ui --no-open

# Frontend with hot reload on port 5173
npm --prefix web run dev
```

Open `http://localhost:5173`. Vite proxies management API calls to `http://127.0.0.1:4000`; restart the Go command after backend changes.

To refresh the README images, run `npm ci` at the repository root, then `make screenshots` after installing Chromium. The capture script builds the current sources, uses isolated ports and disposable configuration, and captures real CLI output.

---

## Releases

Version-tag pushes run the full acceptance workflow, build binaries for the four supported platforms, and smoke-test each downloaded build artifact on its native OS before publishing. These checks cover version output, YAML serving, the example project, saving, restarting, and request-log redaction. Tags with a prerelease suffix, such as `v0.2.0-rc.1`, `v0.2.0-beta.1`, or `v0.2.0-alpha.1`, publish as prereleases; stable tags publish as stable releases. Build metadata such as `+build-info` does not affect classification. Tag-built binaries report the exact injected tag via `--version`.

To cross-compile locally, run `make build` followed by `make release`. Binaries are written to `dist/`; run `make test` separately for acceptance checks.

---

## Local Access and Security

The UI management listener binds to `127.0.0.1`. It accepts the UI's local browser origin and the fixed Vite development origin on port 5173, and rejects other browser origins and non-loopback Host headers. Local command-line clients can use the management API without browser headers. Mock endpoint CORS is configured independently.

Use mockery for local development or behind a firewall. Mock-server listeners bind on all interfaces at the configured port. See [SECURITY.md](SECURITY.md) for the security policy and private vulnerability-reporting channels.

---

## Contributing

Pull requests are welcome. Run `make test` before submitting changes and follow the [contributor guide](CONTRIBUTING.md). Include regression coverage for behavior changes and update the relevant documentation.

---

## License

[MIT](LICENSE)
