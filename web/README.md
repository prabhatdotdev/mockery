# mockery frontend

The browser workspace uses React, TypeScript, Vite, Tailwind CSS, and Zustand. The production bundle is embedded in the Go binary.

See the [main README](../README.md) for setup and usage, the [contributor guide](../CONTRIBUTING.md) for development, and the [acceptance checklist](../docs/acceptance.md) for browser coverage.

Run these commands from the repository root:

```bash
npm --prefix web ci
make build

# Backend and management API; restart after Go changes
go run ./cmd/mockery ui --no-open

# Frontend hot reload, in a separate terminal
npm --prefix web run dev
```

Open `http://localhost:5173`. The development proxy targets the management API at `http://127.0.0.1:4000`.

```bash
# One-time browser setup
(cd web && npx playwright install --with-deps chromium)

# Complete CI and release acceptance checklist
make test
```

For frontend-only checks, use `npm --prefix web run lint`, `npm --prefix web test`, or `npm --prefix web run build`. `npm --prefix web run test:e2e` builds the production app and runs the browser suite against an isolated Go server.
