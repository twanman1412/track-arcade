# 0002. Game modes and Timeline

- **Status:** Implemented
- **Date:** 2026-12-18

## Problem

Track Arcade has one way to play: take turns guessing whether a song came out before or after the year on screen. Once a group has played it a few times, nothing about the game is new. The **Host** cannot offer anything else, and the code cannot either: **Higher or Lower** is built into the server's `Room`, the shared `RoomState` and settings, and both screens of the web app.

Remote mode was the next roadmap item. It moves to _Later_, because it needs Spotify Premium on every device, synced playback and HTTPS, and it gives nothing new to the groups who play in one room. This release spends its effort on variety instead: a way to choose a **Game mode**, and a second mode, **Timeline**, that shows the abstraction works.

## Behaviour

### Choosing a game mode

A **Room** plays one **Game mode** per game. There are two:

- **Higher or Lower**: the current game, unchanged. It is the default.
- **Timeline**: the **Players** take turns placing the current song in a shared **Row** of songs in release order.

The **Host** chooses the mode as part of the **Game settings**, in the lobby and on the game-over screen, the same as the settings today ([spec 0001](0001-game-settings-and-player-removal.md)). The mode cannot change while a game is running. The settings form shows the **Target score**, which every mode has, and only the fields of the chosen mode: the **Starting year** for **Higher or Lower**, and nothing extra for **Timeline**. When the host switches mode, the **Target score** carries over.

The phones show the mode in their lobby line: _Higher or Lower · First to 10 points · starts at 2000_, or _Timeline · First to 10 points_.

The host device remembers the last mode it used and the last settings of each mode, so switching to **Timeline** and back keeps the **Starting year**.

### Timeline

**In the lobby.** When **Timeline** is chosen, the server draws a **Starting song** from the playlist at random. The host screen shows it face up (cover, title, artist and year) and plays it as lobby music while players join. A change to the **Target score** keeps the song. Switching to another mode and back draws a new one.

**A turn.** The active player sees the **Row** on their phone as a vertical list, one line per song with its year, title and artist. Between the lines are **Gaps**, plus one before the first song and one after the last. The player taps a **Gap** to select it, and then confirms with _Place_. The big screen shows the **Row** and the song being played, as **Higher or Lower** does today, with its year hidden. It does not follow the player's selection.

A placement is correct when the song's year is between its two neighbours' years, inclusive, so a 1985 song may go before or after another 1985 song. A correct placement scores a point. A wrong placement scores none.

**The reveal.** The big screen shows the song half inserted into the **Row** at the **Gap** the player chose, with its year now visible. When the placement is correct, it slides fully in. When it is wrong, it moves to its correct place, the valid **Gap** nearest to the one chosen. Either way the song stays in the **Row**, so the **Row** grows every turn and the gaps get narrower. The phones show _Correct_ or _Wrong_ and the song's year. With reduced motion, the song appears in its final place at once, and the chosen **Gap** is marked.

**The end.** Like **Higher or Lower**: the first player to reach the **Target score** wins. When the playlist runs out, the highest score wins. The **Starting song** is not played as a turn, so a playlist of _n_ songs gives _n − 1_ turns. _Play again_ draws a new **Starting song** and starts with a **Row** of just that song.

> Ana opens the host screen with an 80s and 90s playlist and picks **Timeline**. "Take On Me (1985)" appears face up and starts playing while Sam and Lea join. Ana starts the game. Sam hears a song and sees one line on his phone: _1985 · Take On Me · a-ha_. He taps the gap after it and presses _Place_. The big screen shows the song half in after 1985, flips its year to 1991, and slides it in: correct, +1. Lea's song is from 1979. She places it between 1985 and 1991, so on the big screen it slides out of that gap and moves to the front of the **Row**: wrong, no point. The **Row** now reads 1979, 1985, 1991.

## Out of scope

- A **Row** per player. One shared **Row** for now; personal rows can be a later feature.
- The big screen following the active player's selection live.
- Guessing all at once under a timer. Play stays turn-based.
- Other game modes: guessing the song from a clip or from hints. Each gets its own spec.
- A **Starting song** or lobby music in **Higher or Lower**. The term is chosen so that a later spec can add it there.
- Remote mode. It moves to _Later_ on the roadmap.

## Contract

### Shared types (`libs/contracts/src/game.ts`)

**Game modes**

- `GameModeId = 'higher-or-lower' | 'timeline'`.
- `GAME_MODES: readonly GameModeId[]`: every mode in the order the host sees them, with `'higher-or-lower'` first.

**Settings.** A base, extended by each mode:

- `BaseGameSettings`: `{ mode: GameModeId; targetScore: number }`.
- `HigherOrLowerSettings extends BaseGameSettings`: `{ mode: 'higher-or-lower'; startingYear: number }`.
- `TimelineSettings extends BaseGameSettings`: `{ mode: 'timeline' }`.
- `GameSettings = HigherOrLowerSettings | TimelineSettings`.
- `DEFAULT_GAME_SETTINGS: GameSettings`: `{ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 }`.
- `DEFAULT_SETTINGS_BY_MODE`: the default settings of each mode. Timeline's is `{ mode: 'timeline', targetScore: 10 }`.
- `GAME_SETTINGS_LIMITS`: unchanged.
- `isValidGameSettings(value: unknown, now: Date): value is GameSettings`. True only when `mode` is a known mode, `targetScore` is within its limits, and the mode's own fields are valid: `startingYear` for Higher or Lower, as today. Extra fields, including another mode's, are allowed and ignored.

**Guesses**

- `Side = 'before' | 'after'`. This replaces today's `Guess` string type.
- `HigherOrLowerGuess`: `{ mode: 'higher-or-lower'; side: Side }`.
- `TimelineGuess`: `{ mode: 'timeline'; gap: number }`. `gap` is a whole number from 0 to `row.length`. Gap _i_ is just before `row[i]`, so gap `row.length` is after the last song.
- `Guess = HigherOrLowerGuess | TimelineGuess`.
- `isTimelinePlacementCorrect(row: readonly { releaseYear: number }[], gap: number, releaseYear: number): boolean`. True when the song's year is at least its left neighbour's year and at most its right neighbour's, if those neighbours exist. `isGuessCorrect` stays as it is, for Higher or Lower.

**Turn results**

- `BaseTurnResult`: `{ playerId: string; correct: boolean; track: RevealedTrack }`.
- `HigherOrLowerResult extends BaseTurnResult`: `{ mode: 'higher-or-lower'; guess: HigherOrLowerGuess; previousYear: number }`.
- `TimelineResult extends BaseTurnResult`: `{ mode: 'timeline'; guess: TimelineGuess; index: number }`. `index` is where the song now sits in `row`, the **Row** that already includes it. The **Row** the player saw is `row` with `index` taken out, and `guess.gap` counts within it. When the placement is correct, `index === guess.gap`.
- `TurnResult = HigherOrLowerResult | TimelineResult`.

**Room state**

- `HigherOrLowerState`: `{ mode: 'higher-or-lower'; comparisonYear: number }`. `comparisonYear` moves here from `RoomState`, with the same meaning as before.
- `TimelineState`: `{ mode: 'timeline'; startingSong: RevealedTrack; row: RevealedTrack[] }`. `row` is in release order. In the lobby it is `[startingSong]`. During a reveal and after the game, it includes the song just placed.
- `GameState = HigherOrLowerState | TimelineState`.
- `RoomState.game: GameState`. This is the state of the game in progress, of the game just ended on the game-over screen, or of the next game in the lobby.
- `RoomState.comparisonYear` is removed.
- `RoomState.settings: GameSettings`. These are the settings of the next game, in the lobby and on the game-over screen. On the game-over screen, `settings.mode` may differ from `game.mode`.
- `RoomState.lastResult: TurnResult | null`. Its meaning is unchanged.
- `RoomState.currentTrack` stays a `PublicTrack` without a year, and stays `null` in the lobby. In Timeline, every song in `row` and `startingSong` is face up, so it carries its `releaseYear`.

### Socket events (`libs/contracts/src/events.ts`)

| Event          | Request             | Change                                                                                                                                            |
|----------------|---------------------|---------------------------------------------------------------------------------------------------------------------------------------------------|
| `host:create`  | `CreateRoomRequest` | `settings?: GameSettings` takes the new union. New error `PLAYLIST_TOO_SHORT`.                                                                    |
| `host:settings`| `GameSettings`      | The request may change the mode, in `lobby` and `ended` as before. New error `PLAYLIST_TOO_SHORT`.                                                |
| `player:guess` | `{ guess: Guess }`  | `guess` is the union. A guess that is malformed, for a mode other than `game.mode`, or with a `gap` that is not a whole number from 0 to `row.length` acks `INVALID_INPUT`. |

- Errors are checked in this order. `player:guess` checks that the body is an object with a `guess` object carrying a known `mode` (`INVALID_INPUT`), then the seat (`NOT_A_PLAYER`), the phase (`WRONG_PHASE`) and the turn (`NOT_YOUR_TURN`). Then it checks that the guess matches the game's mode and that the side or gap is valid (`INVALID_INPUT`).
- `host:settings` checks `NOT_HOST`, then `INVALID_SETTINGS`, then `WRONG_PHASE`, then `PLAYLIST_TOO_SHORT`.
- New `ErrorCode`: `PLAYLIST_TOO_SHORT`, for Timeline chosen with a playlist of fewer than 2 songs.

### Server rules modules (`apps/server/src/game/`)

`Room` keeps the players, turn order, phases, removal, scoring to the target and the end of the playlist. It hands the mode-specific parts to a `GameMode` ([ADR 0011](../adr/0011-game-modes-as-rules-modules-behind-tagged-unions.md)). The `GameMode` holds the state of one game:

- `lobby(playlist, shuffle)`: prepares the state shown in the lobby. Timeline draws the **Starting song** here.
- `begin(playlist, shuffle): RevealedTrack[]`: starts a game and returns the songs to play, in order. Timeline keeps the **Starting song** drawn in the lobby, or draws one on a restart. It leaves that song out of what it returns, and the **Row** starts as just that song.
- `judge(playerId, guess, track): TurnResult`: judges a guess against the current song and updates the mode's state. Timeline inserts the song into the **Row** here. A guess for another mode, or with a gap out of range, throws `GameError('INVALID_INPUT')`.
- `toState(): GameState`: the mode's part of `room:state`. Like `Room.toState()` today, it never exposes the current song's year.

`createGameMode(settings)` returns the rules module for `settings.mode`.

### Web app

- A registry of modes in `apps/web/src/modes/`, with one entry per `GameModeId`. An entry holds the mode's name and one-line description, its settings fields, its lobby line, its big-screen view (lobby and stage) and its phone controls.
- The host lobby and the game-over screen have a mode picker that lists `GAME_MODES` with their names and descriptions.
- `localStorage['track-arcade:settings']`: `{ mode: GameModeId; byMode: { [M in GameModeId]?: settings of mode M } }`. The host page creates its room with `byMode[mode]` when that entry passes `isValidGameSettings`, and otherwise uses `DEFAULT_GAME_SETTINGS`. A stored value in the old shape, `{ targetScore, startingYear }`, is read as Higher or Lower settings.

## Decisions

- **Game modes are rules modules behind tagged unions.** [ADR 0011](../adr/0011-game-modes-as-rules-modules-behind-tagged-unions.md).
- **Settings come per mode, with a shared base.** `targetScore` is in `BaseGameSettings`, and each mode extends it with its own fields. The form carries the target score over when the mode changes, because it means the same thing in every mode.
- **Turn-based play only.** The shared turn logic in `Room` stays as it is. Simultaneous guessing is a later feature.
- **One shared Row.** It fits one big screen and keeps every player looking at the same thing.
- **A wrong placement still adds the song to the Row,** at the valid **Gap** nearest to the chosen one. The **Row** grows every turn, so the game gets harder as it goes.
- **The Starting song is drawn in the lobby and doubles as lobby music.** It is taken out of the deck, so it is never played as a turn. "Song N of M" on the big screen counts _M_ as the playlist's songs minus the **Starting song**.
- **Placements are inclusive at equal years.** A song of the same year as its neighbour fits on either side of it.
- **The big screen does not follow the selection live.** The reveal shows where the player placed the song instead. A live preview would need an event for every tap.
- **The phone asks for confirmation:** tap a **Gap**, then _Place_. A long, scrolling list makes a single tap easy to get wrong.
- **Guess, the guessing phase and `player:guess` keep their names,** because a **Guess** is now any mode's answer on a turn. The before/after value becomes `Side`.
- **`RoomState.comparisonYear` moves into `game`.** The server and the web app ship together, so no client depends on the old field.
- **The game-over screen keeps the last game's state.** As in spec 0001, changing the settings there, including the mode, changes only `settings`. `game`, scores and winners stay until _Play again_.
- **Timeline needs at least 2 songs.** One for the **Starting song** and one to place. Higher or Lower still plays with 1.
- **Old remembered settings still work.** A host device that stored settings before this feature keeps its target score and starting year, as Higher or Lower.
- **The target score belongs to `Room`, the rest of the settings to the rules module.** A `GameMode` also carries its `mode`. In the lobby, `Room` keeps the current rules module when only `targetScore` changes, which is how Timeline keeps its **Starting song**. Any other change builds a new module.
- **`PLAYLIST_TOO_SHORT` comes from the rules module.** Timeline's `lobby()` and `begin()` throw it. On the game-over screen, `Room` checks a mode change by preparing the next game's module, and throws it away until _Play again_ builds a fresh one.
- **The side of a Higher or Lower guess is checked by its rules module,** in `judge`, after the turn, as the error order requires. The gateway checks only that the guess carries a known `mode`.
- **Contract helpers.** `SettingsOf<M>` names the settings of one mode, `DEFAULT_SETTINGS_BY_MODE` is typed per mode, and `pickGameSettings` keeps only the base fields and the chosen mode's own, for `room:state` and for storage. `DEFAULT_GAME_SETTINGS` is typed as Higher or Lower settings, which a `GameSettings` accepts.
- **The web registry entry also holds** the mode's settings fields as data (key, label, limits), its `minimumTracks`, its song count for "Song N of M" and its lobby song. The mode's big-screen view covers the turn title and everything up to the result banner, and its phone view covers the whole phone body while guessing and at the reveal.
- **The mode picker disables a mode the playlist is too short for,** with a hint, so the host cannot pick Timeline with a 1-song playlist.
- **A remembered mode never blocks a new room.** When the host device remembers Timeline and the chosen playlist has 1 song, the host page creates the room as Higher or Lower instead, with its remembered settings or the defaults.
- **The Row on the big screen is a set of compact tiles that wrap onto lines,** with the year large, and the newly placed song kept in view. Reveal title: _Sam placed the song_.
- **Implementation details that last.** Kept from the build:
  - The active player's controls (_Before_/_After_, _Place_) are part of the mode's phone view, in the phone body, not in the controller's footer.
  - The **Starting song** is drawn by position and taken out of the deck by position, so a duplicate of it in the playlist is still played.
  - A result's `guess` holds only the mode's own fields; extra fields a client sends are dropped.
  - The phone's Timeline reveal also says who placed the song, as the Higher or Lower reveal says who guessed.
  - Switching a Timeline lobby to Higher or Lower pauses the **Starting song**.
  - The host page retries a refused room creation as Higher or Lower only when the remembered mode was not already Higher or Lower. Saving Timeline settings keeps Higher or Lower settings stored in the old shape.
  - `fisherYatesShuffle` lives in `apps/server/src/game/game-mode.ts`, beside `Shuffle`.
- **Roadmap.** v1.1 becomes _Game Settings & Game Modes_ with **Timeline**. Remote mode moves to a _Later_ section, and Timeline leaves the v2 list of additional modes.

## Acceptance criteria

### Choosing a game mode

- [x] A room created without `settings` has `settings` `{ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 }` and `game` `{ mode: 'higher-or-lower', comparisonYear: 2000 }`.
- [x] A room created with `{ mode: 'timeline', targetScore: 5 }` has those settings and, in the lobby, `game.mode` `'timeline'` with a `row` of exactly its `startingSong`, which is one of the playlist's songs.
- [x] `isValidGameSettings` rejects a missing `mode`, an unknown `mode` such as `'bingo'`, and Higher or Lower settings without `startingYear`. It accepts `{ mode: 'timeline', targetScore: 10 }`, and also accepts that object with an extra `startingYear`. `room:state` then shows the settings without the extra field.
- [x] Target score limits apply in both modes: 1 and 50 are accepted, and 0 and 51 are rejected with `INVALID_SETTINGS`.
- [x] In the lobby, `host:settings` with `{ mode: 'timeline', targetScore: 10 }` in a Higher or Lower room acks ok. Every socket then gets a `room:state` with Timeline settings and a Timeline `game`.
- [x] In a Timeline lobby, changing only `targetScore` keeps the same `startingSong`.
- [x] Switching a Timeline lobby to Higher or Lower gives a `game` of `{ mode: 'higher-or-lower', comparisonYear: <startingYear> }`.
- [x] `host:settings` that changes the mode during `guessing` or `reveal` acks `WRONG_PHASE`, and nothing changes.
- [x] On the game-over screen of a Higher or Lower game, `host:settings` to Timeline acks ok. `game`, scores and `winnerIds` stay as they were. After `host:restart`, the game is Timeline with a fresh `row` of one song.
- [x] `host:create` or `host:settings` choosing Timeline with a 1-song playlist acks `PLAYLIST_TOO_SHORT`, and creates or changes nothing. Higher or Lower with that playlist still works.
- [x] Higher or Lower plays exactly as before. All of spec 0001's game-settings criteria still pass, reading `game.comparisonYear` where they read `comparisonYear`.
- [x] The host lobby and game-over screens show a mode picker with both modes. The settings form shows _Starting year_ only for Higher or Lower, and switching mode keeps the target score typed.
- [x] The phones' lobby line reads _Higher or Lower · First to 10 points · starts at 2000_ or _Timeline · First to 10 points_, and follows the host's changes.
- [x] A host device whose stored settings are `{ mode: 'timeline', byMode: { timeline: { mode: 'timeline', targetScore: 8 }, 'higher-or-lower': { mode: 'higher-or-lower', targetScore: 10, startingYear: 1995 } } }` creates its room as Timeline with target 8. Switching to Higher or Lower in the form shows 1995 as the starting year.
- [x] A host device that stored the old shape `{ targetScore: 8, startingYear: 1995 }` creates its room as Higher or Lower with target 8 and starting year 1995. Stored settings that fail `isValidGameSettings` give the defaults.

### Timeline

- [x] On `host:start`, the first turn's `currentTrack` is never the `startingSong`, and no song is played twice in a game.
- [x] With a playlist of 4 songs, the game ends after 3 turns, when the playlist runs out, with the highest score winning.
- [x] `room:state` never contains the `releaseYear` of `currentTrack` while the phase is `guessing`. Every song in `row` carries its `releaseYear`.
- [x] Row `[1985]`, song from 1991: gap 1 is correct and scores 1 point, and the `row` becomes `[1985, 1991]` with `lastResult.index` 1. Gap 0 is wrong, scores nothing, and also gives `[1985, 1991]`, with `lastResult.index` 1 and `lastResult.guess.gap` 0.
- [x] Row `[1979, 1985, 1991]`, song from 1985: gaps 1 and 2 are correct, and gaps 0 and 3 are wrong. A wrong gap 0 puts the song at index 1, and a wrong gap 3 puts it at index 2, the nearest valid **Gap** in each case.
- [x] Row `[1985]`, song from 1985: gaps 0 and 1 are both correct.
- [x] `player:guess` in a Timeline game with gap -1, `row.length + 1`, 1.5, `"1"`, a missing `gap`, or `{ mode: 'higher-or-lower', side: 'before' }` acks `INVALID_INPUT`, and the room does not change. The same goes for a Timeline guess in a Higher or Lower game.
- [x] `player:guess` from a player whose turn it is not acks `NOT_YOUR_TURN`, as in Higher or Lower.
- [x] With target score 2, the player whose second placement is correct wins, and `row` on the game-over screen includes that last song.
- [x] Removing the active player during a Timeline turn gives the next player the same song and the same `row`.
- [x] `host:restart` after a Timeline game starts with a new `row` of one song, every score at 0, and no song played twice in the new game.
- [x] In a Timeline lobby, the host screen shows the **Starting song**'s cover, title, artist and year, and plays it. Without a click to allow audio yet, it shows the existing "start playback" prompt.
- [x] On the active player's phone, the **Row** appears as a list with a **Gap** before, between and after its songs. _Place_ is disabled until a **Gap** is selected, and tapping it sends `player:guess` with that gap. The other phones show _<nickname> is placing the song_.
- [x] At the reveal, the big screen shows the song at the chosen **Gap** with its year. When the placement is correct it ends there, and when it is wrong it ends at `lastResult.index`. With `prefers-reduced-motion`, it shows the final place with the chosen **Gap** marked, without movement.
- [x] At the reveal, the phones show _Correct_ or _Wrong_ and the song's title and year, and the next player or the host can move on with _Next song_, as in Higher or Lower.
- [x] In demo mode, a Timeline game can be played from the lobby to the game-over screen.
