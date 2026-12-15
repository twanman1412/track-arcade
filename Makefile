NX := npx nx --output-style=static

.DEFAULT_GOAL := help
.PHONY: help dev-setup dev build test lint format clean secrets release

help: ## List the targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN { FS = ":.*## " } { printf "  %-10s %s\n", $$1, $$2 }'

dev-setup: ## Install dependencies and write .env
	npm ci
	$(MAKE) secrets

dev: ## Run the server and web app on one origin with live reload (http://127.0.0.1:3000)
	$(NX) run server:serve

build: ## Build the server and the web app into dist/
	$(NX) run-many -t build

test: ## Run every test
	$(NX) run-many -t test

lint: ## Lint, type-check and check formatting
	$(NX) run-many -t lint typecheck
	npx prettier --check .

format: ## Format everything with Prettier
	npx prettier --write .

clean: ## Remove build output and caches
	rm -rf dist coverage out .nx/cache .nx/workspace-data

secrets: ## Write .env from .env.example with dev defaults (keeps an existing .env)
	@if [ -f .env ]; then \
		echo ".env exists; leaving it untouched."; \
	else \
		sed -e 's/^DEMO_MODE=.*/DEMO_MODE=true/' .env.example > .env; \
		echo "Wrote .env (DEMO_MODE=true). Set SPOTIFY_CLIENT_ID to play with Spotify."; \
	fi

release: ## Build the Docker image for the release (nothing is published, see ADR 0009)
	docker build -t "track-arcade:$$(node -p "require('./package.json').version")" .
