# 0012. Room owns the Starting song

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

[ADR 0011](0011-game-modes-as-rules-modules-behind-tagged-unions.md) splits a game between `Room`, which keeps what every **Game mode** shares, and a rules module per mode. In [spec 0002](../specs/0002-game-modes-and-timeline.md), only **Timeline** had a **Starting song**: its rules module drew it in the lobby, took it out of the deck, and the host screen played it as lobby music. **Higher or Lower** had none, so its lobby was silent.

[Spec 0003](../specs/0003-lobby-music-in-every-game-mode.md) gives every mode lobby music, and **Higher or Lower** now starts at the **Starting song**'s year instead of a **Starting year** setting. So the **Starting song** is no longer one mode's rule. Every mode has one, now and later.

The forces:

- Every mode, including ones not yet written, must play music in the lobby without each one having to remember to.
- The music should not restart when the **Host** switches mode in the lobby.
- The **Starting song** is face up, so it must never come back as a turn.

## Decision

`Room` draws one **Starting song** per game from the playlist, by position, and takes it out of the deck. It hands the song and the rest of the deck to the rules module, which builds on them: **Timeline** starts its **Row** with it, and **Higher or Lower** starts its **Comparison year** at its year.

The song is in `RoomState.startingSong`, beside `game`, not inside it. `Room` keeps it through every settings change in the lobby, including a change of mode, and draws a new one on _Play again_. Every playlist needs at least 2 songs: the **Starting song** and one to play.

## Alternatives

- **Each mode owns its Starting song**, as Timeline did: `HigherOrLowerState` gains a `startingSong`, and a shared helper draws it. It changes `Room` less, but every new mode has to repeat the draw and the deck removal. A mode switch builds a new module, so it draws a new song and the music restarts.

## Consequences

- A new mode gets lobby music for free and receives its **Starting song** ready-made. A mode that should not show it face up has to hide it in its own views.
- `TimelineState.startingSong` goes away, because `RoomState.startingSong` replaces it. The web registry's `lobbyTrack` goes away too, because the host screen plays `RoomState.startingSong` for every mode.
- `Room` checks the 2-song minimum itself, for every mode. A rules module may still throw `PLAYLIST_TOO_SHORT` when it needs more songs than that.
- "Song N of M" is _M_ = playlist songs − 1 in every mode.
