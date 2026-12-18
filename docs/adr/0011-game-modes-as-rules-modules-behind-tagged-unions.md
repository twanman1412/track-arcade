# 0011. Game modes as rules modules behind tagged unions

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

Until v1.1, Track Arcade had one **Game mode**, **Higher or Lower**, and it was built into every layer. `Room` scores with `isGuessCorrect` and keeps a **Comparison year**. `RoomState`, `GameSettings`, `Guess` and `TurnResult` carry fields that only make sense for that mode. The phone and the big screen only know _Before_ and _After_.

[Spec 0002](../specs/0002-game-modes-and-timeline.md) adds a second mode, **Timeline**, and a way for the **Host** to choose the mode for each game. More modes will follow, each in its own spec. The shape we pick now is the shape every later mode builds on, both in the server and on the wire.

The forces:

- The server stays authoritative ([ADR 0003](0003-nestjs-websocket-authoritative-server.md)). A mode's rules run on the server, and release years stay hidden until the reveal.
- What every mode shares stays in one place: players, turn order, phases, removal, scoring to the **Target score**, and the end of the playlist.
- The host can change the mode in the lobby and on the game-over screen, in the same **Room**, without losing players or seats.
- Each mode has its own settings, its own guesses and its own state on screen, and the type checker should know which fields belong to which mode.

## Decision

We put each **Game mode**'s rules in a **rules module** on the server. It is an object behind a shared `GameMode` interface. `Room` keeps everything the modes share, and hands the rest to the current game's rules module: setting up a game, judging a **Guess**, and the mode's part of the state. Changing the mode swaps the module inside the same `Room`.

On the wire, every per-mode shape is a **tagged union**, discriminated by a `mode` field:

- `GameSettings`: a base with `mode` and `targetScore`, extended by each mode's own settings (`HigherOrLowerSettings` adds `startingYear`).
- `Guess`, `TurnResult` and the new `RoomState.game` are unions with one member per mode.

The web app keeps a registry with one entry per mode. Each entry holds the mode's name, its settings fields, its big-screen view and its phone controls, and the shared screens look the mode up there.

## Alternatives

- **One `Room` subclass per mode**: changing the mode in the lobby would mean swapping the `Room` object out from under the room registry, the seats and the reconnect timers. The shared turn logic would also spread across the class hierarchy.
- **Flat optional fields**: every mode's fields side by side in `RoomState` and `GameSettings` as optional fields. It is quick for two modes, but it grows with each new one, and the type checker cannot tell which fields apply.

## Consequences

- A new mode is a new rules module, a new member of each union and a new registry entry in the web app. `Room`, the gateway and the shared screens change little or not at all.
- Every consumer of `RoomState` narrows on `game.mode` (or `settings.mode`) before it reads mode-specific fields. `RoomState.comparisonYear` moves into the **Higher or Lower** member of `game`.
- `settings.mode` and `game.mode` can differ on the game-over screen. The host may pick the next game's mode while the last game's result stays on screen.
- The `GameMode` interface has to stay small. A rule that only one mode needs belongs in that mode's module, not in `Room`.
- Turn-based play is assumed by the shared part of `Room`. Simultaneous guessing will need that part to change, and should get its own ADR.
