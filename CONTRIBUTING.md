# Contributing to mockery

Thanks for your interest in contributing! This document covers how to report issues, set up a development environment, and submit changes.

## Bug Reports and Feature Requests

- Use [GitHub Issues](https://github.com/prabhatdotdev/mockery/issues) to report bugs or request features.
- Check existing issues before opening a new one.
- For bugs, include:
  - Steps to reproduce
  - Expected vs. actual behavior
  - Your OS and mockery version (`./mockery --version`)
  - A minimal YAML config or UI state if relevant

## Development Setup

### Prerequisites

- Go 1.26.2+
- Node.js 22 (22.13.0+) or 24+, with npm
- Make

### Clone and build

```bash
git clone https://github.com/prabhatdotdev/mockery.git
cd mockery
npm --prefix web ci
make build
```

This compiles the frontend and builds the Go binary to `bin/mockery`.

### Run in development

```bash
# Backend and management API (restart after Go changes)
go run ./cmd/mockery ui --no-open

# Frontend with hot reload, in a separate terminal
npm --prefix web run dev

# Full build and run UI
make build && ./bin/mockery ui
```

Open `http://localhost:5173` for frontend development. Vite proxies API calls to the management listener on port 4000.

### Run tests

Install Chromium once, then run the complete acceptance checklist from the repository root:

```bash
(cd web && npx playwright install --with-deps chromium)
make test
```

This runs frontend lint, store/API regression tests, Go race tests, and production browser checks. CI and release tags use the same checklist. See [docs/acceptance.md](docs/acceptance.md) for the tested flows and failure evidence.

For focused checks:

```bash
# Go tests
go test -race ./... -v

# Frontend type check, production build, lint, and regression tests
npm --prefix web run build
npm --prefix web run lint
npm --prefix web test
```

### Update screenshots

```bash
npm ci
make screenshots
```

The capture script builds the current app, uses disposable configuration and isolated ports, and updates `docs/screenshots/`. It shuts down its browsers and servers on completion.

## Pull Request Process

1. Fork the repository and create a feature branch from `main`.
2. Make your changes.
3. Ensure `make test` passes.
4. Update documentation if your change affects usage or behavior.
5. Open a pull request against `main`.
6. CI must pass before merge.

## Code Style

- **Go**: Run `gofmt` before committing. Follow standard Go conventions.
- **TypeScript / React**: The web frontend uses ESLint. Run `cd web && npm run lint` if available.
- Keep changes focused. One concern per PR.

## Commit Messages

Use clear, descriptive commit messages. Example:

```
feat: add header-based request matching

Implements regex matching on request headers in the matcher engine.
```

Common prefixes:
- `feat:` — new feature
- `fix:` — bug fix
- `docs:` — documentation only
- `refactor:` — code change that neither fixes a bug nor adds a feature
- `test:` — adding or updating tests
- `chore:` — build process or auxiliary tool changes

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
