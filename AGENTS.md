# Track Arcade

A music party game for Spotify playlists. An Nx monorepo: a NestJS server (`apps/server`), a React + Vite web app (`apps/web`) and shared contracts (`libs/contracts`). See [README.md](README.md).

## Read first

- **[CODING_STANDARDS.md](CODING_STANDARDS.md):** follow it for all code.
- **[ARCHITECTURE.md](ARCHITECTURE.md):** how the codebase is laid out and where things live (written by the `explore-codebase` skill; create it if it is missing).
- **[GLOSSARY.md](GLOSSARY.md):** the domain language. Use its terms in code, tests, issues and docs, and never the synonyms it lists under _Avoid_. A new or ambiguous term goes through the `glossary` skill.
- **[docs/specs/](docs/specs/README.md):** what each feature does and why. New features start with a spec.
- **[docs/adr/](docs/adr/README.md):** architecture decisions. Read the ADRs that touch the area you work in. If your change contradicts one, say so explicitly instead of overriding it silently.
- **[DESIGN.md](DESIGN.md):** the visual design system for the web app.
- **`docs/reviews/`:** working reports from the `review` skill (git-ignored).

[docs/designs/](docs/designs/README.md) holds the v1 design document, kept for history; new features use specs.

## Branches

- Work on a branch off `develop` (`feat/…`, `fix/…`, `chore/…`, `docs/…`), with [Conventional Commits](https://www.conventionalcommits.org/).
- Pull requests are squash-merged into `develop`.
- Each push to `develop` updates the release pull request from `release/next` into `master`, with the next version and its changelog. Merging it (as a merge commit) tags the version, creates the GitHub release and merges `master` back into `develop`.

## Commands

| Command          | Does                                                         |
|------------------|--------------------------------------------------------------|
| `make dev-setup` | installs dependencies and writes `.env` from `.env.example`  |
| `make dev`       | runs server and web app on http://127.0.0.1:3000, live reload |
| `make build`     | builds into `dist/`                                          |
| `make test`      | runs every test                                              |
| `make lint`      | lints, type-checks and checks formatting                     |
| `make format`    | formats everything with Prettier                             |
| `make clean`     | removes build output and caches                              |
| `make release`   | builds the Docker image (run by CI after a release)          |

Run `make lint` and `make test` before you commit.

## Issues

Issues live in GitHub Issues for `twanman1412/track-arcade`, through the `gh` CLI. See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md) and the triage labels in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
