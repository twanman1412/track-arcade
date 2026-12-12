# ADR 0008: Single-Origin Server and Runtime Configuration

## Status
Accepted. Amended by [ADR 0009](./0009-two-layer-docker-compose-deployment.md): the join address now always comes from `PUBLIC_URL` (detected when unset), and deployment uses Docker Compose instead of a release tarball with a `.env` file.

## Date
2026-11-11

## Context
Track Arcade must work both on a computer in the living room (phones join over the local network) and on a hosted HTTPS domain. Two constraints shape this:

- Spotify only accepts `http://127.0.0.1` or `https://` redirect addresses, and the PKCE login needs a secure browser context. So the host screen runs on `127.0.0.1` in local play, while phones must use the machine's network address.
- Baking the server URL or Spotify client ID into the web build at build time ties one build to one deployment and breaks phones (they would connect to their own `localhost`).

## Decision
- The NestJS server serves the built web app, the API and Socket.IO on **one port**. Clients connect to their own origin, so they never need a configured server URL.
- The web app reads its settings at runtime from `GET /api/config`: Spotify client ID, `PUBLIC_URL`, the server's LAN address and demo mode.
- The QR code and join link use `PUBLIC_URL` when set. Otherwise, when the host screen runs on a loopback address, the link uses the LAN address with the same port.
- In development, Vite listens on all interfaces and forwards `/api` and `/socket.io` to the server, so phones work the same way on port 4200.

## Consequences
### Positive
- One release build works for local and hosted play; configuration is a `.env` file next to it.
- No cross-origin setup (CORS) is needed.

### Negative
- The web app cannot be deployed separately to a static host or CDN; it is served by the game server.
- LAN address detection picks the first non-internal IPv4 address. On machines with several network interfaces it may pick the wrong one; `PUBLIC_URL` can override it.
