# Architecture

Verified against f621360 on 2026-12-18.

Track Arcade is a music party game for Spotify playlists. One Node.js process does everything: a NestJS server holds the rooms in memory, decides every game rule over Socket.IO, reads playlists from Spotify with the host's token, and serves the React web app from the same origin. The web app has two faces. The **Host** screen (TV or laptop) logs in to Spotify and plays the music in the browser. The **Player** controller (phone) only sends guesses. Shared types and events sit in `libs/contracts`, which esbuild inlines into the server bundle and Vite inlines into the web bundle.

## Commands

| Task                      | Command          | Notes                                                                         |
|---------------------------|------------------|-------------------------------------------------------------------------------|
| Install, write `.env`     | `make dev-setup` | `npm ci`, then `.env` from `.env.example` with `DEMO_MODE=true`               |
| Dev server (live reload)  | `make dev`       | `nx run server:serve`: esbuild watch + Vite middleware, http://127.0.0.1:3000 |
| Build                     | `make build`     | `dist/apps/server/server.js` and `dist/apps/web/`                             |
| Test                      | `make test`      | Jest in all three projects (106 server, 91 web, 26 contracts tests)           |
| Lint, type-check, format  | `make lint`      | ESLint + `tsc` per project, then `prettier --check .`                         |
| Format                    | `make format`    |                                                                               |
| Run the built app         | `npm start`      | builds both, then `node dist/apps/server/server.js`                           |
| Run with Docker           | `docker compose up -d` | add `-f compose.https.yaml` for Caddy + TLS; _unverified here_          |
| Release image             | `make release`   | local `docker build` only; CI runs it after a release; _unverified here_      |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `make lint`, `make build`, `make test` and a Docker smoke test against `GET /api/config`. [`release-pr.yml`](.github/workflows/release-pr.yml) and [`release.yml`](.github/workflows/release.yml) drive Nx Release (see AGENTS.md).

## Layout

- [`libs/contracts/src/`](libs/contracts/src/): the wire contract. [`events.ts`](libs/contracts/src/events.ts) holds the Socket.IO event maps, `Ack<T>`, `ErrorCode` and `ClientConfig`. [`game.ts`](libs/contracts/src/game.ts) holds `RoomState`, game settings and their limits, and the pure rules both sides share (`isGuessCorrect`, nickname and settings validation). It depends on nothing and is imported as `@track-arcade/contracts` (path alias in [`tsconfig.base.json`](tsconfig.base.json)).
- [`apps/server/src/`](apps/server/src/): the NestJS server. It depends on `contracts`.
  - [`main.ts`](apps/server/src/main.ts): bootstrap. `createApp()` (also used by the tests) mounts the Vite middleware in dev or serves `dist/apps/web` with an SPA fallback.
  - [`app.module.ts`](apps/server/src/app.module.ts): one dynamic module that wires config, controller, services and gateway.
  - [`config/`](apps/server/src/config/): env → `AppConfig`, the LAN or `PUBLIC_URL` join address, and `GET /api/config`.
  - [`game/room.ts`](apps/server/src/game/room.ts): `Room`, the pure game state machine (`lobby → guessing ⇄ reveal → ended`), plus `GameError`. No I/O.
  - [`rooms/rooms.service.ts`](apps/server/src/rooms/rooms.service.ts): the in-memory room registry. It maps socket ids to host or player seats, holds the 60 s reconnect grace timers and the 30-minute idle prune, and generates room codes.
  - [`gateway/game.gateway.ts`](apps/server/src/gateway/game.gateway.ts): the Socket.IO handlers. Each one validates the raw body, calls `RoomsService`/`Room`, broadcasts `room:state` and returns an `Ack`.
  - [`spotify/`](apps/server/src/spotify/): pages through a playlist with the host's access token and drops tracks without a release year. [`demo-playlist.ts`](apps/server/src/spotify/demo-playlist.ts) is the `DEMO_MODE` playlist.
  - [`dev/vite-dev-middleware.ts`](apps/server/src/dev/vite-dev-middleware.ts): dev only. It runs Vite in middleware mode (ADR 0010).
- [`apps/web/src/`](apps/web/src/): the React 19 SPA. It depends on `contracts`, `socket.io-client` and the Spotify Web API and Playback SDK.
  - [`App.tsx`](apps/web/src/App.tsx) + [`lib/router.ts`](apps/web/src/lib/router.ts): a hand-rolled router for `/`, `/host`, `/callback` and `/join/:code`.
  - [`lib/`](apps/web/src/lib/): `socket.ts` (one socket per tab, a typed `request()` wrapper, `useRoomState`), `config.ts` (`/api/config`), `storage.ts` (JSON storage that never throws) and `join-url.ts`.
  - [`host/`](apps/web/src/host/): the host screen. `HostPage` switches on the phase between `HostSetup` (Spotify login and playlist choice), `HostLobby`, `HostStage` and `HostGameOver`. The `use-host-*` hooks own the session and the playback.
  - [`player/`](apps/web/src/player/): the phone controller (`JoinForm`, `Controller`, `use-player-session`).
  - [`spotify/`](apps/web/src/spotify/): PKCE login and token refresh (`auth.ts`), the Web Playback SDK wrapper (`player.ts`), and the host's own playlist list (`playlists.ts`).
  - [`ui/`](apps/web/src/ui/): shared `Button`, layout helpers and CSS modules. The visual rules are in [DESIGN.md](DESIGN.md).
- [`apps/web/test/`](apps/web/test/): `FakeSocket` and the Jest setup for the web tests.
- [`docs/`](docs/): [specs](docs/specs/), [ADRs](docs/adr/), [guides](docs/guides/), the v1 [design doc](docs/designs/) and [agent docs](docs/agents/). `docs/reviews/` is git-ignored.
- Deployment: [`Dockerfile`](Dockerfile) (two stages, runs `dist/apps/server/server.js`), [`compose.yaml`](compose.yaml) (host networking), and [`compose.https.yaml`](compose.https.yaml) + [`Caddyfile`](Caddyfile) (TLS overlay, ADR 0009).
- Uninteresting: `dist/`, `node_modules/`, `.nx/` (generated), `apps/web/public/` (icons).

## Flow: a player's guess

1. [`apps/web/src/player/Controller.tsx`](apps/web/src/player/Controller.tsx): a tap on _Before_ or _After_ calls `request('player:guess', { guess })`.
2. [`apps/web/src/lib/socket.ts`](apps/web/src/lib/socket.ts): `request()` emits with a 15 s ack timeout and turns a failed `Ack` into a `RequestError`.
3. [`apps/server/src/gateway/game.gateway.ts`](apps/server/src/gateway/game.gateway.ts): `guess()` checks the body, wrapped in `handle()`, which turns a `GameError` into `{ ok: false, error, message }`.
4. [`apps/server/src/rooms/rooms.service.ts`](apps/server/src/rooms/rooms.service.ts): `requirePlayer(socketId)` resolves the seat from the socket id and refreshes the room's activity time.
5. [`apps/server/src/game/room.ts`](apps/server/src/game/room.ts): `Room.guess()` checks the phase and turn, scores with `isGuessCorrect` from [`libs/contracts/src/game.ts`](libs/contracts/src/game.ts), moves to `reveal` or `ended` and sets the next comparison year.
6. Back in the gateway, `broadcast()` emits `Room.toState()` as `room:state` to the room's Socket.IO room.
7. [`apps/web/src/lib/socket.ts`](apps/web/src/lib/socket.ts): `useRoomState()` updates both pages. [`HostStage`](apps/web/src/host/HostStage.tsx) shows the reveal, and [`use-host-playback.ts`](apps/web/src/host/use-host-playback.ts) plays the next track's URI after `turn:next`.

Creating a room takes the same path: `HostSetup` → `host:create` with the host's Spotify token → `SpotifyService.fetchPlaylist` → `RoomsService.createRoom` → `{ code, hostToken }`, which is stored in `sessionStorage`.

## Conventions

- **The server is authoritative (ADR 0003).** Clients send intents. The server checks the phase, the role and the turn, and every client gets the whole `RoomState`. No client computes game state.
- **Identity comes from the socket id, never from the payload.** `RoomsService.sessions` maps socket ids to seats. Reconnecting clients re-claim their seat with `hostToken` or `playerToken` through `host:resume` or `player:resume` (see `useOnConnect`).
- **Every gateway handler takes `body: unknown`**, validates it with `stringField`/`settingsOf`, runs inside `this.handle()` and returns the `Ack`. Errors are `GameError` with an `ErrorCode` from `events.ts`. A new code must be added to that union.
- **Adding an event** touches `libs/contracts/src/events.ts` (the event map), the gateway handler and the client `request()` call. `request()` infers the payload and ack types from the event map.
- **Rules both sides need go in `contracts`** (for example `isValidGameSettings`, so the settings form and the server agree).
- **Tests run against real collaborators.** The gateway spec starts the real Nest app with `createApp()` and connects real `socket.io-client` sockets. The web specs swap `socket.io-client` for [`FakeSocket`](apps/web/test/fake-socket.ts) with `jest.mock`.
- **Storage scopes are deliberate.** The host seat lives in `sessionStorage` (per tab). The player seat, the Spotify tokens and the remembered settings live in `localStorage`.
- **Domain words come from [GLOSSARY.md](GLOSSARY.md):** Room, Host, Player, Remove, Comparison year, Target score.

## Hazards

- **Release years must not reach a browser before the reveal.** `Room.toState()` copies `currentTrack` field by field so that `releaseYear` stays out. Playlists load on the server for the same reason (ADR 0007). Never spread a `RevealedTrack` into state.
- **The esbuild build relies on decorator metadata.** [`esbuild.config.cjs`](apps/server/esbuild.config.cjs) transpiles every `.ts` with `tsc` so that Nest can inject by constructor type. If you remove that plugin or add `isolatedModules`-only transpiling, DI breaks at runtime and the tests still pass. The esbuild bundle and the tests compile through different paths (esbuild vs ts-jest).
- **Paths are resolved relative to something other than the source.** `defaultWebDist()` resolves `../web` from `__dirname`, which only works from the bundle in `dist/apps/server/`. The Vite middleware uses `process.cwd()/apps/web`, so `make dev` must run from the repo root.
- **All state lives in memory, in one process.** A restart loses every room, and you cannot run two instances. Rooms close after 30 minutes idle, and disconnected players are removed after 60 s (`RoomsService`).
- **Spotify login breaks on `localhost`.** Spotify accepts only `127.0.0.1` as a plain-HTTP redirect, so `HostPage` redirects `localhost` → `127.0.0.1`. Use `127.0.0.1` in dev.
- **Browsers block audio until a click.** `useHostPlayback().activate` must run from a click handler. Without one, the host shows a "start playback" prompt (`needsActivation`).
- **`turn:next` is the one event that both roles may send.** The host and the _next_ player may both advance, and the role branching happens in the gateway, not in `Room`.
- **The code drifts from CODING_STANDARDS.** Most classes (`Room`, `RoomsService`, `GameGateway`) use TypeScript `private` and `_phase`, not `#private`. Only `Room.#settings` and the newer web code follow the standard. Use `#` in new code, and don't mass-rewrite unrelated code.
- **The churn hotspots** are `package.json`/the lockfile, `app-config.ts`, `events.ts`, `HostPage.tsx` and `game.gateway.spec.ts`. `.env.dist` shows up in the history, but it was renamed to `.env.example`.
