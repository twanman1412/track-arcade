# ADR 0010: Single-Origin Development Server

## Status
Accepted

## Date
2026-12-12

## Context
In v1, `npm run dev` ran Vite on port 4200, forwarding to the server on port 3000. Development therefore used two origins, a separate Spotify redirect URI (`:4200/callback`) and a different join port for phones, and never exercised the build or packaging path. Bugs specific to the deployed setup only showed up after deployment.

## Decision
- In development, the NestJS server runs Vite as middleware, so the web app, API and sockets share one origin on `PORT` (3000), just like in production. Hot reload is kept.
- `npm run prod` builds the Docker image locally and runs it with the developer's `.env`, so the artifact that ships can be checked with one command (see ADR 0009).

## Considered Options
- **Separate Vite dev server with a proxy** (v1): the standard Vite setup, but it differs from production in origin, port and redirect URI.
- **Developing inside Docker with mounted source**: the closest match to production, but slower and clunkier on some machines.

## Consequences
- One Spotify redirect URI (`http://127.0.0.1:3000/callback`) covers both development and running the image locally.
- The server includes a development-only code path that loads Vite. It must never load in the production bundle.
