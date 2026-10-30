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

- Go 1.26+
- Node.js 22+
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
# Frontend only (hot reload)
cd web && npm run dev

# Backend only (reload on Go changes)
go run ./cmd/mockery ui

# Full build and run UI
make build && ./bin/mockery ui
```

### Run tests

```bash
# Go tests
go test -race ./... -v

# Frontend type check, production build, lint, and regression tests
npm --prefix web run build
npm --prefix web run lint
npm --prefix web test
```

## Pull Request Process

1. Fork the repository and create a feature branch from `main`.
2. Make your changes.
3. Ensure the Go race tests and frontend build, lint, and regression tests above pass.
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
