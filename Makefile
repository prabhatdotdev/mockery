.PHONY: build dev clean run-ui run-serve screenshots release test
BINARY=mockery
PLATFORMS=linux/amd64 darwin/amd64 darwin/arm64 windows/amd64

build:
	cd web && npm run build
	rm -rf internal/web/dist
	mkdir -p internal/web/dist
	touch internal/web/dist/.keep
	cp -r web/dist/* internal/web/dist/
	go build -o bin/$(BINARY) ./cmd/mockery

dev:
	go run ./cmd/mockery

test:
	npm --prefix web run lint
	npm --prefix web test
	go test -race ./... -timeout 60s
	npm --prefix web run test:e2e

clean:
	rm -rf bin internal/web/dist web/dist dist

run-ui:
	./bin/mockery ui

run-serve:
	./bin/mockery serve --config mockery.example.yaml

screenshots:
	node scripts/screenshot.mjs

release:
	@mkdir -p dist
	@for platform in $(PLATFORMS); do \
		GOOS=$$(echo $$platform | cut -d/ -f1); \
		GOARCH=$$(echo $$platform | cut -d/ -f2); \
		if [ "$$GOOS" = "windows" ]; then \
			output="dist/$(BINARY)-$$GOOS-$$GOARCH.exe"; \
		else \
			output="dist/$(BINARY)-$$GOOS-$$GOARCH"; \
		fi; \
		echo "Building $$output ..."; \
		GOOS=$$GOOS GOARCH=$$GOARCH go build -ldflags "-X main.Version=$$(git describe --tags --always 2>/dev/null || echo dev) -s -w" -o $$output ./cmd/mockery; \
	done
