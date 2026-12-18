# Plan: Lobby music in every game mode

- **Spec:** [0003](../specs/0003-lobby-music-in-every-game-mode.md)
- **Branch:** `feat/lobby-music`
- **Status:** In progress

## Tree

```
core ─┬─► S1 Higher or Lower rules ─┐
      ├─► S2 Timeline rules ────────┴─► S3 Room ─► S4 Gateway ─┐
      ├─► W1 Host page: setup and music ───────────────────────┤
      ├─► W2 Host screens ─────────────────────────────────────┤
      ├─► W3 Settings form ────────────────────────────────────┼─► integration
      ├─► W4 Remembered settings ──────────────────────────────┤
      └─► D1 Player-facing docs ───────────────────────────────┘
```

The server is a chain for the same reason as in spec 0002's plan: `Room`'s tests run against the real rules modules, and the gateway's tests against the real `Room`. The web app is wide, because its tests run through `babel-jest` and each screen has its own spec file.

Every task reads [CODING_STANDARDS.md](../../CODING_STANDARDS.md), [GLOSSARY.md](../../GLOSSARY.md), the spec and [ADR 0012](../adr/0012-room-owns-the-starting-song.md). Web tasks also read [DESIGN.md](../../DESIGN.md). Tests follow the `tdd` skill: behaviour tests, real collaborators.

## Core contract

The core has two parts:

- **Contract files.** Frozen once the core is done. No task edits them.
- **Shims.** The smallest edits that make every project type-check on the new contract, plus the shape-only updates to the specs. Each shimmed file belongs to the task named in brackets, which rewrites it.

### Contract files

- `libs/contracts/src/game.ts` and `libs/contracts/src/game.spec.ts`: the spec's _Shared types_, implemented and tested:
  - `HigherOrLowerSettings` without `startingYear`. `DEFAULT_GAME_SETTINGS` is `{ mode: 'higher-or-lower', targetScore: 10 }`; `DEFAULT_SETTINGS_BY_MODE` follows it.
  - `GAME_SETTINGS_LIMITS` holds `targetScore` only.
  - `MINIMUM_PLAYLIST_TRACKS = 2`, with a doc comment: the **Starting song** and one song to play.
  - `isValidGameSettings(value: unknown): value is GameSettings`, without `now`. A `startingYear` is an extra field, allowed and ignored. Higher or Lower and Timeline both need only a valid `targetScore`.
  - `pickGameSettings` returns `{ mode, targetScore }` for both modes.
  - `RoomState.startingSong: RevealedTrack`, documented as the next game's **Starting song** in the lobby, and the current or last game's while a game runs and on the game-over screen.
  - `TimelineState` is `{ mode: 'timeline'; row: RevealedTrack[] }`. `HigherOrLowerState.comparisonYear` is documented as `startingSong.releaseYear` in the lobby and on the first turn.
  - The spec's `isValidGameSettings` criterion is tested here: `{ mode: 'higher-or-lower', targetScore: 10 }` with no, 1800 or 2000 as `startingYear` is valid, `pickGameSettings` drops the `startingYear`, and target scores 0 and 51 are not.
- `libs/contracts/src/events.ts`: the `host:create` comment says it acks `PLAYLIST_TOO_SHORT` when the playlist has fewer than `MINIMUM_PLAYLIST_TRACKS` songs, whatever the mode. The `host:settings` comment keeps its error order and says no mode needs more songs than that today.
- `apps/server/src/game/game-mode.ts`:

  ```ts
  /** The songs a game starts from. Room draws them; the rules module builds on them. */
  export interface GameStart {
      /** Face up, drawn from the playlist. Never played as a turn. */
      readonly startingSong: RevealedTrack;
      /** The playlist without the Starting song, taken out by position, so a duplicate of it is still played. */
      readonly deck: readonly RevealedTrack[];
  }

  export interface GameMode {
      readonly mode: GameModeId;
      /** Prepares the lobby state from the Starting song. Throws GameError('PLAYLIST_TOO_SHORT') when the mode needs more songs than `deck` holds. */
      lobby(start: GameStart): void;
      /** Starts a game from the Starting song: returns the songs of `deck` to play, in order. Throws like `lobby`. */
      begin(start: GameStart, shuffle: Shuffle): RevealedTrack[];
      judge(playerId: string, guess: Guess, track: RevealedTrack): TurnResult;   // unchanged
      toState(): GameState;                                                       // unchanged
  }
  ```

  `Shuffle` keeps its signature (`<T>(items: T[]) => T[]`). `begin` passes it a copy of `deck`.
- `apps/server/src/game/testing.ts`: adds `startOf(playlist: Playlist, index = 0): GameStart`, which takes `tracks[index]` out by position, for the rules module specs.
- `apps/web/src/modes/types.ts`: `GameModeEntry` without `turnCount` and `lobbyTrack`. The `lobbyLine` example reads _Higher or Lower · First to 10 points_; `LobbyView` is documented as anything a mode shows under the shared **Starting song** card. `SettingsField` stays as it is, with a neutral example.
- `apps/web/src/modes/higher-or-lower/entry.ts`: `fields` empty, `minimumTracks: 2`, `lobbyLine` without _starts at_. Final.
- `apps/web/src/modes/timeline/entry.ts`: `LobbyView: null`. Final.
- `apps/web/src/modes/timeline/TimelineLobby.tsx`, `TimelineLobby.spec.tsx` and the `.lobby` rule in `timeline.module.css`: deleted, since the shared card replaces them.
- `apps/web/test/room-state.ts`: `roomStateFixture` has `startingSong: revealedTrack(2000, 'Starting song')`, `settings` `{ mode: 'higher-or-lower', targetScore: 10 }` and `game.comparisonYear` 2000. `timelineGame(years)` returns `{ mode: 'timeline', row }`; a Timeline fixture sets `startingSong: game.row[0]` itself.
- `apps/web/src/player/Controller.spec.tsx` and `apps/web/src/player/PlayerPage.spec.tsx`: settings without `startingYear`, and the lobby line expectations as the spec words them (_Higher or Lower · First to 7 points_, _First to 1 point_). This covers the phone half of the spec's settings-form criterion.
- Interfaces frozen in task-owned files (the shim puts them in place):
  - `remembered-settings.ts` [W4]: `readRememberedSettings(): GameSettings | null`, `rememberedSettingsFor(mode: GameModeId): GameSettings | null`, `rememberSettings(settings: GameSettings): void`. The `now` parameters go.
  - `GameSettingsForm` [W3] props: unchanged.

### Shims

- **Server.** `modes/higher-or-lower.ts` [S1], `modes/timeline.ts` [S2] and `room.ts` [S3] get the smallest edits that type-check against the new `GameMode`; what cannot work yet throws `Error('not implemented')`. `game.gateway.ts` [S4] calls `isValidGameSettings(value)`. The server specs [owners below] get shape-only edits so they type-check: no `startingYear` in settings, no `startingSong` in `TimelineState`. Server tests are **expected to fail** after the core; S1 to S4 bring them back.
- **Web.** `use-host-playback.ts` [W1] plays `state.startingSong.uri` in the lobby. `HostStage.tsx` [W2] shows _M_ as `trackCount − 1`. `GameSettingsForm.tsx` [W3] calls `isValidGameSettings` without `now`. `remembered-settings.ts` [W4] drops `now`. `HomePage.tsx` [D1] drops the sentence that reads `DEFAULT_SETTINGS_BY_MODE['higher-or-lower'].startingYear`. The web specs [owners below] get shape-only edits: no `startingYear`, no `TimelineState.startingSong`, `startingSong` from the fixture.

- **Verify:** `make lint` passes. `npx nx run contracts:test` passes. `npx nx run web:test` passes except tests that assert behaviour the spec changes; list those under the checkbox with their owning task.
- [x] Done
  - Baseline before the core: `make lint` clean; contracts 52/52, web 176/176, server 201/201.
  - Expected web failures after the core (34): W1 `HostPage.spec.tsx` (10: remembered settings, the Higher or Lower fallback, the lobby pause); W2 `host-screen.spec.tsx` (6: the four settings tests that look for _Starting year_, `HostLobby views`, Higher or Lower song count); W3 `GameSettingsForm.spec.tsx` (17: the starting-year field and mode picker tests); W4 `remembered-settings.spec.ts` (1: a starting year after now).
  - Expected server failures: S1 `higher-or-lower.spec.ts`, S2 `timeline.spec.ts`, S3 `room.spec.ts` and `rooms.service.spec.ts`, S4 `game.gateway.spec.ts`.
  - `make lint` has 6 `no-unused-vars` warnings on the throwing shims in S1 and S2.

## Tasks

### S1. Higher or Lower rules

- **Needs:** core
- **Owns:** `apps/server/src/game/modes/higher-or-lower.ts`, `apps/server/src/game/modes/higher-or-lower.spec.ts`
- **Brief:** `HigherOrLowerMode` keeps its `HigherOrLowerSettings` constructor (for `createGameMode`), but no setting decides the **Comparison year** any more. `lobby(start)` and `begin(start, shuffle)` set it to `start.startingSong.releaseYear`; `begin` returns `shuffle([...start.deck])`. `toState()` throws before `lobby` or `begin`, as Timeline's does. `lobby` never throws: the 2-song minimum is `Room`'s. `judge` is unchanged. Test through `GameMode` with `startOf`: the spec's _1990 Starting song, after on 1995 is correct, then 1995_ case; that the deck never holds the **Starting song**; that a second `begin` resets the year to the new start's.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game/modes/higher-or-lower.spec.ts`
- [x] Done

### S2. Timeline rules

- **Needs:** core
- **Owns:** `apps/server/src/game/modes/timeline.ts`, `apps/server/src/game/modes/timeline.spec.ts`
- **Brief:** `TimelineMode` no longer draws anything. `lobby(start)` sets the **Row** to `[start.startingSong]`. `begin(start, shuffle)` does the same and returns `shuffle([...start.deck])`. Its own `MINIMUM_TRACKS` check goes: `deck` is never empty, because `Room` checks the minimum. `toState()` returns `{ mode, row }` as copies, and throws before `lobby` or `begin`. `judge` is unchanged. Move the tests to `startOf`; drop the ones about drawing, keeping the duplicate-song case at `Room` level (S3), and keep every placement test.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game/modes/timeline.spec.ts`
- [x] Done

### S3. Room owns the Starting song

- **Needs:** S1, S2
- **Owns:** `apps/server/src/game/room.ts`, `apps/server/src/game/room.spec.ts`, `apps/server/src/rooms/rooms.service.ts`, `apps/server/src/rooms/rooms.service.spec.ts`
- **Brief:** Per ADR 0012. `Room` holds `#start: GameStart`.
  - **Drawing:** `#draw(): GameStart` takes the position `this.shuffle(indices)[0]` of the playlist, so tests fix it with the shuffle they pass, and builds `deck` without that position.
  - **Constructor:** throws `GameError('PLAYLIST_TOO_SHORT', 'This playlist needs at least 2 songs. Pick another one.')` below `MINIMUM_PLAYLIST_TRACKS`, before anything else. Then draws, builds the module with `createGameMode` and calls `lobby(#start)`.
  - **`changeSettings`:** in the lobby, a change of rules (today: a change of mode) builds a new module and calls `lobby(#start)` with the **same** start; a `PLAYLIST_TOO_SHORT` from it changes nothing. On the game-over screen it only checks the new module with `lobby(#start)`, and `startingSong` and `game` stay the last game's.
  - **`start()`:** `begin(#start, shuffle)` on the lobby's module.
  - **`restart()`:** checks `NO_PLAYERS` first, then draws a new start, builds a new module and begins it; `#start` changes only once that succeeded.
  - **`toState()`:** `startingSong` is copied field by field from `#start.startingSong` (it is face up, so its `releaseYear` is included).
  - `RoomsService.createRoom` keeps `new Room` before registering, so a too-short playlist registers nothing; update its comment.
  - Cover every _Starting song_ criterion of the spec at this level, except the `host:create` ack: the default room's state; a Timeline room's `row`; target-only change, switch to Timeline and back keep the song and give `comparisonYear` back; 4 songs give 3 turns without the **Starting song** or a repeat, in both modes; a duplicate of the **Starting song** is played; restart draws again (a shuffle that answers differently on its second call) and the new game builds on it; a settings change on the game-over screen keeps the song; 1 song throws and 2 songs give 1 turn, in both modes.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game apps/server/src/rooms`
- [x] Done

### S4. Gateway

- **Needs:** S3
- **Owns:** `apps/server/src/gateway/game.gateway.ts`, `apps/server/src/gateway/game.gateway.spec.ts`
- **Brief:** `settingsOf` uses `isValidGameSettings(value)`. No other behaviour changes, so the work is the spec file: through real sockets, `host:create` with a 1-song playlist acks `PLAYLIST_TOO_SHORT` for Higher or Lower, for Timeline and without `settings`, and creates no room; a 2-song playlist plays 1 turn in both modes; `host:settings` and `host:create` with a `startingYear` (1800 or 2000) are accepted and `room:state` shows the settings without it; the demo room's `startingSong` is one of `DEMO_PLAYLIST.tracks`; `host:restart` sends a `startingSong` in `room:state`.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/gateway`
- [x] Done

### W1. Host page: setup and music

- **Needs:** core
- **Owns:** `apps/web/src/host/HostSetup.tsx`, `apps/web/src/host/use-host-playback.ts`, `apps/web/src/host/HostPage.spec.tsx`
- **Brief:**
  - `HostSetup`: `createRoom` sends `host:create` once with the remembered settings and remembers them on success; the fallback to Higher or Lower goes. A `PLAYLIST_TOO_SHORT` shows _This playlist needs at least 2 songs. Pick another one._ (worded here, not taken from the server), and the picker is enabled again. Other errors show as today.
  - `useHostPlayback`: the lobby plays `state.startingSong` in every mode. Remove the effect that pauses when a lobby loses its song: every lobby has one now. A mode switch keeps the URI, so `play` is not called again.
  - Tests in `HostPage.spec.tsx`: replace the fallback tests with the 1-song case (message shown, one `host:create` sent, a second pick works); the remembered settings criterion, both stored shapes with a `startingYear` 1995 → `host:create` sends `{ mode: 'higher-or-lower', targetScore: 8 }`; music in a Higher or Lower lobby and a Timeline lobby, with the _start playback_ prompt before a click; switching mode in the lobby leaves `mockPlayed` at one song.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/HostPage.spec.tsx`
- [x] Done

### W2. Host screens

- **Needs:** core
- **Owns:** `apps/web/src/host/HostLobby.tsx`, `apps/web/src/host/HostStage.tsx`, `apps/web/src/host/host.module.css`, `apps/web/src/host/host-screen.spec.tsx`
- **Brief:** `HostLobby` shows a shared card in the aside, under the join panel where Timeline's card was: label _Starting song_ and a `SongCard` with `state.startingSong` and its `releaseYear`, the same markup `TimelineLobby` had. A mode's `LobbyView`, when it has one, goes below it. `HostStage` shows "Song N of M" with _M_ = `trackCount − 1` (the core shim already does; keep it and test it). Tests: the card in a Higher or Lower and a Timeline lobby (cover, title, artist, year); "Song 3 of 9" for a 10-song playlist in both modes; the `HostLobby views` tests move to a registry entry with a `LobbyView` shown under the card.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/host-screen.spec.tsx`
- [x] Done

### W3. Settings form

- **Needs:** core
- **Owns:** `apps/web/src/host/GameSettingsForm.tsx`, `apps/web/src/host/GameSettingsForm.spec.tsx`
- **Brief:** The form keeps building a mode's own fields from the registry, though no mode has any today. Drop the `now` it no longer needs for validation (`SettingsField.max(now)` still takes one). Tests: Higher or Lower shows the mode picker and _Target score_ only, no _Starting year_; changing the target reports `{ mode: 'higher-or-lower', targetScore }`; switching modes keeps the typed target score; settings arriving with a `startingYear` are reported without it. Move the starting-year tests to target-score ones, and keep the echo tests.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/GameSettingsForm.spec.tsx`
- [x] Done

### W4. Remembered settings

- **Needs:** core
- **Owns:** `apps/web/src/host/remembered-settings.ts`, `apps/web/src/host/remembered-settings.spec.ts`
- **Brief:** The frozen signatures without `now`. A stored `startingYear`, in either shape, is dropped; the old shape `{ targetScore, startingYear }` reads as Higher or Lower with that target. A starting year that used to be invalid (2027, 1899) no longer makes the stored settings invalid; an invalid target score still does. Update the comments.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/remembered-settings.spec.ts`
- [x] Done

### D1. Player-facing docs

- **Needs:** core
- **Owns:** `apps/web/src/home/HomePage.tsx`, `docs/guides/how-to-play.md`, `ROADMAP.md`
- **Brief:** No mention of a starting year the host chooses. The home page and the guide say the first year to beat is the year of the **Starting song**, the song that plays face up in the lobby, and that the lobby plays it in every mode. The guide's settings step lists the target score only. `ROADMAP.md`: the v1 line about 2000 says it now comes from the **Starting song**, and the settings item no longer names the starting year. Use the glossary's terms.
- **Verify:** `grep -rni "starting year\|startingYear" apps/web/src docs/guides ROADMAP.md` prints nothing; `npx nx run web:typecheck`
- [x] Done

## Integration

- **Wires:** nothing new to register: `Room` is the only entry point, and the web registry already serves both entries. Update `ARCHITECTURE.md` (the `GameMode` interface with `GameStart`, `Room` drawing the **Starting song**, the registry without `lobbyTrack` and `turnCount`, the creation flow without the fallback, the Timeline hazard about `startingSong`), and mark spec 0003 `Implemented` in its header and in `docs/specs/README.md`.
- **Verify:**
  - Server and contracts criteria: `make test`.
  - Lint, types and format: `make lint`.
  - Demo criterion, by hand: `make dev` with `DEMO_MODE=true`, then on http://127.0.0.1:3000/host play a Higher or Lower game and a Timeline game from the lobby to the game-over screen, with one phone tab. Check the _Starting song_ card in both lobbies, a mode switch that keeps the music playing, a first **Comparison year** equal to the card's year, "Song N of 19", and _Play again_ starting from a new **Starting song** (a new first year, or a new first song in the **Row**).
  - Docs criterion: the `grep` from D1 prints nothing.
- [x] Done

## Deviations

- **Core:** the `PLAYLIST_TOO_SHORT` comment in `ErrorCode` also changed: it said Timeline needs 2 songs, and now applies to every mode.
- **S1, S2:** `judge`, like `toState`, throws a plain `Error` before `lobby` or `begin`.
- **S3:** the "a `PLAYLIST_TOO_SHORT` from `changeSettings` changes nothing" path has no test, because no mode needs more than `MINIMUM_PLAYLIST_TRACKS` today and the constructor refuses shorter playlists. The code assigns only after `lobby` succeeds.
- **S4:** `game.gateway.ts` needed no change beyond the core shim. Three tests built on a 1-song room were removed; the 1- and 2-song cases replace them. Tests that need a correct guess now pick the scoring side from `DEMO_PLAYLIST`, since the Starting song is drawn at random.
- **W3, W4:** the behaviour was already in place after the core shims, so these tasks were tests and comments only.
- **D1:** the docs `grep` in Integration also matches the web specs and a `remembered-settings.ts` comment that cover a stored `startingYear` on purpose; the criterion is about player-facing text.
