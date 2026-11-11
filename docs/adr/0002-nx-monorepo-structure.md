# ADR 0002: Adopt Nx Monorepo Architecture

## Status
Accepted

## Date
2026-10-25

## Context
Track Arcade requires a backend service (room management, game orchestration), a web client (host display, mobile player controllers), and shared TypeScript interfaces (WebSocket event payloads, game state definitions, DTOs). Managing multiple separate repositories complicates synchronized changes, type sharing, testing, and continuous integration.

## Decision
We will organize the Track Arcade repository as an Nx monorepo:
- `apps/server`: NestJS backend application.
- `apps/web`: React client application.
- `libs/contracts`: Shared TypeScript interfaces, schemas, and event definitions, plus the small pure helpers both sides use (the scoring rule and nickname validation).

The game rules themselves live in the server (`apps/server/src/game`), since only the server runs them. A separate `libs/game-engine` library was considered and dropped: no other project uses the rules, so it would only add build configuration.

`libs/contracts` is a source-only library: the server (compiled with SWC) and the web app (bundled by Vite) compile its source directly, so it has no build step of its own.

CI will use `nx affected` to run linting, tests, and builds only on projects impacted by a changeset.

## Consequences
### Positive
- Strict, end-to-end type safety between server and client without publishing private packages.
- Atomic commits that can alter contracts, server handlers, and client views in a single pull request.
- Fast, cached builds and CI runs using Nx tooling.

### Negative
- Monorepo tooling setup overhead compared to isolated single-package setups.
