# 001 - Track Arcade v1 Server-Client Architecture Design

## 1. Intent & Context

Track Arcade is a music party game played with Spotify playlists. The proof of concept (v0) was an Electron desktop app in which one machine handled the UI, the game state (in `localStorage`) and Spotify playback.

v1 moves to an authoritative server with a web client, while keeping the v0 game. v1 supports **Shared-screen mode**: friends gather around a shared screen (TV, projector or laptop). The host screen logs in with Spotify, plays the music and shows the game. Players join on their phones with a room code and a nickname and take turns answering.

Remote mode (everyone in a different place, each streaming the music) is planned for v1.1 (see the [roadmap](../../ROADMAP.md)).

---

## 2. Goals & Non-Goals

### Goals
- **Nx monorepo:** `apps/server` (NestJS), `apps/web` (React + Vite) and `libs/contracts` (shared types and events).
- **Authoritative backend:** rooms, turn order, scoring and track reveal live on the server. Clients only render the state the server sends.
- **Host stage screen:** shows the room code, QR code, current song with the year hidden, the comparison year, whose turn it is and the scoreboard. The host plays by joining from their phone like everyone else.
- **The v0 game, unchanged:** players take turns guessing whether each song came out before or after the comparison year (see §3.3).
- **Runs anywhere:** one process serves everything on one port, and the same application runs on a living-room computer or behind an HTTPS domain. Where it runs is an infrastructure concern ([ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)).
- **CI/CD:** `develop` and `master` branches, PR validation with GitHub Actions, and releases as git tags with release notes on GitHub Releases.
- **Documentation:** setup and self-hosting guide (including Spotify's limitations), rules, and an in-app "how to play".

### Non-Goals (later versions)
- **Remote mode** (v1.1).
- **Configurable game settings** such as target score and starting year (v1.1).
- **Accounts, persistent profiles and leaderboards** (v2).
- **Simultaneous guessing and other game modes** (v2).

### Anti-Goals
- **Server audio streaming:** the server never proxies or stores audio. Playback happens only through Spotify's official SDK in the host's browser.
- **Client-side scoring or secrets:** no browser receives a release year before the guess for that song is in.

---

## 3. Architecture

```
  Host browser (TV)                       Phones
  React host screen                       React controller
  Spotify login + Web Playback SDK          │
        │  Socket.IO + /api/config          │  Socket.IO + /api/config
        └───────────────┬───────────────────┘
                        ▼
              apps/server (NestJS, one port)
              ├── serves the built web app
              ├── GET /api/config
              ├── GameGateway (Socket.IO)
              ├── RoomsService (rooms, seats, reconnects, pruning)
              ├── Room (game rules, pure state)
              └── SpotifyService ──► Spotify Web API (playlist items)
```

### 3.1 Single origin and runtime configuration
The server serves the web app, `GET /api/config` and the Socket.IO endpoint from the same origin, so clients never need a configured server URL. `/api/config` returns the Spotify client ID, `PUBLIC_URL` (if hosted), the machine's LAN address and whether demo mode is on. One build therefore works everywhere ([ADR 0008](../adr/0008-single-origin-server-and-runtime-config.md)).

The application has one join-address setting, `PUBLIC_URL`: the address other devices use to reach the server, always used for the QR code and join link. When it is not set, the server uses `http://<detected network address>:<port>`. `BIND_ADDRESS` (which interface to listen on) is a plain networking setting; the application has no notion of "local" or "hosted" ([ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)).

The host screen must run on `127.0.0.1` or HTTPS, because Spotify only accepts those redirect addresses and the PKCE login needs a secure browser context.

### 3.2 Playlist loading
The host logs in with Spotify (PKCE, in the browser) and picks a playlist. On `host:create` the browser sends the playlist ID and its access token. The server reads the playlist through `GET /playlists/{id}/items`, keeps the tracks with their release years in memory and discards the token ([ADR 0007](../adr/0007-server-side-playlist-loading.md)). The release year is the first four digits of the album's `release_date`. Episodes, local files and tracks without a date are skipped. The server shuffles the tracks when each game starts.

### 3.3 Game rules
- The comparison year starts at **2000**.
- On each turn the active player guesses `before` or `after`. A release in the comparison year itself counts as correct for both.
- A correct guess scores 1 point. The revealed year becomes the new comparison year.
- After the reveal, the next player (or the host) moves the game on to the next song.
- The first player to **10 points** wins immediately. If the playlist runs out, all players with the top score win.
- Turn order is join order. Players may join mid-game and are added to the end.

### 3.4 Protocol
All events and payloads are typed in `libs/contracts/src/events.ts`.

- **Client → server** events always get an acknowledgement `{ ok: true, data } | { ok: false, error, message }`:
  - `host:create`, `host:resume`, `host:start`, `host:restart`
  - `player:join`, `player:resume`, `player:leave`, `player:guess`
  - `turn:next`
- **Server → client:**
  - `room:state`: a full `RoomState` snapshot after every change. Clients render purely from the latest snapshot, which also makes reconnecting trivial.
  - `room:closed`: the room was removed.

`RoomState` has no release year for the current song. The revealed track (with year) only appears in `lastResult` once the guess is in.

### 3.5 Identity and reconnection
- Who may do what is decided by the socket connection, never by fields in the payload. The server maps each socket to a host seat or a player seat.
- Creating a room returns a secret `hostToken`. Joining returns a `playerId` and a secret `playerToken`. The host screen keeps its token in `sessionStorage` and phones keep theirs in `localStorage`. Both resume their seat automatically on every reconnect.
- A disconnected player keeps their seat and score for **60 seconds**. After that they are removed. If it was their turn, the next player gets the same song.
- The room stays alive while the host screen is away. Rooms with no activity for **30 minutes** are closed.

### 3.6 Playback
The host screen creates a Spotify Web Playback SDK device in the browser and starts each song with `PUT /me/player/play?device_id=…`. Browsers only allow audio after a click, so the player is activated when the host clicks **Start game**, or with a **Play music here** button after the page reloads. This requires Spotify Premium on the host account.

---

## 4. CI/CD & Delivery
- `npm run validate` (lint, type-check, test, build) runs on every push and PR.
- The application ships as a Docker image built from a checkout of the repository; operators track `master` and rebuild to update. A release is a git tag plus release notes, with no attached build ([ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)).
- The server is compiled with SWC (decorator metadata support for NestJS) and the web app with Vite.

## 5. Testing
- **Unit tests:** game rules (`room.spec.ts`), rooms, reconnects and pruning (`rooms.service.spec.ts`), Spotify parsing and errors (`spotify.service.spec.ts`), contracts, and web helpers and controller states.
- **Integration tests:** `game.gateway.spec.ts` starts the real server and drives it with Socket.IO clients, including cheating attempts (answering out of turn, starting as a non-host).
- **Demo mode** (`DEMO_MODE=true`) provides a built-in playlist without Spotify, used for manual and browser testing.
