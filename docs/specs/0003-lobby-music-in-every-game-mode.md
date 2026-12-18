# 0003. Lobby music in every game mode

- **Status:** Implemented
- **Date:** 2026-12-18

## Problem

While players join, the big screen plays music only in **Timeline**, where the **Starting song** doubles as lobby music ([spec 0002](0002-game-modes-and-timeline.md)). In **Higher or Lower**, the default mode, the lobby is silent. That is the moment a party game most needs to set the mood. Every new **Game mode** would have to bring its own lobby music, or ship without it.

**Higher or Lower** also starts every game at a number the **Host** types, the **Starting year**, 2000 by default. It is one more setting to explain, and it has nothing to do with the playlist being played.

## Behaviour

**Every game has a Starting song.** When the room is created, the server draws a **Starting song** from the playlist at random, whatever the **Game mode**. The big screen shows it face up in the lobby (cover, title, artist and year) and plays it while players join. It is never played as a turn, so a playlist of _n_ songs gives _n − 1_ turns in every mode.

**Changing the settings keeps the music going.** In the lobby, any change to the **Game settings**, including a switch of **Game mode**, keeps the same **Starting song**, so the music does not restart. _Play again_ on the game-over screen draws a new one.

**Each mode uses it in its own way.**

- **Timeline**: the **Starting song** is the first song of the **Row**, as before.
- **Higher or Lower**: the **Starting song**'s year is the first **Comparison year**. The **Starting year** setting is gone, and the settings form shows only the **Target score**. The phones' lobby line reads _Higher or Lower · First to 10 points_.

**When the song ends** before the game starts, the lobby goes quiet, as Timeline's does today. The host can play it again.

**A playlist needs at least 2 songs,** one for the **Starting song** and one to play, in every mode. Creating a room with a 1-song playlist fails, and the setup page asks the host to pick another playlist.

> Ana opens the host screen with an 80s and 90s playlist. Her device remembers Higher or Lower. "Take On Me (1985)" appears face up and starts playing while Sam and Lea join. Ana tries Timeline and then switches back: the song plays on without a break. She starts the game. Sam hears the first song and sees _1985_ on the big screen as the year to beat.

## Out of scope

- Music on the game-over screen, or between turns.
- Playing another song, or repeating this one, when the **Starting song** ends in the lobby.
- Choosing the **Starting song** by hand, or drawing another one in the lobby.
- Showing the **Starting song** on the big screen during a Higher or Lower game. The stage shows the **Comparison year**, as today.
- Keeping a fixed starting year as an option in Higher or Lower.

## Contract

### Shared types (`libs/contracts/src/game.ts`)

**Settings**

- `HigherOrLowerSettings`: `{ mode: 'higher-or-lower' }` on top of `BaseGameSettings`. `startingYear` is removed.
- `DEFAULT_GAME_SETTINGS`: `{ mode: 'higher-or-lower', targetScore: 10 }`.
- `GAME_SETTINGS_LIMITS`: `startingYear` is removed. `targetScore` is unchanged.
- `isValidGameSettings(value: unknown): value is GameSettings`. Its `now` parameter is removed, because no setting depends on the date any more. A `startingYear`, valid or not, is an extra field: allowed and ignored.
- `pickGameSettings` keeps `mode` and `targetScore` for both modes. It drops a `startingYear`.
- New `MINIMUM_PLAYLIST_TRACKS = 2`: the **Starting song** and one song to play.

**Room state**

- New `RoomState.startingSong: RevealedTrack`, face up with its `releaseYear`. In the lobby it is the next game's **Starting song**. While a game runs and on the game-over screen, it is that game's.
- `TimelineState`: `{ mode: 'timeline'; row: RevealedTrack[] }`. `startingSong` is removed; `row[0]` is the **Starting song** in the lobby, and `row` contains it during the game.
- `HigherOrLowerState.comparisonYear`: in the lobby, and on the first turn, it is `startingSong.releaseYear`.

### Socket events (`libs/contracts/src/events.ts`)

- `host:create` acks `PLAYLIST_TOO_SHORT` when the playlist has fewer than `MINIMUM_PLAYLIST_TRACKS` songs, whatever the mode, and creates nothing.
- `host:settings` keeps `PLAYLIST_TOO_SHORT` in its error order, for a later mode that needs more songs than that. No mode does today, so it does not happen.

### Server (`apps/server/src/game/`)

`Room` owns the **Starting song** ([ADR 0012](../adr/0012-room-owns-the-starting-song.md)):

- `GameStart`: `{ startingSong: RevealedTrack; deck: readonly RevealedTrack[] }`. `deck` is the playlist with the **Starting song** taken out by position, so a duplicate of it is still played.
- `GameMode.lobby(start: GameStart): void`: prepares the lobby state from the **Starting song**. It may throw `PLAYLIST_TOO_SHORT` for a mode that needs more than `deck` holds.
- `GameMode.begin(start: GameStart, shuffle: Shuffle): RevealedTrack[]`: starts a game and returns the songs of `deck` to play, in order. Timeline starts its **Row** as `[startingSong]`. Higher or Lower sets its **Comparison year** to the song's year.
- `judge` and `toState` are unchanged. Timeline's `toState` no longer carries `startingSong`.
- `Room` draws the **Starting song** at random when it is created and on `restart()`. It throws `PLAYLIST_TOO_SHORT` on creation when the playlist has fewer than `MINIMUM_PLAYLIST_TRACKS` songs. Every settings change in the lobby keeps the drawn song, including a change of mode.

### Web app

- Registry entry (`apps/web/src/modes/types.ts`): `lobbyTrack` and `turnCount` are removed. "Song N of M" is `trackCount − 1` for every mode. Higher or Lower's `fields` is empty, and its `minimumTracks` is 2.
- The host lobby shows a shared **Starting song** card (label _Starting song_, cover, title, artist, year) for every mode. A mode's `LobbyView` stays optional, for anything extra. Timeline's own lobby card is replaced by the shared one.
- `useHostPlayback` plays `state.startingSong` in the lobby. Its URI does not change on a mode switch, so playback goes on.
- `localStorage['track-arcade:settings']`: same shape. A stored `startingYear` is ignored. The old shape `{ targetScore, startingYear }` is read as Higher or Lower with that target score.
- `HostSetup` no longer retries a refused room as Higher or Lower. `PLAYLIST_TOO_SHORT` shows _This playlist needs at least 2 songs. Pick another one._

## Decisions

- **Room owns the Starting song.** [ADR 0012](../adr/0012-room-owns-the-starting-song.md), which refines [ADR 0011](../adr/0011-game-modes-as-rules-modules-behind-tagged-unions.md).
- **The lobby music is the Starting song.** One song gives the lobby music and the start of the game, so the music is never a song the players will have to guess. Every mode gets the same lobby.
- **Higher or Lower starts at the Starting song's year, and the Starting year setting is removed.** This reverses the starting-year part of [spec 0001](0001-game-settings-and-player-removal.md) and spec 0002's out-of-scope note on Higher or Lower. The first year now comes from the playlist, and the host has one setting fewer.
- **The Starting song is taken out of the deck in every mode.** It is face up, so playing it as a turn would give a free point.
- **A mode switch in the lobby keeps the Starting song,** so the music does not restart. Spec 0002 drew a new one on every switch to Timeline.
- **When the song ends, the lobby goes quiet.** This keeps today's playback. Looping or a lobby playlist can come later.
- **No music on the game-over screen.** The lobby is where players wait to join.
- **Every playlist needs 2 songs.** A 1-song playlist cannot host any mode, so a refused room has nothing to fall back to. The setup page says why and lets the host pick another playlist.
- **Old remembered settings still work.** A stored starting year is dropped, and the target score is kept.
- **Play again draws from the whole playlist,** so it may draw the last game's **Starting song** again.
- **The Starting song card sits under the join panel,** where Timeline's card was. A mode's own `LobbyView` goes below it.
- **The settings form still builds a mode's own fields from the registry,** though no mode has any today, so a later mode can add one.
- **The setup page words the too-short error itself,** from the `PLAYLIST_TOO_SHORT` code. The server's message says the same.
- **A rules module is unusable before `lobby` or `begin`.** `toState` and `judge` throw until a `GameStart` has set the **Comparison year** or the **Row**, so no state is ever built without a **Starting song**.
- **`host:settings` keeps `PLAYLIST_TOO_SHORT` without a test that reaches it.** `Room` refuses playlists under `MINIMUM_PLAYLIST_TRACKS` when it is created and no mode needs more today; `Room` changes nothing unless the new module's `lobby` succeeds, ready for a mode that needs more songs.

## Acceptance criteria

### Starting song

- [x] A room created without `settings` has `settings` `{ mode: 'higher-or-lower', targetScore: 10 }`, a `startingSong` that is one of the playlist's songs with its `releaseYear`, and `game` `{ mode: 'higher-or-lower', comparisonYear: startingSong.releaseYear }`.
- [x] A room created with `{ mode: 'timeline', targetScore: 5 }` has a `startingSong` from the playlist, and `game.row` is exactly `[startingSong]`.
- [x] In the lobby, changing only `targetScore`, switching Higher or Lower to Timeline, and switching back each keep the same `startingSong`. After the switch back, `game.comparisonYear` is `startingSong.releaseYear`.
- [x] With a playlist of 4 songs, in either mode, the game has 3 turns, none of them the `startingSong`, and no song is played twice.
- [x] A playlist holding the **Starting song** twice plays the second copy as a turn.
- [x] `host:restart` after either mode's game sets a `startingSong` drawn again (with a fixed shuffle in the test: a different one), and the new game's first **Comparison year** or `row` comes from it.
- [x] During a game and on the game-over screen, `startingSong` is that game's song, and a settings change on the game-over screen does not change it.
- [x] `host:create` with a 1-song playlist acks `PLAYLIST_TOO_SHORT` for Higher or Lower, for Timeline and without `settings`, and creates no room. A 2-song playlist works in both modes, with 1 turn.

### Higher or Lower

- [x] The first turn is judged against `startingSong.releaseYear`: with a 1990 **Starting song**, _after_ on a 1995 song is correct, and the **Comparison year** then becomes 1995.
- [x] `isValidGameSettings` accepts `{ mode: 'higher-or-lower', targetScore: 10 }`, and also accepts it with `startingYear` 1800 or 2000. `room:state` then shows the settings without `startingYear`. Target scores 0 and 51 are still rejected.
- [x] The host's settings form shows only _Target score_ for Higher or Lower, and the phones' lobby line reads _Higher or Lower · First to 10 points_.

### Web app

- [x] In the lobby of either mode, the host screen shows the **Starting song**'s cover, title, artist and year under _Starting song_, and plays it. Without a click to allow audio yet, it shows the existing "start playback" prompt.
- [x] Switching mode in the lobby does not call play again: the song plays on.
- [x] "Song N of M" shows _M_ = playlist songs − 1 in both modes.
- [x] A host device that stored `{ mode: 'higher-or-lower', byMode: { 'higher-or-lower': { mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 } } }`, or the old shape `{ targetScore: 8, startingYear: 1995 }`, creates its room as Higher or Lower with target 8 and no `startingYear`.
- [x] Choosing a 1-song playlist on the setup page shows _This playlist needs at least 2 songs. Pick another one._ No retry is sent, and the host can pick another playlist.
- [x] In demo mode, a Higher or Lower game and a Timeline game can each be played from the lobby to the game-over screen.
- [x] The home page, `docs/guides/how-to-play.md` and `ROADMAP.md` no longer mention a starting year the host chooses. They say the first year to beat is the **Starting song**'s year.
