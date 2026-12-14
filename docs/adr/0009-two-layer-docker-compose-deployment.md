# ADR 0009: Two-Layer Docker Compose Deployment, Built from Source

## Status
Accepted

## Date
2026-12-12

## Context
Running Track Arcade required Node 22 on the target machine, a release tarball assembled by a custom script with a hand-written list of runtime dependencies, manual reverse-proxy and HTTPS setup, and manual updates.

Where the server runs (a computer on the local network or a server with a public domain) is an infrastructure concern. It should not change how the application behaves. The only real difference is whether HTTPS is available, and that matters to the application only through the browser's secure context (Spotify login and playback need it).

## Decision
- The server is bundled into a single file and shipped in a **Docker image built from a checkout of the repository**. No image is published to a registry.
- **`compose.yaml`** runs the application only, with host networking, so the server detects the machine's real network address. Command: `docker compose up -d`.
- **`compose.https.yaml`** is an overlay that adds Caddy, which obtains certificates for the domain in `PUBLIC_URL`, and sets `BIND_ADDRESS=127.0.0.1` so the application is reachable only through Caddy. Command: `docker compose -f compose.yaml -f compose.https.yaml up -d`.
- The application has one join-address setting: **`PUBLIC_URL`**, the address other devices use to reach the server. When it is not set, the server uses `http://<detected network address>:<port>`. The QR code and join link always use it. This replaces ADR 0008's special case for a host screen on a loopback address.
- **`BIND_ADDRESS`** is a plain networking setting (which interface to listen on). The application has no notion of "local" or "hosted".
- Linux is the supported platform. On Mac and Windows, Docker Desktop's host networking is unreliable; there, `PUBLIC_URL` is set by hand. This is documented but untested.
- Operators update by tracking `master`: `git pull`, then `docker compose … up -d --build`. A release is a git tag plus release notes, with no attached build.

## Considered Options
- **Release tarball run with `npm start`** (v1): needs Node on the target machine, and the dependency list in the packaging script drifts.
- **Publishing the image to GHCR**: easier updates, but needs registry upkeep for no real gain while operators build from a checkout anyway.
- **One compose file with Caddy behind a profile**: fewer files, but mixes the application with the HTTPS infrastructure.
- **A single executable per OS (Node SEA)**: no Docker or Node needed, but requires a build matrix and code signing on Mac and Windows.

## Consequences
### Positive
- Running Track Arcade is a `.env` file and one command, in both setups.
- The application layer behaves the same regardless of where it runs.

### Negative
- Operators need Docker and a git checkout, and an update rebuilds the image on the server.
- Every update restarts the server, which ends all running games, because Rooms are kept in memory.
- Remote mode (v1.1) needs every player's device to have a secure context, so in practice it requires the HTTPS overlay.
