# 0001. Game settings and player removal

- **Status:** Implemented
- **Date:** 2026-12-17

## Problem

Every game uses the same fixed rules: the **Comparison year** starts at 2000 and the first **Player** to 10 points wins. A host who wants a quick round, or who brings a playlist of only 80s or only 2020s songs, cannot adapt the game to it.

The **Host** also cannot remove anyone from the **Room**. A troll nickname, a duplicate join, or a phone that is still connected after its owner went home stays in the turn order until that player leaves on their own or stays disconnected for 60 seconds.

## Behaviour

### Game settings

The **Host** chooses the **Game settings** for the next game of the **Room**:

- **Target score:** a whole number from 1 to 50. The default is 10.
- **Starting year:** a whole number from 1900 to the current calendar year. The default is 2000.

The host changes them in the lobby, and on the game-over screen before _Play again_. Settings cannot change while a game is running, so every player in a game plays to the same target. A change applies to the next game the host starts or restarts. In the lobby, the **Comparison year** shown is the **Starting year**, and it updates as the host changes it.

Every device sees the settings live. In the lobby, phones show them read-only, e.g. _First to 10 points · starts at 2000_.

The host device remembers the last settings it used and creates its next **Room** with them. Nothing is stored on the server.

> Ana opens the host screen for a quick round of 90s hits. In the lobby she sets the target score to 5 and the starting year to 1995. The phones in the room change to _First to 5 points · starts at 1995_. The first song is guessed against 1995, and the first player to 5 points wins. On the game-over screen she raises the target to 8 and presses _Play again_. The next week, her host screen creates the room with 8 and 1995 already set.

### Removing a player

The **Host** can **Remove** any **Player**, at any point in the **Room**'s life: in the lobby, during a game, or on the game-over screen. The host screen asks for confirmation first (_Remove Sam from the game?_ with _Remove_ and _Cancel_), because a removed player loses their score.

Removal works the same as when a player leaves:

- The player and their score are gone from the room.
- If it was their turn, the next player gets the same song.
- If they were next, the player after them becomes next.
- If they were the last player, a running game ends without a winner.

The removed player's phone returns to the join form with the message _The host removed you from the game._ They are not banned: they can join the same room again, as a new player with 0 points.

> During the game, Sam's phone is still in the room but Sam has gone home. On the host screen, Ana selects Sam on the scoreboard and confirms _Remove_. It was Sam's turn, so Lea gets the same song. If Sam's phone is still on, it shows _The host removed you from the game._

## Out of scope

- Other settings: a song limit, locking the room to new joins, shuffling the turn order.
- Changing settings during a running game.
- Banning a removed player, or any block on joining again.
- Reordering players, renaming players, or handing the host role to another device.
- Storing settings on the server or across devices.
- **Remote mode**. These controls belong to the **Host** in **Shared-screen mode**, the only play mode so far.

## Contract

### Shared types (`libs/contracts/src/game.ts`)

- `GameSettings`: `{ targetScore: number; startingYear: number }`, both whole numbers.
- `DEFAULT_GAME_SETTINGS: GameSettings`: `{ targetScore: 10, startingYear: 2000 }`. Replaces `GAME_RULES`.
- `GAME_SETTINGS_LIMITS`: `targetScore` min 1 and max 50; `startingYear` min 1900. The maximum starting year is the current calendar year, so it is computed, not stored.
- `isValidGameSettings(value: unknown, now: Date): value is GameSettings`. True only for an object with both fields as integers within their limits, with `now`'s calendar year as the maximum starting year. The server and the web app both use it: the server with its own clock is authoritative, and the web app uses it to limit its inputs and to drop invalid remembered settings.
- `RoomState.settings: GameSettings` replaces `RoomState.targetScore`. These are the settings of the game in progress, or of the next game in the lobby and on the game-over screen.
- `RoomState.comparisonYear` equals `settings.startingYear` while the phase is `lobby`.

### Socket events (`libs/contracts/src/events.ts`)

Client to server:

| Event                | Request                | Ack    | Allowed in phase         | Errors                                                                   |
|----------------------|------------------------|--------|--------------------------|--------------------------------------------------------------------------|
| `host:create`        | `CreateRoomRequest`    | `HostSession` | (new room)        | existing ones, plus `INVALID_SETTINGS`                                   |
| `host:settings`      | `GameSettings`         | `void` | `lobby`, `ended`         | `NOT_HOST`, `WRONG_PHASE`, `INVALID_SETTINGS`                            |
| `host:remove-player` | `{ playerId: string }` | `void` | every phase              | `NOT_HOST`, `INVALID_INPUT`, `PLAYER_NOT_FOUND`                          |

- `CreateRoomRequest.settings?: GameSettings`. When it is missing, the room starts with `DEFAULT_GAME_SETTINGS`. When it is invalid, no room is created and the ack is `INVALID_SETTINGS`.
- `host:settings` replaces both values at once. After a successful change, every client in the room gets a new `room:state`.
- `host:remove-player` sends the removed player's sockets `player:removed`, takes those sockets out of the room's broadcasts, and then broadcasts `room:state` to everyone else.

Server to client:

- `player:removed: (payload: { reason: string }) => void`. Sent only to the removed player's sockets, before the next `room:state`. `reason` is text to show the player, like `room:closed`'s.

New `ErrorCode` values:

- `INVALID_SETTINGS`: the settings are missing a field, not whole numbers, or out of range.
- `PLAYER_NOT_FOUND`: no player with that id in the host's room.

### Web app storage

- `localStorage['track-arcade:settings']`: the `GameSettings` the host device last created a room with or changed to. The host page sends it with `host:create` if it passes `isValidGameSettings`, and otherwise ignores it.

## Decisions

- **Only the target score and the starting year are configurable for now.** These are the settings the ROADMAP promises for v1.1. Other settings can come later as new fields of `GameSettings`.
- **Settings change only between games** (lobby and game over). If a change could land mid-game, a lowered target could end a game at once and a new starting year would mean nothing.
- **Removal reuses `Room.removePlayer`.** A removal by the host behaves exactly like a leave or a timeout, so turn passing and game ending stay in one place.
- **No ban.** Nicknames are ephemeral and there are no accounts ([ADR 0005](../adr/0005-ephemeral-room-nicknames-for-v1.md)), so any block could be dodged with a fresh browser. The confirmation step guards against mistakes instead.
- **A dedicated `player:removed` event.** Today the phone infers removal from its absence in `room:state` and always says it was away too long. The event lets it tell the player that the host removed them, and the absence check stays as the fallback.
- **The server validates settings against its own clock** ([ADR 0003](../adr/0003-nestjs-websocket-authoritative-server.md)). A client with a wrong clock can at worst offer a year that the server refuses.
- **Remembered settings live on the host device only.** This needs no server persistence, which v1 does not have.
- **`RoomState.targetScore` becomes `RoomState.settings`.** The server and the web app ship together, so no client depends on the old field.
- **The server reads its clock when it checks settings.** The gateway calls `isValidGameSettings` with the time of the request. Tests pin the year limits with a fixed `now` on `isValidGameSettings`; the socket tests use the current year.
- **Settings errors are checked in a fixed order.** `host:settings` checks `NOT_HOST`, then `INVALID_SETTINGS`, then `WRONG_PHASE`. `host:create` checks its settings before it loads the playlist, so invalid settings never reach Spotify.
- **Extra fields in settings are ignored.** `isValidGameSettings` accepts an object with more fields, and the server and the web app keep only `targetScore` and `startingYear`.
- **Changing settings on the game-over screen keeps the result on screen.** It changes `settings` only; scores, `winnerIds`, `lastResult` and `comparisonYear` stay until _Play again_.
- **The host's controls send only valid settings.** While a typed value is out of range, the field is marked invalid and nothing is sent. The device remembers settings once the server accepts them, and when it creates a room with them.
- **The host selects a player on the lobby's player list or on the scoreboard** to remove them. The lobby has no scoreboard, so its list of players is the place there.
- **`host:remove-player` only finds players in the host's own room.** An id from another room acks `PLAYER_NOT_FOUND`.
- **A grace-period removal keeps its existing messages.** A phone that comes back after the grace period usually fails `player:resume` and shows _Your seat in this room has expired_; _away too long_ only shows when it finds itself missing from `room:state`. Both are unchanged by this feature, which only adds `player:removed` for removal by the host.
- **The phone treats `player:removed` like `room:closed`.** It leaves the room and shows the reason on the join form.
- **Each valid change is sent at once.** The settings form sends `host:settings` on every valid keystroke, with no debounce; acks arrive in order on one socket, so the last value wins. The form ignores the server's echoes of settings it sent itself, so a broadcast of an earlier keystroke does not reset what the host is still typing. Any other change of the room's settings resets the form.
- **The removal question warns that the score is lost.** The dialog adds _Their score will be lost._ under the question, since a player who rejoins starts at 0. Escape and a click on the backdrop cancel like _Cancel_.
- **The phones' lobby line uses the singular for one point:** _First to 1 point · starts at 1995_.

## Acceptance criteria

### Game settings

- [x] A room created without `settings` has `settings` `{ targetScore: 10, startingYear: 2000 }` and, in the lobby, `comparisonYear` 2000.
- [x] A room created with `{ targetScore: 5, startingYear: 1995 }` has those settings and, in the lobby, `comparisonYear` 1995.
- [x] `host:create` with invalid settings acks `INVALID_SETTINGS` and creates no room.
- [x] In the lobby, `host:settings` with `{ targetScore: 7, startingYear: 1985 }` acks ok. Every socket in the room then gets a `room:state` with those settings and `comparisonYear` 1985.
- [x] After `host:settings` with `startingYear: 1985` and a start, the first guess is judged against 1985 and its `lastResult.previousYear` is 1985.
- [x] With `targetScore: 1`, the first correct guess ends the game with that player as the winner.
- [x] Target score limits: 1 and 50 are accepted. 0, 51, -1, 10.5, the string `"10"` and a missing field are each rejected with `INVALID_SETTINGS`, and the settings stay as they were.
- [x] Starting year limits, with the server clock in 2026: 1900 and 2026 are accepted. 1899, 2027 and 1999.5 are each rejected with `INVALID_SETTINGS`.
- [x] `host:settings` during `guessing` or `reveal` acks `WRONG_PHASE`, and the settings do not change.
- [x] On the game-over screen, `host:settings` with `{ targetScore: 3, startingYear: 1970 }` acks ok, and the final scores and winners shown stay the same. After `host:restart`, the new game uses target 3 and `comparisonYear` 1970.
- [x] `host:settings` from a player socket acks `NOT_HOST`.
- [x] The host lobby and game-over screens have controls for both settings, limited to the allowed ranges. Changing them updates the phones' lobby line, e.g. _First to 7 points · starts at 1985_.
- [x] A host device that last used `{ targetScore: 8, startingYear: 1995 }` creates its next room with those settings. With nothing remembered, or with remembered settings that fail `isValidGameSettings`, it creates the room with the defaults.

### Removing a player

- [x] In the lobby, `host:remove-player` for a player acks ok, and the next `room:state` no longer lists that player.
- [x] During `guessing`, removing the active player gives the turn to the next player, with the same `currentTrack`.
- [x] During `reveal`, removing the player who is `nextPlayerId` makes the player after them next.
- [x] Removing the only player during a game ends it with no winners.
- [x] On the game-over screen, removing a winner takes them out of `winnerIds`.
- [x] The removed player's socket gets `player:removed` with the reason _The host removed you from the game._ and then no further `room:state`. Their phone shows the join form with that message.
- [x] A removed player's old `playerToken` gets `INVALID_SESSION` from `player:resume`.
- [x] A removed player can `player:join` the same room again, even with the same nickname, and starts with 0 points.
- [x] `host:remove-player` with an unknown id acks `PLAYER_NOT_FOUND`, and with a missing or empty `playerId` acks `INVALID_INPUT`. In both cases the room does not change.
- [x] `host:remove-player` from a player socket acks `NOT_HOST`.
- [x] The host screen asks _Remove <nickname> from the game?_ before sending `host:remove-player`, and _Cancel_ sends nothing.
- [x] A player removed after the 60-second grace period is handled as before: the server sends no `player:removed`, and the phone shows its existing messages (_Your seat in this room has expired_ on a failed resume, _away too long_ when it finds itself missing from `room:state`).
