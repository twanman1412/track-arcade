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
- `libs/contracts`: Shared TypeScript interfaces, schemas, and event definitions.
- `libs/game-engine`: Reusable game rules and state calculation logic.

CI will use `nx affected` to run linting, tests, and builds only on projects impacted by a changeset.

## Consequences
### Positive
- Strict, end-to-end type safety between server and client without publishing private packages.
- Atomic commits that can alter contracts, server handlers, and client views in a single pull request.
- Fast, cached builds and CI runs using Nx tooling.

### Negative
- Monorepo tooling setup overhead compared to isolated single-package setups.
