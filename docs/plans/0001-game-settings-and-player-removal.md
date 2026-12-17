# Plan: Game settings and player removal

- **Spec:** [0001](../specs/0001-game-settings-and-player-removal.md)
- **Branch:** `feat/game-settings-and-player-removal`
- **Status:** In progress

## Tree

```
core ─┬─► A  Room ───────────┬─► C  Gateway ──────┐
      ├─► B  RoomsService ───┘                     │
      ├─► P  Phone ────────────────────────────────┤
      ├─► S  Settings form ──┐                     ├─► integration
      ├─► R  Remove dialog ──┼─► H  Host screen ───┘
      └─► M  Remembered ─────┘
```

Six tasks start at once (A, B, P, S, R, M); C and H follow when their Needs are done.

## Core contract

- **Files:**
    - `libs/contracts/src/game.ts`: add `GameSettings`, `DEFAULT_GAME_SETTINGS`, `GAME_SETTINGS_LIMITS` (`{ targetScore: { min: 1, max: 50 }, startingYear: { min: 1900 } }`) and `isValidGameSettings(value: unknown, now: Date): value is GameSettings`, fully implemented as the spec's Contract says (it is small and every task relies on it). Remove `GAME_RULES`. Replace `RoomState.targetScore` with `RoomState.settings: GameSettings`.
    - `libs/contracts/src/game.spec.ts`: tests for `isValidGameSettings` with `now = new Date('2026-06-01')`: 1, 50, 1900, 2026 accepted; target 0, 51, -1, 10.5, `"10"`, missing field; year 1899, 2027, 1999.5; `null`, a string and an array rejected. An object with an extra field is accepted.
    - `libs/contracts/src/events.ts`: `ErrorCode` gains `INVALID_SETTINGS` and `PLAYER_NOT_FOUND`. `CreateRoomRequest.settings?: GameSettings`. `ClientToServerEvents` gains `'host:settings': (req: GameSettings, ack: (res: Ack) => void) => void` and `'host:remove-player': (req: { playerId: string }, ack: (res: Ack) => void) => void`. `ServerToClientEvents` gains `'player:removed': (payload: { reason: string }) => void`.
    - `apps/server/src/game/room.ts` (stubs only): constructor becomes `(code, playlist, settings: GameSettings = DEFAULT_GAME_SETTINGS, shuffle = fisherYatesShuffle)`; a `settings` getter; `changeSettings(settings: GameSettings): void` that throws `new Error('Not implemented')`. Replace `GAME_RULES` with the room's settings where it is read today (so behaviour with the defaults is unchanged), and `toState()` returns `settings` instead of `targetScore`.
    - `apps/server/src/game/room.spec.ts`: `makeRoom` passes `DEFAULT_GAME_SETTINGS` before `noShuffle`. Nothing else.
    - `apps/server/src/rooms/rooms.service.ts` (stubs only): `createRoom(playlist, hostSocketId, settings: GameSettings = DEFAULT_GAME_SETTINGS)` passes the settings to `new Room`; `removePlayerByHost(hostSocketId: string, playerId: string): { room: Room; socketIds: string[] }` throws `new Error('Not implemented')`.
    - `apps/web/src/host/Scoreboard.tsx`: `state.targetScore` → `state.settings.targetScore`.
    - `apps/web/src/home/HomePage.tsx`: `GAME_RULES.startComparisonYear` / `.targetScore` → `DEFAULT_GAME_SETTINGS.startingYear` / `.targetScore`.
    - `apps/web/src/player/Controller.spec.tsx`: the `base` fixture's `targetScore: 10` → `settings: { targetScore: 10, startingYear: 2000 }`.
- **Verify:** `make lint` and `make test` pass; `grep -rn GAME_RULES apps libs` finds nothing.
- [x] Done

The edits to `Scoreboard.tsx`, `HomePage.tsx`, `room.spec.ts` and `Controller.spec.tsx` are mechanical renames so the tree compiles; after the core is frozen those files belong to the tasks below.

## Tasks

### A. Room keeps and applies the game settings

- **Needs:** core
- **Owns:** `apps/server/src/game/room.ts`, `apps/server/src/game/room.spec.ts`
- **Brief:** Make `Room` play by its `GameSettings`. Store a copy holding only `targetScore` and `startingYear` (never the caller's object, so extra fields never reach `room:state`). The comparison year is `settings.startingYear` in the lobby, and `beginGame()` (start and restart) resets it to the current `startingYear`. A guess ends the game when the score reaches `settings.targetScore`. `changeSettings(settings)` is allowed in `lobby` and `ended` only, otherwise it throws `GameError('WRONG_PHASE', …)` and changes nothing. In the lobby it also sets the comparison year; on `ended` it must not change `winnerIds`, scores, `lastResult` or the comparison year shown. `changeSettings` does not validate: the gateway does that with the clock. Existing `removePlayer` already covers host removal; add tests that pin the spec's cases: in `reveal`, removing `nextPlayerId` makes the player after them next; in `ended`, removing a winner drops them from `winnerIds`; removing the only player mid-game ends with no winners. Tests (TDD, through the public API and `toState()`): defaults; a room built with `{ 5, 1995 }` shows `comparisonYear` 1995 in the lobby; `changeSettings({ 7, 1985 })` in the lobby then start judges the first guess against 1985 with `lastResult.previousYear` 1985; target 1 ends at the first correct guess; `WRONG_PHASE` in `guessing` and `reveal`; changing on `ended` keeps the result, and `restart()` uses the new settings.
- **Verify:** `npx nx test server --testFile=room.spec.ts`
- [x] Done

### B. RoomsService removes a player for the host

- **Needs:** core
- **Owns:** `apps/server/src/rooms/rooms.service.ts`, `apps/server/src/rooms/rooms.service.spec.ts`
- **Brief:** Implement `removePlayerByHost(hostSocketId, playerId)`. It throws `GameError('NOT_HOST', …)` unless the socket is the host of a room (reuse `requireHost`), and `GameError('PLAYER_NOT_FOUND', 'That player is no longer in the room.')` unless `playerId` is a player of that host's room (a player of another room counts as not found). It collects the socket ids whose session is that player, then removes the player through the existing private `removePlayer` (which deletes those sessions and clears any grace timer), and returns `{ room, socketIds }`. Log it as removed by the host, not as having left. It does not call the listener: the gateway broadcasts. Tests: a removed player's sessions are gone (`sessionOf` is undefined, `requirePlayer` throws `NOT_A_PLAYER`); their token fails `resumePlayer` with `INVALID_SESSION`; they can `joinPlayer` again with the same nickname and get a new id and 0 points; removing a disconnected player clears the grace timer (advancing past `RECONNECT_GRACE_MS` does not call the listener); `NOT_HOST` from a player socket; `PLAYER_NOT_FOUND` for an unknown id and for a player of another room, with the room unchanged; `createRoom` with settings passes them to the room.
- **Verify:** `npx nx test server --testFile=rooms.service.spec.ts`
- [x] Done

### C. Gateway handles settings and removal

- **Needs:** A, B
- **Owns:** `apps/server/src/gateway/game.gateway.ts`, `apps/server/src/gateway/game.gateway.spec.ts`
- **Brief:** Add a module-level `PLAYER_REMOVED_REASON = 'The host removed you from the game.'` and a `settingsOf(value: unknown): GameSettings` helper that throws `GameError('INVALID_SETTINGS', …)` unless `isValidGameSettings(value, new Date())`. `host:create`: when `body.settings` is not `undefined`, validate it before loading the playlist (an invalid one creates no room and makes no Spotify call); pass it to `createRoom`. `host:settings`: `requireHost` first (`NOT_HOST`), then validate the body (`INVALID_SETTINGS`), then `room.changeSettings` (`WRONG_PHASE`), then broadcast. `host:remove-player`: `stringField(body, 'playerId')` (`INVALID_INPUT`), then `rooms.removePlayerByHost`; emit `player:removed` with `PLAYER_REMOVED_REASON` to the returned socket ids, make those sockets leave the socket.io room (`this.server.in(socketIds).socketsLeave(code)`), then broadcast. Only this handler sends `player:removed`; a grace-period timeout keeps sending nothing. Integration tests covering every server-side acceptance criterion in the spec: create without settings and with `{ 5, 1995 }`; invalid create acks `INVALID_SETTINGS`; `host:settings` in the lobby reaches every socket; start uses 1985; target 1; the limits table (compute the maximum as `new Date().getFullYear()`, since the exact year is pinned in the contracts tests); `WRONG_PHASE` in `guessing` and `reveal`; game-over change then restart; `NOT_HOST` for both events; every removal case (lobby, active player in `guessing` keeps `currentTrack`, `reveal` next player, only player, winner on game over); the removed socket gets `player:removed` and then no `room:state` (record a counter on that socket and check it stays put after the others receive theirs); old token `INVALID_SESSION`; rejoin with the same nickname at 0 points; unknown id `PLAYER_NOT_FOUND`, missing or empty id `INVALID_INPUT`, room unchanged.
- **Verify:** `npx nx test server --testFile=game.gateway.spec.ts`
- [x] Done

### P. Phone shows the settings and the removal

- **Needs:** core
- **Owns:** `apps/web/src/lib/socket.ts`, `apps/web/src/player/Controller.tsx`, `apps/web/src/player/Controller.spec.tsx`, `apps/web/src/player/PlayerPage.tsx`
- **Brief:** In `useRoomState`, handle `player:removed` like `room:closed`: clear the state and set `closedReason` to the payload's `reason` (document this on the hook). `PlayerPage` already drops the seat and shows `closedReason` on the join form; keep the _away too long_ fallback for a player who vanishes from `room:state` without the event, and change `PlayerPage` only if needed for that. In `Controller`'s lobby view, add the read-only line _First to {n} points · starts at {year}_ from `state.settings`, with _point_ for a target of 1. Tests in `Controller.spec.tsx`: the lobby line for `{ 7, 1985 }` and for target 1. If `PlayerPage` changes, cover the removed path with a test that fakes the socket.
- **Verify:** `npx nx test web --testFile=Controller.spec.tsx`
- [x] Done

### S. Game settings form

- **Needs:** core
- **Owns:** `apps/web/src/host/GameSettingsForm.tsx`, `apps/web/src/host/GameSettingsForm.module.css`, `apps/web/src/host/GameSettingsForm.spec.tsx`
- **Brief:** Export `GameSettingsForm({ settings, disabled, onChange }: { settings: GameSettings; disabled?: boolean; onChange: (settings: GameSettings) => void })`. Two labelled number inputs, _Target score_ and _Starting year_, with `min`/`max`/`step=1` from `GAME_SETTINGS_LIMITS` (the year's max is the current year from `new Date()`). Keep a local draft so the host can type freely; call `onChange` with both values only when the draft passes `isValidGameSettings`, and mark an invalid field (`aria-invalid`) with a short hint of the range instead. When `settings` from the server changes, reset the draft to it. No requests here: the parent sends. Style per `DESIGN.md` (inputs use `surface-2`; reuse `ui.input` and `ui.label` from `ui/ui.module.css`). Tests: renders the given values and limits; typing a valid value calls `onChange` with both fields; typing 51 or 1899 does not call it and marks the field invalid; new `settings` props reset the draft; `disabled` disables both inputs.
- **Verify:** `npx nx test web --testFile=GameSettingsForm.spec.tsx`
- [x] Done

### R. Remove-player confirmation

- **Needs:** core
- **Owns:** `apps/web/src/host/RemovePlayerDialog.tsx`, `apps/web/src/host/RemovePlayerDialog.module.css`, `apps/web/src/host/RemovePlayerDialog.spec.tsx`
- **Brief:** Export `RemovePlayerDialog({ player, busy, onConfirm, onCancel }: { player: PlayerView | null; busy?: boolean; onConfirm: (playerId: string) => void; onCancel: () => void })`. With `player` null it renders nothing. Otherwise a modal (`role="dialog"`, `aria-modal`, labelled by its question) asking _Remove {nickname} from the game?_ with a _Remove_ button (danger styling) and a _Cancel_ button; Escape and a click on the backdrop cancel; focus starts on _Cancel_. Do not rely on `HTMLDialogElement.showModal`, which jsdom lacks. Style per `DESIGN.md` (modal surface `surface-2`, `rounded.md`). Tests: nothing rendered for null; the question names the player; _Remove_ calls `onConfirm` with the id; _Cancel_ and Escape call `onCancel` and never `onConfirm`; `busy` disables _Remove_.
- **Verify:** `npx nx test web --testFile=RemovePlayerDialog.spec.tsx`
- [x] Done

### M. Remembered settings

- **Needs:** core
- **Owns:** `apps/web/src/host/remembered-settings.ts`, `apps/web/src/host/remembered-settings.spec.ts`
- **Brief:** Export `readRememberedSettings(now: Date = new Date()): GameSettings | null`, which reads `localStorage['track-arcade:settings']` through `readJson` from `lib/storage` and returns it only if it passes `isValidGameSettings(value, now)`, copied down to the two fields; otherwise `null`. Export `rememberSettings(settings: GameSettings): void`, which writes it with `writeJson`. Neither throws when storage is unavailable. Tests: round trip; nothing stored gives `null`; malformed JSON, `{ targetScore: 0, startingYear: 1995 }` and a year after `now` give `null`.
- **Verify:** `npx nx test web --testFile=remembered-settings.spec.ts`
- [x] Done

### H. Host screen

- **Needs:** S, R, M
- **Owns:** `apps/web/src/host/HostPage.tsx`, `apps/web/src/host/HostLobby.tsx`, `apps/web/src/host/HostGameOver.tsx`, `apps/web/src/host/Scoreboard.tsx`, `apps/web/src/host/HostSetup.tsx`, `apps/web/src/host/host.module.css`, `apps/web/src/host/host-screen.spec.tsx`
- **Brief:** Settings: `HostLobby` and `HostGameOver` render `GameSettingsForm` with `state.settings` and an `onSettingsChange` prop. `HostPage` sends `request('host:settings', settings)` and, once it acks, calls `rememberSettings`; errors go to the existing `actionError`. `HostSetup` sends `settings: readRememberedSettings() ?? undefined` with `host:create` and, after a successful create with remembered settings, keeps them remembered (with none, nothing is written). Removal: each player in the lobby list (`HostLobby` chips) and on the `Scoreboard` (shown during the game and on game over) becomes a button with an accessible name such as _Remove Sam_ when an `onSelectPlayer` prop is given; `HostPage` keeps the selected player in state and renders `RemovePlayerDialog`. On confirm it sends `request('host:remove-player', { playerId })` and closes the dialog; on cancel it sends nothing. If the selected player disappears from `state.players` (they left), close the dialog. Keep the scoreboard readable on the TV: the remove affordance must not crowd the rows (see `DESIGN.md`). Tests in `host-screen.spec.tsx`, rendering `HostLobby` and `Scoreboard` with fake callbacks: selecting a player opens the question _Remove Sam from the game?_; _Cancel_ calls no remove callback; _Remove_ calls it with the id; the settings form in the lobby shows the room's settings. Wire `HostPage` the same way but test it through these components, not through `HostPage` itself (it needs the Spotify and config stack).
- **Verify:** `npx nx test web` and `npx nx lint web`
- [x] Done

## Integration

- **Wires:** nothing left to register: the gateway's new handlers are picked up by `@SubscribeMessage`, and the host and phone pages already use the components. Integration updates the user docs: `docs/guides/how-to-play.md` (the target score and the starting year are the host's choice, defaults 10 and 2000; the host can remove a player), `ROADMAP.md` (mark the v1.1 settings item done), the home page copy in `apps/web/src/home/HomePage.tsx` if it should say the defaults can change, and `docs/specs/README.md` status.
- **Verify:**
    - `make lint` and `make test`: every server and contracts acceptance criterion is covered by tests in tasks A, B, C and the core.
    - `make dev` with `DEMO_MODE=true`, a host tab and two phone tabs (the `run` skill drives this):
        - Lobby: set 7 and 1985; both phones show _First to 7 points · starts at 1985_. Start; the first song is judged against 1985.
        - Remove the active player from the scoreboard: the question appears; _Cancel_ changes nothing; _Remove_ passes the turn with the same song, and that phone shows the join form with _The host removed you from the game._ Rejoining with the same nickname starts at 0.
        - Set target 1 in the lobby of a new game: the first correct guess wins. On game over, change to 3 and 1970, _Play again_: the game uses them.
        - Reload the host, create a new room: it opens with the last settings. Put `{"targetScore":0}` in `localStorage['track-arcade:settings']` and create again: defaults.
        - The _away too long_ path is unchanged: only `host:remove-player` emits `player:removed` (task C), and `PlayerPage`'s absence check still shows the old message (task P).
- [x] Done

## Deviations

- **S (settings form):** the draft resets only when the values in `settings` change, not on every new `room:state` object, so an unrelated broadcast (a player joining) does not wipe what the host is typing.
- **R (remove dialog):** adds the line _Their score will be lost._ under the question; focus on _Cancel_ uses `autoFocus` because the shared `Button` does not forward refs.
- **C (gateway):** skips `player:removed` and `socketsLeave` when the removed player has no connected socket.
- **H (host screen):** the plan left `apps/web/src/host/HostStage.tsx` unowned, and it renders the in-game `Scoreboard` without `onSelectPlayer`, so mid-game removal had no button. Integration adds `onSelectPlayer` to `HostStageProps` and passes it from `HostPage`. `HostPage` derives the selected player from `state.players` instead of closing the dialog in an effect. Every valid keystroke in the settings form sends `host:settings` (no debounce).
- **Integration:** `GameSettingsForm` ignores the server's echoes of settings it sent itself, so typing a two-digit score or a half-typed year is not reset by the broadcast of an earlier keystroke.
- **Integration:** the acceptance criterion on the grace-period removal was reworded (user's decision): a phone back after the grace period shows _Your seat in this room has expired_ (failed resume), unchanged from `develop`; _away too long_ only shows when it finds itself missing from `room:state`.
