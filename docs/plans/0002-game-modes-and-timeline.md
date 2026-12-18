# Plan: Game modes and Timeline

- **Spec:** [0002](../specs/0002-game-modes-and-timeline.md)
- **Branch:** `feat/game-modes`
- **Status:** In progress

## Tree

```
core ─┬─► S1 Higher or Lower rules ─┐
      ├─► S2 Timeline rules ────────┴─► S3 Room ─► S4 Gateway ─┐
      ├─► W1 Higher or Lower views ────────────────────────────┤
      ├─► W2 Timeline views ───────────────────────────────────┤
      ├─► W3 Settings form and mode picker ────────────────────┤
      ├─► W4 Remembered settings ──────────────────────────────┼─► integration
      ├─► W5 Host screens ─────────────────────────────────────┤
      └─► W6 Phone controller ─────────────────────────────────┘
```

The server is a short chain because `Room`'s tests run against the real rules modules, and the gateway's tests run against the real `Room`. The web app is wide: the web tests run through `babel-jest`, which does not type-check, so every web task can be tested on its own while its neighbours are stubs.

Every task reads [CODING_STANDARDS.md](../../CODING_STANDARDS.md), [GLOSSARY.md](../../GLOSSARY.md), the spec and [ADR 0011](../adr/0011-game-modes-as-rules-modules-behind-tagged-unions.md). Web tasks also read [DESIGN.md](../../DESIGN.md). Tests follow the `tdd` skill: behaviour tests, real collaborators.

## Core contract

The core has two parts:

- **Contract files.** Frozen once the core is done. No task edits them.
- **Shims.** The smallest edits that keep the existing code compiling and **Higher or Lower** playing exactly as today on top of the new contract, plus stubs for files a task will fill. Each shimmed file belongs to the task named in brackets, which rewrites it.

### Contract files

- `libs/contracts/src/game.ts` and `libs/contracts/src/game.spec.ts`: everything in the spec's _Shared types_, implemented and tested:
  - `GameModeId`, `GAME_MODES`, `BaseGameSettings`, `HigherOrLowerSettings`, `TimelineSettings`, `GameSettings`.
  - `SettingsOf<M extends GameModeId> = Extract<GameSettings, { mode: M }>`.
  - `DEFAULT_GAME_SETTINGS: Readonly<HigherOrLowerSettings>` (assignable to `GameSettings`), and `DEFAULT_SETTINGS_BY_MODE: { readonly [M in GameModeId]: Readonly<SettingsOf<M>> }`. Both frozen.
  - `GAME_SETTINGS_LIMITS` unchanged.
  - `isValidGameSettings(value, now)` per the spec.
  - `pickGameSettings(settings: GameSettings): GameSettings`: a copy with only the base fields and the fields of `settings.mode`, so an extra field never reaches `room:state` or storage.
  - `Side`, `HigherOrLowerGuess`, `TimelineGuess`, `Guess`; `isGuessCorrect(side: Side, …)` as today; `isTimelinePlacementCorrect(row, gap, releaseYear)`.
  - `BaseTurnResult`, `HigherOrLowerResult`, `TimelineResult`, `TurnResult`.
  - `HigherOrLowerState`, `TimelineState`, `GameState`, and `RoomState` with `game` and without `comparisonYear`.
- `libs/contracts/src/events.ts`: `PLAYLIST_TOO_SHORT` in `ErrorCode`; the event map takes the new unions; doc comments updated.
- `apps/server/src/game/game-mode.ts`: moved here from `room.ts` so the rules modules do not import `Room`: `GameError`, `Playlist`, `Shuffle`. New:

  ```ts
  /** The rules of one game mode, holding the state of one game. Room owns players, turns, phases and scoring to the target. */
  export interface GameMode {
      readonly mode: GameModeId;
      /** Prepares the state shown in the lobby. Throws GameError('PLAYLIST_TOO_SHORT') when the playlist is too short for the mode. */
      lobby(playlist: Playlist, shuffle: Shuffle): void;
      /** Starts a game: returns the songs to play, in order. Throws like `lobby`. */
      begin(playlist: Playlist, shuffle: Shuffle): RevealedTrack[];
      /** Judges a guess on the current song and updates the state. Throws GameError('INVALID_INPUT') before changing anything when the guess is for another mode or out of range. */
      judge(playerId: string, guess: Guess, track: RevealedTrack): TurnResult;
      /** The mode's part of room:state. Never contains the current song's year before judge. */
      toState(): GameState;
  }
  ```

  The modules hold only their own settings. `targetScore` belongs to `Room`.
- `apps/server/src/game/modes/index.ts`: `createGameMode(settings: GameSettings): GameMode`, a `switch` on `settings.mode` that returns `new HigherOrLowerMode(settings)` or `new TimelineMode()`.
- `apps/server/src/game/testing.ts`: test helpers shared by S1 to S4: `trackOf(year, name?)`, `playlistOf(years: number[])` and `inOrder: Shuffle` (returns a copy in the same order), so tests can predict the **Starting song** and the deck.
- `apps/web/src/modes/types.ts`: the registry entry:

  ```ts
  export interface SettingsField {
      readonly key: string;            // a numeric field of the mode's settings, e.g. 'startingYear'
      readonly label: string;          // 'Starting year'
      readonly min: number;
      max(now: Date): number;
  }
  export interface LobbyViewProps { state: RoomState }
  export interface StageViewProps { state: RoomState; nameOf: (id: string | null) => string }
  export interface PhoneViewProps {
      state: RoomState;
      playerId: string;
      nameOf: (id: string | null) => string;
      /** True while a guess is on its way; the controls are disabled. */
      busy: boolean;
      /** Sends the guess. The controller shows errors and clears `busy`. */
      onGuess: (guess: Guess) => void;
  }
  export interface GameModeEntry {
      readonly id: GameModeId;
      readonly name: string;
      readonly description: string;
      /** The mode's own settings fields; the form adds the target score. */
      readonly fields: readonly SettingsField[];
      /** The fewest songs a playlist needs for this mode. */
      readonly minimumTracks: number;
      /** 'Higher or Lower · First to 10 points · starts at 2000'. */
      lobbyLine(settings: GameSettings): string;
      /** M in "Song N of M". */
      turnCount(playlist: PlaylistInfo): number;
      /** The song to play on the big screen in the lobby, or null. */
      lobbyTrack(game: GameState): PublicTrack | null;
      /** Big screen, lobby: shown beside the join panel. Null for none. */
      LobbyView: ComponentType<LobbyViewProps> | null;
      /** Big screen, guessing and reveal: everything between "Song N of M" and the result banner. */
      StageView: ComponentType<StageViewProps>;
      /** Phone, guessing and reveal: the whole body, including the active player's controls. */
      PhoneView: ComponentType<PhoneViewProps>;
  }
  ```
- `apps/web/src/modes/registry.ts`: `GAME_MODE_ENTRIES: { readonly [M in GameModeId]: GameModeEntry }` and `modeEntry(id: GameModeId): GameModeEntry`.
- `apps/web/src/modes/higher-or-lower/entry.ts` and `apps/web/src/modes/timeline/entry.ts`: the entries, complete except for the components they import from the mode's folder. Names and descriptions: _Higher or Lower_, "Guess whether each song came out before or after the year on screen."; _Timeline_, "Take turns placing each song in a shared row, in release order." `minimumTracks` 1 and 2. `turnCount`: `trackCount` and `trackCount − 1`. `lobbyTrack`: `null`, and Timeline's `startingSong`. `lobbyLine` as the spec words it, with _1 point_ in the singular.
- `apps/web/test/room-state.ts`: `roomStateFixture(overrides?: Partial<RoomState>): RoomState` (a Higher or Lower lobby with no players), `timelineGame(years: number[]): TimelineState` and `revealedTrack(year, name?)`, shared by the web specs.
- Interfaces frozen in task-owned files (the shim puts them in place):
  - `GameSettingsForm` props: `{ settings: GameSettings; trackCount: number; disabled?: boolean; onChange(settings: GameSettings): void }`.
  - `remembered-settings.ts`: `readRememberedSettings(now?): GameSettings | null`, `rememberedSettingsFor(mode: GameModeId, now?): GameSettings | null`, `rememberSettings(settings: GameSettings): void`.

### Shims

- **Server.** `room.ts` [S3] keeps its Higher or Lower logic but speaks the new contract: `settings` through `pickGameSettings`, `toState()` emits `game: { mode: 'higher-or-lower', comparisonYear }`, results carry `mode`, `guess()` takes a `Guess` and throws `INVALID_INPUT` for any other mode. `rooms.service.ts` [S3] and `demo-playlist.ts` [—] import from `game-mode.ts`. `game.gateway.ts` [S4] reads `{ guess: { mode, side } }`. `modes/higher-or-lower.ts` [S1] and `modes/timeline.ts` [S2] are classes whose methods throw `Error('not implemented')`. The specs [S3, S4] are updated to the new shapes only.
- **Web.** `HostStage.tsx` [W5] and `Controller.tsx` [W6] narrow `state.game` to read `comparisonYear` and send `{ mode: 'higher-or-lower', side }`. `GameSettingsForm.tsx` [W3] reports Higher or Lower settings and takes `trackCount`. `HostLobby.tsx` and `HostGameOver.tsx` [W5] pass `trackCount`. `remembered-settings.ts` [W4] gets the frozen signatures, Higher or Lower only. `HomePage.tsx` [—] reads `DEFAULT_SETTINGS_BY_MODE['higher-or-lower'].startingYear`. Stub components `HigherOrLowerStage.tsx`, `HigherOrLowerPhone.tsx` [W1] and `TimelineLobby.tsx`, `TimelineStage.tsx`, `TimelinePhone.tsx` [W2] render `null`. The specs [owners below] are moved to the fixture and the new shapes only.

- **Verify:** `make lint` and `make test` pass. `nx run contracts:test` covers every new contract function, including the spec's `isValidGameSettings` criterion and the placement cases of the Timeline criteria.
- [x] Done

## Tasks

### S1. Higher or Lower rules module

- **Needs:** core
- **Owns:** `apps/server/src/game/modes/higher-or-lower.ts`, `apps/server/src/game/modes/higher-or-lower.spec.ts`
- **Brief:** `class HigherOrLowerMode implements GameMode`, built from `HigherOrLowerSettings`, holding the **Comparison year**. `lobby()` and `begin()` set it to `startingYear`; `begin()` returns `shuffle(playlist.tracks)`. `judge()` throws `GameError('INVALID_INPUT')` for a guess whose `mode` is not `'higher-or-lower'` or whose `side` is not `'before'`/`'after'` (the gateway no longer checks the side), scores with `isGuessCorrect`, returns a `HigherOrLowerResult` with `previousYear`, then moves the **Comparison year** to the song's year. `toState()` returns `{ mode, comparisonYear }`. The behaviour must match today's `Room` exactly. Test through the `GameMode` interface with `testing.ts`.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game/modes/higher-or-lower.spec.ts`
- [x] Done

### S2. Timeline rules module

- **Needs:** core
- **Owns:** `apps/server/src/game/modes/timeline.ts`, `apps/server/src/game/modes/timeline.spec.ts`
- **Brief:** `class TimelineMode implements GameMode`, holding the **Starting song** and the **Row**.
  - `lobby()`: throws `PLAYLIST_TOO_SHORT` below 2 songs; otherwise, if no **Starting song** is drawn yet, draws one with `shuffle(playlist.tracks)[0]`. The **Row** is `[startingSong]`. Calling it again keeps the song.
  - `begin()`: the same length check; draws a **Starting song** if `lobby()` never ran; resets the **Row** to `[startingSong]`; returns `shuffle` of the playlist without that song (remove it by index, not by equal fields, so duplicate songs still count).
  - `judge()`: `INVALID_INPUT` (before any change) unless `guess.mode === 'timeline'` and `gap` is an integer in `0..row.length`. Correct per `isTimelinePlacementCorrect`. The final index is the chosen gap clamped into the valid range `[count of row years < year, count of row years <= year]`, which is the nearest valid **Gap**. Inserts the song there, and returns a `TimelineResult` with that `index`.
  - `toState()`: `{ mode, startingSong, row }` as copies (every song in them is face up).
  - Cover every _Timeline_ criterion about placement and the **Row** from the spec at this level: `[1985]` + 1991 gaps 0 and 1; `[1979, 1985, 1991]` + 1985 gaps 0 to 3; `[1985]` + 1985; the invalid gaps; the deck never containing the **Starting song**.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game/modes/timeline.spec.ts`
- [x] Done

### S3. Room on rules modules

- **Needs:** S1, S2
- **Owns:** `apps/server/src/game/room.ts`, `apps/server/src/game/room.spec.ts`, `apps/server/src/rooms/rooms.service.ts`, `apps/server/src/rooms/rooms.service.spec.ts`
- **Brief:** `Room` holds `#settings` (through `pickGameSettings`) and `#game: GameMode`, and keeps players, turn order, phases, removal, scoring to `targetScore` and the end of the playlist. No mode-specific code is left in it.
  - Constructor: `createGameMode(settings)`, then `lobby()`. A `PLAYLIST_TOO_SHORT` throws out of the constructor, so `RoomsService.createRoom` registers nothing (keep `new Room` before `rooms.set`, and test it).
  - `changeSettings()`: `WRONG_PHASE` outside `lobby` and `ended`, as today. In the lobby, when the new settings differ from the old only in `targetScore`, keep the current module (Timeline keeps its **Starting song**); otherwise build a new one and call `lobby()`, which may throw `PLAYLIST_TOO_SHORT` before anything changes. On `ended`, build the next game's module and call `lobby()` only to check it, and keep showing the last game's `game` until the restart.
  - `start()`: `this.#game.begin()`. `restart()`: a fresh `createGameMode(this.#settings)`, then `begin()`, so Timeline draws a new **Starting song**.
  - `guess()`: phase, then turn, then `this.#game.judge()`; add the point when `correct`.
  - `toState()`: `game: this.#game.toState()`; `currentTrack` still copied field by field.
  - Tests: the spec's _Choosing a game mode_ criteria about room state, and the _Timeline_ criteria about turns: 4 songs give 3 turns, target 2, removing the active player, restart, no song twice, `currentTrack` never the **Starting song**. Every existing Higher or Lower test keeps passing.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/game apps/server/src/rooms`
- [x] Done

### S4. Gateway

- **Needs:** S3
- **Owns:** `apps/server/src/gateway/game.gateway.ts`, `apps/server/src/gateway/game.gateway.spec.ts`
- **Brief:** `player:guess` checks that the body has a `guess` object whose `mode` is in `GAME_MODES` (`INVALID_INPUT`), then hands it to `Room.guess()`, which checks seat, phase, turn and then the guess itself, in the spec's order. `host:settings` and `host:create` pass `PLAYLIST_TOO_SHORT` through. Update the `INVALID_SETTINGS` message so it does not name only the starting year. Socket-level tests for every criterion that names an event or an ack: settings changes and their broadcasts, `WRONG_PHASE` mid-game, the game-over mode change and restart, `PLAYLIST_TOO_SHORT` on create and settings with a 1-song playlist (and Higher or Lower still working with it), every malformed guess, `NOT_YOUR_TURN`, and `room:state` never carrying the current song's year while guessing.
- **Verify:** `npx jest -c apps/server/jest.config.cts apps/server/src/gateway`
- [x] Done

### W1. Higher or Lower views

- **Needs:** core
- **Owns:** `apps/web/src/modes/higher-or-lower/HigherOrLowerStage.tsx`, `HigherOrLowerPhone.tsx`, their `*.spec.tsx`, and `higher-or-lower.module.css` if needed
- **Brief:** Move today's Higher or Lower look into the entry's components, unchanged for the user. `HigherOrLowerStage` is what `HostStage` shows between the song counter and the result banner: the turn title (_Sam, your turn_ / _Sam guessed before_), the comparison block with `previousYear` at the reveal and `game.comparisonYear` otherwise, and the `SongCard` (import `host/SongCard.tsx` as is). `HigherOrLowerPhone` is the phone body while guessing and at the reveal: _Sam is guessing_ with _Before or after 2000?_, _Your turn!_ with the year and the _Before_/_After_ buttons (calling `onGuess({ mode: 'higher-or-lower', side })`, disabled while `busy`, the pressed one marked), and the reveal text. Take the markup from `HostStage.tsx` and `Controller.tsx` as they are at the core commit. You may import classes from `host/host.module.css` and `player/player.module.css` but must not edit those files; W5 and W6 keep those classes. Move the matching assertions from `host-screen.spec.tsx` and `Controller.spec.tsx` into your specs.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/modes/higher-or-lower`
- [x] Done

### W2. Timeline views

- **Needs:** core
- **Owns:** `apps/web/src/modes/timeline/TimelineLobby.tsx`, `TimelineStage.tsx`, `TimelinePhone.tsx`, any helper files and hooks in `apps/web/src/modes/timeline/` other than `entry.ts`, their specs, and `timeline.module.css`
- **Brief:**
  - `TimelineLobby`: the **Starting song** face up: cover, title, artist and year (a `SongCard` with `revealedYear` works).
  - `TimelineStage`: the turn title (_Sam, your turn_ while guessing; _Sam placed the song_ at the reveal), the **Row** and the song being played with its year hidden. At the reveal, the song is shown half inserted at the chosen **Gap** (`guess.gap` counts in the **Row** without the song: `row` minus `lastResult.index`) with its year visible, then slides to its final place `lastResult.index`. With `prefers-reduced-motion: reduce` (read with `matchMedia`, so tests can stub it), it shows the final **Row** at once with the chosen **Gap** marked. The **Row** can grow to dozens of songs: show it as compact tiles (year prominent, title and artist small) that wrap onto lines, and keep the new song in view.
  - `TimelinePhone`: for the active player, the **Row** as a vertical list (`year · title · artist` per line) with a **Gap** before, between and after the songs; tapping one selects it, and _Place_ stays disabled until a **Gap** is selected and while `busy`, then calls `onGuess({ mode: 'timeline', gap })`. Each **Gap** is a button with an accessible name such as _Place before 1985_ / _Place after 1991_ / _Place between 1985 and 1991_. Clear the selection on a new turn. For the others: _Sam is placing the song_. At the reveal: _Correct_ or _Wrong_ with the song's title and year.
  - Tests: the spec's phone and reveal criteria for Timeline, with `roomStateFixture` and `timelineGame`.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/modes/timeline`
- [x] Done

### W3. Settings form and mode picker

- **Needs:** core
- **Owns:** `apps/web/src/host/GameSettingsForm.tsx`, `GameSettingsForm.module.css`, `GameSettingsForm.spec.tsx`
- **Brief:** Add a mode picker above the fields: one radio option per `GAME_MODES` entry with its `name` and `description` from the registry. A mode whose `minimumTracks` exceeds `trackCount` is disabled, with the hint _Needs at least 2 songs_. Under it, _Target score_, then the chosen mode's `fields`, generated from `SettingsField`. Switching mode builds the new settings from `rememberedSettingsFor(mode) ?? DEFAULT_SETTINGS_BY_MODE[mode]`, with the `targetScore` currently typed carried over, and reports them at once when they are valid. Keep today's draft-and-echo behaviour, comparing whole settings with `mode`. The form still sends no requests and writes no storage.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/GameSettingsForm`
- [x] Done

### W4. Remembered settings

- **Needs:** core
- **Owns:** `apps/web/src/host/remembered-settings.ts`, `apps/web/src/host/remembered-settings.spec.ts`
- **Brief:** Store `localStorage['track-arcade:settings']` as `{ mode, byMode }`. `rememberSettings(s)` sets `mode` and `byMode[s.mode] = pickGameSettings(s)`, keeping the other modes. `rememberedSettingsFor(mode)` returns `byMode[mode]` when it passes `isValidGameSettings` and its `mode` matches, otherwise null. `readRememberedSettings()` returns `rememberedSettingsFor(stored.mode)`. A stored value in the old shape `{ targetScore, startingYear }` reads as `{ mode: 'higher-or-lower', … }` and is valid when that is. Never throws. Cover the two storage criteria of the spec.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/remembered-settings`
- [x] Done

### W5. Host screens

- **Needs:** core
- **Owns:** `apps/web/src/host/HostPage.tsx`, `HostPage.spec.tsx`, `HostSetup.tsx`, `HostLobby.tsx`, `HostStage.tsx`, `HostGameOver.tsx`, `host-screen.spec.tsx`, `use-host-playback.ts`, `host.module.css`
- **Brief:** The shared screens look the mode up with `modeEntry(state.game.mode)` and hold no mode-specific markup.
  - `HostStage`: _Song N of M_ with `M = entry.turnCount(state.playlist)`, then `entry.StageView`, then the shared result banner, _Next song_ and scoreboard.
  - `HostLobby`: shows `entry.LobbyView` when it has one; passes `trackCount` to the form.
  - `use-host-playback`: in the lobby, plays `entry.lobbyTrack(state.game)` when it is a Spotify URI; once the game starts it plays `currentTrack` as today. `HostPage` shows the "Music is paused on this screen" bar in the lobby too when a lobby song needs a click.
  - `HostSetup`: create the room with `readRememberedSettings()`. If that fails with `PLAYLIST_TOO_SHORT`, create it again with `rememberedSettingsFor('higher-or-lower')` (or no settings) instead of leaving the host stuck. Remember what the room was created with, as today.
  - Keep every class in `host.module.css` that W1 imports.
  - Move the Higher-or-Lower-specific assertions out of `host-screen.spec.tsx` (W1 owns them now). Test the shell: counter, lobby view and lobby music, the paused bar in the lobby, the create fallback.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/host/HostPage apps/web/src/host/host-screen`
- [x] Done

### W6. Phone controller

- **Needs:** core
- **Owns:** `apps/web/src/player/Controller.tsx`, `Controller.spec.tsx`, `PlayerPage.tsx`, `PlayerPage.spec.tsx`, `player.module.css`
- **Brief:** In the lobby, the line is `modeEntry(state.settings.mode).lobbyLine(state.settings)`. While guessing and at the reveal, the body is `modeEntry(state.game.mode).PhoneView` with `busy` and an `onGuess` that wraps the request like today's `act()` (error shown in the dock, `busy` cleared on failure and on a new turn or phase). The header, game-over message, _Next song_, _Leave game_ and errors stay in `Controller`. `PlayerPage` sends `player:guess` with `{ guess }` as the union. Keep every class in `player.module.css` that W1 imports. Move the before/after assertions out of `Controller.spec.tsx`; test the lobby line for both modes and that it follows a settings change.
- **Verify:** `npx jest -c apps/web/jest.config.cts apps/web/src/player`
- [x] Done

## Integration

- **Wires:** nothing new: the registry, `createGameMode` and the props are wired in the core. Integration runs everything together, removes leftover classes and fixture shapes no one uses, updates [ARCHITECTURE.md](../../ARCHITECTURE.md) (rules modules, the registry, the guess flow) and ticks _Game Modes_ and _Timeline_ in [ROADMAP.md](../../ROADMAP.md).
- **Verify:**
  - `make lint` and `make test`: every criterion with a server or component test above.
  - `make dev` in demo mode, with the `run` skill: create a Timeline room, check the **Starting song** in the lobby, join two phones, play to the game-over screen, switch to Higher or Lower there and play again; check the reveal with reduced motion emulated.
  - With a Spotify login (by hand, the user): the **Starting song** plays as lobby music after the click prompt.
  - Tick each acceptance criterion in the spec.
- [ ] Done

## Deviations

- **Core:** `spotify.service.ts` also imported `GameError` and `Playlist` from `room.ts`; it now imports them from `game-mode.ts`.
- **Core:** the stub rules-module methods take no parameters (avoids unused-variable lint warnings); S1 and S2 add them back.
- **Core:** the `room.ts` shim also rejects an invalid `side` with `INVALID_INPUT`; S1 and S3 replace it.
- **Core:** `HomePage` still reads `DEFAULT_GAME_SETTINGS.targetScore` for its "10 points" text.
- **Core:** `DEFAULT_GAME_SETTINGS` is typed `Readonly<HigherOrLowerSettings>` as the plan and the spec's Decisions say, not `GameSettings` as the spec's Contract lists it.
- **S1:** `judge()` declares the narrower return type `HigherOrLowerResult`.
- **S2:** the **Starting song** is drawn by shuffling the playlist's indexes (so `begin()` removes it by index); `toState()` throws before any draw; the result's `guess` is rebuilt as `{ mode, gap }`, dropping extra fields.
- **W1, W2, W6:** the active player's controls (Before/After, Place) render inside the `PhoneView` body, not in the controller's footer dock; integration checks the layout.
- **W2:** the phone reveal also says who placed the song.
- **W5:** `HostGameOver.tsx` needed no change; `host-screen.spec.tsx` held no Higher-or-Lower stage assertions to move.
- **W5 + W4:** after merging, 4 settings tests in `HostPage.spec.tsx` failed against W4's new storage shape `{ mode, byMode }`; the spec asserted the raw storage shape; it now asserts through `rememberSettings` and `readRememberedSettings` (fixed in the spec only).
- **S3:** "only `targetScore` changed" is decided by comparing the settings after `pickGameSettings` with `targetScore` ignored; `restart()` swaps in the new module only after the `NO_PLAYERS` check and `begin()` succeed.
- **Integration:** `fisherYatesShuffle` moved from `room.ts` into `game-mode.ts`, a frozen contract file; only an export was added, `GameMode` is unchanged.
- **Integration:** two Timeline layout fixes found in the browser: the phone's Gap list lost its default list padding, and the big screen's Row got more top padding so the half-inserted song's year is not cut off.
- **Integration:** `make dev` hung (Nx built and started the esbuild watcher but never started the server); the manual run used the server command directly on port 3100.
