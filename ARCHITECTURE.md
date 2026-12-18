# Architecture

Verified against 1109904 on 2026-12-18.

Track Arcade is a music party game for Spotify playlists. One Node.js process does everything: a NestJS server holds the rooms in memory, decides every game rule over Socket.IO, reads playlists from Spotify with the host's token, and serves the React web app from the same origin. The web app has two faces. The **Host** screen (TV or laptop) logs in to Spotify and plays the music in the browser. The **Player** controller (phone) only sends guesses. Shared types and events sit in `libs/contracts`, which esbuild inlines into the server bundle and Vite inlines into the web bundle.

## Commands

| Task                      | Command          | Notes                                                                         |
|---------------------------|------------------|-------------------------------------------------------------------------------|
| Install, write `.env`     | `make dev-setup` | `npm ci`, then `.env` from `.env.example` with `DEMO_MODE=true`               |
| Dev server (live reload)  | `make dev`       | `nx run server:serve`: esbuild watch + Vite middleware, http://127.0.0.1:3000 |
| Build                     | `make build`     | `dist/apps/server/server.js` and `dist/apps/web/`                             |
| Test                      | `make test`      | Jest in all three projects (214 server, 182 web, 50 contracts tests)           |
| Lint, type-check, format  | `make lint`      | ESLint + `tsc` per project, then `prettier --check .`                         |
| Format                    | `make format`    |                                                                               |
| Run the built app         | `npm start`      | builds both, then `node dist/apps/server/server.js`                           |
| Run with Docker           | `docker compose up -d` | add `-f compose.https.yaml` for Caddy + TLS; _unverified here_          |
| Release image             | `make release`   | local `docker build` only; CI runs it after a release; _unverified here_      |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `make lint`, `make build`, `make test` and a Docker smoke test against `GET /api/config`. [`release-pr.yml`](.github/workflows/release-pr.yml) and [`release.yml`](.github/workflows/release.yml) drive Nx Release (see AGENTS.md).

## Layout

- [`libs/contracts/src/`](libs/contracts/src/): the wire contract. [`events.ts`](libs/contracts/src/events.ts) holds the Socket.IO event maps, `Ack<T>`, `ErrorCode` and `ClientConfig`. [`game.ts`](libs/contracts/src/game.ts) holds `RoomState`, the game modes (`GAME_MODES`) and the tagged unions keyed by `mode` (`GameSettings`, `Guess`, `TurnResult`, `GameState`), the settings limits and defaults per mode, and the pure rules both sides share (`isGuessCorrect`, `isTimelinePlacementCorrect`, nickname and settings validation, `pickGameSettings`). It depends on nothing and is imported as `@track-arcade/contracts` (path alias in [`tsconfig.base.json`](tsconfig.base.json)).
- [`apps/server/src/`](apps/server/src/): the NestJS server. It depends on `contracts`.
  - [`main.ts`](apps/server/src/main.ts): bootstrap. `createApp()` (also used by the tests) mounts the Vite middleware in dev or serves `dist/apps/web` with an SPA fallback.
  - [`app.module.ts`](apps/server/src/app.module.ts): one dynamic module that wires config, controller, services and gateway.
  - [`config/`](apps/server/src/config/): env → `AppConfig`, the LAN or `PUBLIC_URL` join address, and `GET /api/config`.
  - [`game/room.ts`](apps/server/src/game/room.ts): `Room`, the pure game state machine (`lobby → guessing ⇄ reveal → ended`). It owns players, turn order, phases, removal, scoring to the target score and the end of the playlist, and the **Starting song** (ADR 0012): it draws one by position when the room is created and on `restart()`, keeps it through every settings change in the lobby (a change of **Game mode** too), takes it out of the deck, and refuses a playlist shorter than `MINIMUM_PLAYLIST_TRACKS` (2) with `PLAYLIST_TOO_SHORT`. Everything mode-specific goes to a `GameMode`. No I/O.
  - [`game/game-mode.ts`](apps/server/src/game/game-mode.ts): the `GameMode` interface (`lobby(start)`, `begin(start, shuffle)`, `judge`, `toState`), `GameStart` (the **Starting song** and the `deck` without it, which `Room` hands to `lobby` and `begin`), plus `GameError`, `Playlist`, `Shuffle` and `fisherYatesShuffle` (ADR 0011, ADR 0012).
  - [`game/modes/`](apps/server/src/game/modes/): one rules module per game mode (`higher-or-lower.ts` holds the **Comparison year**, which starts at the **Starting song**'s year; `timeline.ts` holds the **Row**, which starts as `[startingSong]`), and `createGameMode(settings)` in `index.ts`, a `switch` on `settings.mode`. [`game/testing.ts`](apps/server/src/game/testing.ts) has the shared test helpers (`trackOf`, `playlistOf`, `inOrder`).
  - [`rooms/rooms.service.ts`](apps/server/src/rooms/rooms.service.ts): the in-memory room registry. It maps socket ids to host or player seats, holds the 60 s reconnect grace timers and the 30-minute idle prune, and generates room codes.
  - [`gateway/game.gateway.ts`](apps/server/src/gateway/game.gateway.ts): the Socket.IO handlers. Each one validates the raw body, calls `RoomsService`/`Room`, broadcasts `room:state` and returns an `Ack`.
  - [`spotify/`](apps/server/src/spotify/): pages through a playlist with the host's access token and drops tracks without a release year. [`demo-playlist.ts`](apps/server/src/spotify/demo-playlist.ts) is the `DEMO_MODE` playlist.
  - [`dev/vite-dev-middleware.ts`](apps/server/src/dev/vite-dev-middleware.ts): dev only. It runs Vite in middleware mode (ADR 0010).
- [`apps/web/src/`](apps/web/src/): the React 19 SPA. It depends on `contracts`, `socket.io-client` and the Spotify Web API and Playback SDK.
  - [`App.tsx`](apps/web/src/App.tsx) + [`lib/router.ts`](apps/web/src/lib/router.ts): a hand-rolled router for `/`, `/host`, `/callback` and `/join/:code`.
  - [`lib/`](apps/web/src/lib/): `socket.ts` (one socket per tab, a typed `request()` wrapper, `useRoomState`), `config.ts` (`/api/config`), `storage.ts` (JSON storage that never throws) and `join-url.ts`.
  - [`modes/`](apps/web/src/modes/): the registry of game modes. [`types.ts`](apps/web/src/modes/types.ts) defines `GameModeEntry`: name, description, settings fields as data (none today), `minimumTracks`, the lobby line, and three views (an optional `LobbyView` under the shared **Starting song** card, `StageView`, `PhoneView`). "Song N of M" is `trackCount − 1` for every mode, in `HostStage`. [`registry.ts`](apps/web/src/modes/registry.ts) maps each `GameModeId` to its entry (`modeEntry(id)`). Each mode has a folder (`higher-or-lower/`, `timeline/`) with its `entry.ts`, views and CSS.
  - [`host/`](apps/web/src/host/): the host screen. `HostPage` switches on the phase between `HostSetup` (Spotify login and playlist choice), `HostLobby` (with the shared _Starting song_ card for every mode), `HostStage` and `HostGameOver`. These shells look the mode up with `modeEntry(state.game.mode)` and hold no mode-specific markup. `GameSettingsForm` has the mode picker and builds each mode's fields from the registry; `remembered-settings.ts` keeps the last mode and the settings of each mode. The `use-host-*` hooks own the session and the playback; in the lobby, `useHostPlayback` plays `state.startingSong`, whose URI a mode switch does not change, so the music plays on.
  - [`player/`](apps/web/src/player/): the phone controller (`JoinForm`, `Controller`, `use-player-session`). `Controller` keeps the header, the dock, errors and _Next song_, and renders the mode's `PhoneView` while guessing and at the reveal.
  - [`spotify/`](apps/web/src/spotify/): PKCE login and token refresh (`auth.ts`), the Web Playback SDK wrapper (`player.ts`), and the host's own playlist list (`playlists.ts`).
  - [`ui/`](apps/web/src/ui/): shared `Button`, layout helpers and CSS modules. The visual rules are in [DESIGN.md](DESIGN.md).
- [`apps/web/test/`](apps/web/test/): `FakeSocket`, the shared `RoomState` fixtures ([`room-state.ts`](apps/web/test/room-state.ts): `roomStateFixture`, `timelineGame`, `revealedTrack`) and the Jest setup for the web tests.
- [`docs/`](docs/): [specs](docs/specs/), [ADRs](docs/adr/), [guides](docs/guides/), the v1 [design doc](docs/designs/) and [agent docs](docs/agents/). `docs/reviews/` is git-ignored.
- Deployment: [`Dockerfile`](Dockerfile) (two stages, runs `dist/apps/server/server.js`), [`compose.yaml`](compose.yaml) (host networking), and [`compose.https.yaml`](compose.https.yaml) + [`Caddyfile`](Caddyfile) (TLS overlay, ADR 0009).
- Uninteresting: `dist/`, `node_modules/`, `.nx/` (generated), `apps/web/public/` (icons).

## Flow: a player's guess

1. The mode's `PhoneView` ([`HigherOrLowerPhone`](apps/web/src/modes/higher-or-lower/HigherOrLowerPhone.tsx): a tap on _Before_ or _After_; [`TimelinePhone`](apps/web/src/modes/timeline/TimelinePhone.tsx): a **Gap**, then _Place_) calls `onGuess(guess)` with a `Guess` for its mode.
2. [`apps/web/src/player/Controller.tsx`](apps/web/src/player/Controller.tsx) marks the phone busy and calls `request('player:guess', { guess })` through `PlayerPage`. [`lib/socket.ts`](apps/web/src/lib/socket.ts): `request()` emits with a 15 s ack timeout and turns a failed `Ack` into a `RequestError`, which the controller shows in its dock.
3. [`apps/server/src/gateway/game.gateway.ts`](apps/server/src/gateway/game.gateway.ts): `guess()` checks only that the body has a `guess` object with a known `mode` (`INVALID_INPUT`), wrapped in `handle()`, which turns a `GameError` into `{ ok: false, error, message }`.
4. [`apps/server/src/rooms/rooms.service.ts`](apps/server/src/rooms/rooms.service.ts): `requirePlayer(socketId)` resolves the seat from the socket id and refreshes the room's activity time.
5. [`apps/server/src/game/room.ts`](apps/server/src/game/room.ts): `Room.guess()` checks the phase and the turn, then calls the rules module's `judge()`. The module ([`modes/`](apps/server/src/game/modes/)) rejects a guess for another mode or out of range (`INVALID_INPUT`), scores it (`isGuessCorrect` or `isTimelinePlacementCorrect` from [`libs/contracts/src/game.ts`](libs/contracts/src/game.ts)), updates its state (the next comparison year, or the song inserted into the **Row**) and returns a `TurnResult`. `Room` adds the point and moves to `reveal` or `ended`.
6. Back in the gateway, `broadcast()` emits `Room.toState()` as `room:state`, with the module's `toState()` as `game`, to the room's Socket.IO room.
7. [`apps/web/src/lib/socket.ts`](apps/web/src/lib/socket.ts): `useRoomState()` updates both pages. [`HostStage`](apps/web/src/host/HostStage.tsx) renders the mode's `StageView` for the reveal (Timeline slides the song from the chosen **Gap** to its place), and [`use-host-playback.ts`](apps/web/src/host/use-host-playback.ts) plays the next track's URI after `turn:next`.

Creating a room takes the same path: `HostSetup` → `host:create` with the host's Spotify token and the remembered settings → `SpotifyService.fetchPlaylist` → `RoomsService.createRoom` → `new Room`, which refuses a playlist of fewer than 2 songs with `PLAYLIST_TOO_SHORT`, draws the **Starting song**, builds the rules module with `createGameMode` and calls its `lobby(start)` → `{ code, hostToken }`, which is stored in `sessionStorage`. `HostSetup` does not retry a refused room in another mode: on `PLAYLIST_TOO_SHORT` it asks the host to pick another playlist.

## Conventions

- **The server is authoritative (ADR 0003).** Clients send intents. The server checks the phase, the role and the turn, and every client gets the whole `RoomState`. No client computes game state.
- **Identity comes from the socket id, never from the payload.** `RoomsService.sessions` maps socket ids to seats. Reconnecting clients re-claim their seat with `hostToken` or `playerToken` through `host:resume` or `player:resume` (see `useOnConnect`).
- **Every gateway handler takes `body: unknown`**, validates it with `stringField`/`settingsOf`, runs inside `this.handle()` and returns the `Ack`. Errors are `GameError` with an `ErrorCode` from `events.ts`. A new code must be added to that union.
- **Adding an event** touches `libs/contracts/src/events.ts` (the event map), the gateway handler and the client `request()` call. `request()` infers the payload and ack types from the event map.
- **Game modes are rules modules behind tagged unions (ADR 0011).** Adding a mode touches: its id in `GAME_MODES` and its members of the unions in `game.ts`, a `GameMode` in `apps/server/src/game/modes/` plus a case in `createGameMode`, and a registry entry with its views in `apps/web/src/modes/`. `Room`, the gateway and the shared screens stay untouched. Narrow with `state.game.mode` / `lastResult.mode`, never with field checks.
- **Settings pass through `pickGameSettings`** before they reach `room:state` or storage, so another mode's fields never leak.
- **Rules both sides need go in `contracts`** (for example `isValidGameSettings`, so the settings form and the server agree).
- **Tests run against real collaborators.** The gateway spec starts the real Nest app with `createApp()` and connects real `socket.io-client` sockets. The web specs swap `socket.io-client` for [`FakeSocket`](apps/web/test/fake-socket.ts) with `jest.mock`.
- **Storage scopes are deliberate.** The host seat lives in `sessionStorage` (per tab). The player seat, the Spotify tokens and the remembered settings live in `localStorage`.
- **Domain words come from [GLOSSARY.md](GLOSSARY.md):** Room, Host, Player, Remove, Game mode, Comparison year, Target score, Starting song, Row, Gap.

## Hazards

- **Release years must not reach a browser before the reveal.** `Room.toState()` copies `currentTrack` field by field so that `releaseYear` stays out. A rules module's `toState()` must never expose the current song's year before `judge()`; `RoomState.startingSong` (with its `releaseYear`) and Timeline's `row` are face up on purpose, which is why `Room` takes the **Starting song** out of the deck: playing it as a turn would give a free point. The current song only joins the `row` in `judge()`. Playlists load on the server for the same reason (ADR 0007). Never spread a `RevealedTrack` into state.
- **The esbuild build relies on decorator metadata.** [`esbuild.config.cjs`](apps/server/esbuild.config.cjs) transpiles every `.ts` with `tsc` so that Nest can inject by constructor type. If you remove that plugin or add `isolatedModules`-only transpiling, DI breaks at runtime and the tests still pass. The esbuild bundle and the tests compile through different paths (esbuild vs ts-jest).
- **Paths are resolved relative to something other than the source.** `defaultWebDist()` resolves `../web` from `__dirname`, which only works from the bundle in `dist/apps/server/`. The Vite middleware uses `process.cwd()/apps/web`, so `make dev` must run from the repo root.
- **All state lives in memory, in one process.** A restart loses every room, and you cannot run two instances. Rooms close after 30 minutes idle, and disconnected players are removed after 60 s (`RoomsService`).
- **Spotify login breaks on `localhost`.** Spotify accepts only `127.0.0.1` as a plain-HTTP redirect, so `HostPage` redirects `localhost` → `127.0.0.1`. Use `127.0.0.1` in dev.
- **Browsers block audio until a click.** `useHostPlayback().activate` must run from a click handler. Without one, the host shows a "start playback" prompt (`needsActivation`).
- **`turn:next` is the one event that both roles may send.** The host and the _next_ player may both advance, and the role branching happens in the gateway, not in `Room`.
- **The code drifts from CODING_STANDARDS.** Most classes (`Room`, `RoomsService`, `GameGateway`) use TypeScript `private` and `_phase`, not `#private`. Only `Room.#settings`/`#game`, the rules modules and the newer web code follow the standard. Use `#` in new code, and don't mass-rewrite unrelated code.
- **The churn hotspots** are `package.json`/the lockfile, `app-config.ts`, `events.ts`, `HostPage.tsx` and `game.gateway.spec.ts`. `.env.dist` shows up in the history, but it was renamed to `.env.example`.
