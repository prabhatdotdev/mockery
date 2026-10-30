# mockery

![Go Version](https://img.shields.io/badge/Go-1.26.2-blue)
![License](https://img.shields.io/badge/License-MIT-green)
![Build](https://img.shields.io/badge/Build-passing-brightgreen)

A lightweight mock REST server for frontend developers and API designers. Define endpoints, match rules, and responses in YAML or via the built-in browser UI. Single binary. No runtime dependencies.

---

## What is mockery?

mockery is a standalone mock HTTP server that lets you define REST API endpoints and their responses declaratively. You can configure it in two ways:

- **Browser UI** (`mockery ui`) — a visual editor to build endpoints, cases, and responses
- **YAML config** (`mockery serve --config mockery.yaml`) — version-controlled, CI-friendly configuration

Each endpoint can have multiple **cases** with priority-ordered match rules (auth token, query params, headers, JSON body fields). The first matching case wins, making it easy to simulate different API behaviors for different request scenarios.

---

## Features

- **Visual Configuration** — Browser-based UI to create and manage endpoints without writing YAML
- **YAML-First** — Store config in version control, share across teams, deploy to CI
- **Request Matching** — Match by auth token, query parameters, request headers, and JSON body fields (gjson paths)
- **Priority-Ordered Cases** — Lower priority number = evaluated first; perfect for catch-all fallbacks
- **Response Latency Simulation** — Simulate real-world network delay per case
- **CORS Support** — Built-in CORS configuration for frontend development
- **Import / Export YAML** — Round-trip between UI and config files
- **Single Static Binary** — No runtime dependencies; just download and run
- **Cross-Platform** — Pre-built binaries for macOS (Intel & Apple Silicon), Linux, and Windows

---

## Installation

### Download a Pre-built Binary

Grab the latest binary for your platform from the [GitHub Releases](https://github.com/prabhatdotdev/mockery/releases) page.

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
# mockery version v0.1.0
```

To compile locally, follow [Building from Source](#building-from-source). The frontend must be built before it can be embedded in the Go binary.

---

## How to Use

### UI Mode

Launch the browser-based configuration UI and mock server manager.

```bash
./mockery ui
```

Then open `http://127.0.0.1:4000` in your browser. The management listener binds only to loopback. Management requests accept the UI’s local origin and the local Vite development origin on port 5173; other browser origins and non-loopback Host headers are rejected.

**Workflow:**
1. Set the server port and API prefix
2. Add endpoints with path, method, and description
3. For each endpoint, add cases with match rules and responses
4. Click **Start Server** to run the mock API
5. Test with `curl` or your frontend app
6. Export YAML to save your configuration

Edits are saved as a draft. A running mock API keeps its current configuration until you click **Restart server**; the UI marks saved changes as pending and continues to display the active port.

![Config Panel](docs/screenshots/config-panel.png)
![Endpoint Editor](docs/screenshots/endpoint-editor.png)
![Case Editor](docs/screenshots/case-editor.png)

### CLI Mode

Run the mock server directly from a YAML configuration file.

```bash
./mockery serve --config mockery.example.yaml
```

Override the server port from the command line:

```bash
./mockery serve --config mockery.example.yaml --port 9090
```

![CLI Serve](docs/screenshots/cli-serve.png)

---

## YAML Reference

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

---

## Commands

| Command | Description                           | Flags                                   |
|---------|---------------------------------------|-----------------------------------------|
| `serve` | Run the mock server from a YAML file  | `--config, -c` (required), `--port, -p`   |
| `ui`    | Launch the browser-based config UI    | `--port, -p` (default: 4000), `--config` |

Use `--help` on any command for full flag details:

```bash
./mockery serve --help
./mockery ui --help
```

---

## Building from Source

```bash
# Clone the repository
git clone https://github.com/prabhatdotdev/mockery.git
cd mockery

# Install frontend build dependencies
npm --prefix web ci

# Build everything (frontend + Go binary)
make build

# Run tests
go test -race ./...
npm --prefix web run lint
npm --prefix web test

# Run locally
./bin/mockery ui
```

---

## Contributing

- Pull requests are welcome
- Run `go test ./...` before submitting
- Frontend development: `cd web && npm run dev`
- Full build: `make build`

---

## License

[MIT](LICENSE)
