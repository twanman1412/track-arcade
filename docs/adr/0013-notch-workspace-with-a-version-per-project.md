# 0013. A notch Workspace with a Version per Project

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Since [ADR 0002](0002-nx-monorepo-structure.md), Nx has run the targets of the three projects (`apps/server`, `apps/web`, `libs/contracts`). It also infers the test, lint, type-check and Vite targets, supplies the ESLint and Jest presets and the Babel preset for the web tests, and versions the whole repository as one number with `nx release`. That takes about ten `@nx/*` packages, `nx.json` and a `project.json` per project. CI never used Nx's caching or `nx affected`. One number also hides which part changed.

[notch](https://github.com/mosskernel/notch-cli) is the maintainer's own project manager. It runs targets declared in `notch.toml` and groups Projects into a Workspace (`notch-workspace.toml`). It versions each Project from the Conventional Commits that touch its own files, and it links Projects: a Project **bundles** another (a new Version of the bundled one raises it at least as much) or **uses** another (a new major Version only warns). Track Arcade is meant to be its first real Workspace, used to find out how well that works.

## Decision

We replace Nx with a notch Workspace of four Members, each with its own Version, `CHANGELOG.md` and tags:

- `contracts` (`libs/contracts`, `contracts@x.y.z`).
- `server` (`apps/server`, `server@x.y.z`), which bundles `contracts`.
- `web` (`apps/web`, `web@x.y.z`), which bundles `contracts` and uses `server` major 1.
- `track-arcade` (the root, `vx.y.z` as before), the product, which bundles `server` and `web`.

The release runs `notch version --all` through the reusable actions of [notch-action](https://github.com/mosskernel/notch-action) (`release-pr`, `release`, `publish`), which make a tag and a GitHub release per project.

The root project also holds the repository-wide targets (`build`, `test`, `lint`, `format`, `dev`, `clean`) as Dependencies on the Members' targets. Nx goes completely: ESLint, Jest, Vite and `tsc` run through their own CLIs and plain configs. The Makefile keeps only `dev-setup`, which installs the notch Version pinned in `.notch-version`.

## Alternatives

- **Keep Nx**: it works, but it is the heavy toolchain we want to get rid of, and it would leave notch untested.
- **One root `notch.toml` with one Version**: closest to today, but it keeps hiding which part changed, and it would not exercise Workspaces.
- **Versions per project without relationships**: tried in an earlier draft of [spec 0004](../specs/0004-notch-workspace-and-versioning.md). A contracts change would not bump server or web, although both ship it, and there would be no product Version. This shortcoming led to `bundles` and `uses` in notch.
- **web bundles server, or server uses web**: web does not contain server code, and the server no longer serves web ([ADR 0014](0014-separate-server-and-web-images-on-one-origin.md)). Only web relies on the server's protocol.
- **Keep the Nx ESLint/Jest helpers**: they depend on `nx`, so Nx would stay installed.

## Consequences

- Every change bumps the parts that ship it, and the product with them. A contracts `feat` alone makes four new Versions.
- A breaking server release warns until someone confirms web works with it by editing `[project.uses]`. Nothing enforces that.
- notch now writes recorded Versions into `[project.bundles]` on each release, so these files change in every release commit.
- Targets run one at a time, with no caching. `dev` runs its watchers in parallel itself, in one Step.
- GitHub marks no release as the latest, so `/releases/latest` doesn't work. The product's releases are the `v*` ones.
- Release behaviour (commit message, pull request body, drafts) is now notch-action's, and changes with its `v1` tag.
- Contributors and CI need notch 0.2.0 or later. `make dev-setup` and the workflows install the pinned Version.
- See [spec 0004](../specs/0004-notch-workspace-and-versioning.md).

### Update (January 2027)

- The Makefile and `scripts/install-notch.sh` are gone. Contributors install notch themselves, like git, and `dev-setup` is a Target of the root project. `.notch-version` is gone too: CI installs the latest notch release, so a new notch reaches CI and the releases without a change here.
- `track-arcade` is marked as the main project (`main = true`, notch 0.5.0 or later), so that its releases become the latest on GitHub. This needs a notch-action that supports the mark; v1.1.0 doesn't yet.
