# Track Arcade

A music party game for Spotify playlists. A [notch](https://github.com/mosskernel/notch-cli) Workspace: a NestJS server (`apps/server`), a React + Vite web app (`apps/web`) and shared contracts (`libs/contracts`), with the product (`track-arcade`) at the root. See [README.md](README.md).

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
- Each push to `develop` runs notch-action's `release-pr`: `notch version --all` on `release/next`, and one release pull request into `master` with the new Versions, each project's changelog section and notch's warnings at the top. Nothing to release closes an open one.
- Merging it (as a merge commit) tags each released project and creates a draft GitHub release per tag. When `server` or `web` is released, CI builds that project's Docker image (`track-arcade-server`, `track-arcade-web`) from its tag, as a check; then `publish` publishes the drafts and merges `master` back into `develop`. A failed image build leaves every draft unpublished, and rerunning the failed jobs finishes the release.

## Versions

Each project has its own Version, `CHANGELOG.md` and tags, in its `notch.toml`:

| Project        | Folder           | Tags              | Relationships                        |
|----------------|------------------|-------------------|--------------------------------------|
| `track-arcade` | `.`              | `v1.0.2`          | bundles `server` and `web`           |
| `server`       | `apps/server`    | `server@1.0.2`    | bundles `contracts`                  |
| `web`          | `apps/web`       | `web@1.0.2`       | bundles `contracts`, uses `server` 1 |
| `contracts`    | `libs/contracts` | `contracts@1.0.2` |                                      |

A project's own commits bump it. A new Version of a project it bundles raises it at least as much (`contracts` → `server`/`web` → `track-arcade`). `uses` never bumps anything. `track-arcade` is the product: its Version is the one operators see ([ADR 0013](docs/adr/0013-notch-workspace-with-a-version-per-project.md)).

- notch counts a Conventional Commit for the projects whose files it touches, so a `fix(web): …` in `apps/web` releases web and the product, and nothing else.
- When a breaking `server` release warns `web uses server 1, but server is at 2.0.0`, update web until it works with the new major Version, then change `server` in `apps/web/notch.toml`'s `[project.uses]`. Not before.
- `track-arcade` has `main = true`, which makes its GitHub releases the repository's latest. Only one project may have it.
- Never edit `[project.bundles]` by hand. notch writes the recorded Versions there on each release.

## Commands

Everything is a [notch](https://github.com/mosskernel/notch-cli#installing-a-release) Target, and needs notch 0.5.0 or later. When the `notch` command is missing or older, ask the user to install it from there; don't install it yourself or work around it. `.notch-version` is the Version CI installs.

Run `notch run dev-setup` once in the root: it runs `npm ci` and writes `.env` from `.env.example`. The other Targets run from anywhere in the repository:

| Command                  | Does                                                              |
|--------------------------|-------------------------------------------------------------------|
| `notch run dev`          | runs server and web app on http://127.0.0.1:3000, live reload     |
| `notch run build`        | builds the server and the web app into `dist/`                    |
| `notch run test`         | runs the tests of every project                                   |
| `notch run lint`         | lints and type-checks every project, then checks formatting       |
| `notch run format`       | formats everything with Prettier                                  |
| `notch run clean`        | removes build output, coverage and tool caches                    |
| `notch run prod`         | builds both Docker images and runs them with `.env` (Compose)     |
| `notch run server/image` | builds the server's image, `track-arcade-server:<version>`        |
| `notch run web/image`    | builds the web app's image, `track-arcade-web:<version>`          |
| `notch run web/test`     | runs `<project>/<target>`: one project's Target, in any folder    |
| `notch workspace`        | lists the projects, their Versions, Targets and relationships     |

`notch run -j auto lint test` runs independent Targets at the same time, one per core; add `--keep-going` to see every failure instead of the first. The members' `build`, `test` and `lint` declare their `inputs`, so notch skips them (`up to date`) while nothing they read has changed. When you add a file a Target reads outside the patterns in its `notch.toml`, add it there, or notch will skip a Target that should run. `--force` runs them anyway, as CI does. notch keeps its fingerprints in each project's git-ignored `.notch/`, which `notch run clean` removes.

Inside a project's folder a plain name means that project's Target: `cd apps/server && notch run test -- -t Room` runs the server tests matching `Room` (arguments after `--` go to Jest). At the root it means the repository-wide Target.

Run `notch run lint` and `notch run test` before you commit.

## Issues

Issues live in GitHub Issues for `mosskernel/track-arcade`, through the `gh` CLI. See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md) and the triage labels in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
