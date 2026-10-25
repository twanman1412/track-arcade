# 001 - Track Arcade v1 Server-Client Architecture Design

## 1. Intent & Context

Track Arcade is an interactive music trivia game played using Spotify playlists. The initial proof-of-concept (POC) is an Electron desktop application where a single local machine manages the UI, game state via `localStorage`, and Spotify player calls.

The v1 upgrade transitions Track Arcade into an authoritative, distributed server-client architecture while preserving the core game logic of the original POC. This architecture supports two primary operational modes:
1. **Party Play (Couch Mode):** Friends gather around a shared screen (TV, projector, or laptop). The host authenticates with Spotify to drive the visual stage and music playback. Other players scan a QR code or enter a room code on their mobile phones to join with a unique nickname and take turns submitting answers as controllers.
2. **Remote Play (Online Mode):** Friends play together from different locations. Every participant authenticates with their own Spotify account (requiring Spotify Premium) so their local device streams the audio in sync, while the server coordinates turns and scoreboards in real time.

---

## 2. Goals & Non-Goals

### Goals
- **Nx Monorepo:** Organize the repository into an Nx monorepo with `apps/server` (NestJS), `apps/web` (React + Vite), and `libs/` (shared contracts, DTOs, and game engine).
- **Authoritative Backend:** Centralize room lobbies, turn rotation, timekeeping, track reveal, and scoring on the NestJS backend via WebSockets.
- **Dedicated Spectator Host View:** The host screen acts strictly as a visual and audio stage display (displaying room code, QR code, current track info with year hidden during guessing, active player indicator, and scoreboard). The host participates as a player by joining from their phone like all other players.
- **Preserve Core Turn-Based Gameplay:** Maintain the turn-based game mechanic from the POC—players take turns guessing whether the next song was released before or after the rolling comparison year.
- **Spotify Web Integration & Device Playback:** Replace Electron-based auth with browser PKCE OAuth. Stream audio using the Spotify Web Playback SDK / Connect API to active player devices (requiring Spotify Premium for all participants in Remote Play).
- **CI/CD Pipeline & Packaging:** Establish `develop` and `master` branching, PR validation via GitHub Actions (`nx affected -t lint test build`), and bundled release archives attached to GitHub Releases.
- **Documentation:** Provide server setup, self-hosting instructions, and an in-app tutorial.

### Non-Goals (Slated for v2 / Future Versions)
- **Persistent User Accounts & Social Auth:** Google, Apple, GitHub OAuth, user databases, and persistent profiles are deferred to v2. For v1, entering a unique room nickname is sufficient.
- **Simultaneous Round Play:** Multi-player simultaneous guessing modes remain for a future update; v1 retains turn-based play.
- **Persistent Global Leaderboards:** High scores and game history are session-bound.
- **Additional Game Modes:** Timeline placement, short clips, and hint-based guessing are future roadmap items.

### Anti-Goals
- **Direct Server Audio Streaming:** The server will not proxy, buffer, or transcode audio. Playback occurs solely via official Spotify APIs and SDKs on authorized player devices.
- **Client-Authoritative Scoring:** Clients never determine correctness or scores; release dates remain concealed on the server until the active player submits an answer.

---

## 3. Architecture & Technical Decisions

```
+-----------------------------------------------------------------+
|                           Nx Monorepo                           |
|                                                                 |
|   +-----------------------+           +---------------------+   |
|   |      apps/server      |           |      apps/web       |   |
|   |     (NestJS + WS)     |           |   (React + Vite)    |   |
|   +-----------+-----------+           +----------+----------+   |
|               |                                  |              |
|               +-----------------+----------------+              |
|                                 |                               |
|                     +-----------v-----------+                   |
|                     |     libs/contracts    |                   |
|                     | (Types, Events, DTOs) |                   |
|                     +-----------------------+                   |
+-----------------------------------------------------------------+
```

### 3.1 Monorepo Layout (`Nx`)
- **`apps/server` (NestJS):**
  - WebSocket Gateway managing real-time room communication.
  - Room Management Service (create, join, disconnect/reconnect).
  - Game Engine Service (playlist track storage, turn cycling, year comparison, score tracking).
- **`apps/web` (React + Vite):**
  - **Host Stage View:** Desktop-optimized display for lobby QR code, track details, album artwork, comparison year, and leaderboard.
  - **Player Controller View:** Mobile-optimized touch interface showing current turn status, "Before" / "After" buttons when it is the player's turn, and round result feedback.
  - **Spotify Auth & Playback Provider:** Handles client-side PKCE authentication and registers the Spotify Web Playback SDK device.
- **`libs/contracts`:** TypeScript interfaces for WebSocket payloads, room state models, player models, and game event enums (`RoomCreated`, `PlayerJoined`, `TurnStarted`, `SubmitAnswer`, `TurnResult`, `GameEnded`).

### 3.2 Room & Game Lifecycle (Turn-Based)
1. **Room Creation:** Host visits the web app, authenticates with Spotify, inputs a playlist URI, selects game mode (Party or Remote), and creates a room. The server generates a unique room code.
2. **Joining:** Players open the web app on their phones, input the room code and a unique nickname.
3. **Turn Progression:**
   - The server selects the next track from the playlist and strips the `releaseYear` before broadcasting `TurnStarted` (including `activePlayerNickname` and `currentComparisonYear`).
   - In Party Play, music plays on the host's connected Spotify device. In Remote Play, all players' authenticated devices start playback simultaneously.
   - The active player submits their answer ("Before" or "After") via WebSocket.
   - The server validates the answer against the secret track release date, updates the player's score, sets the new comparison year to the revealed track's year, and emits `TurnResult`.
   - The server advances to the next player's turn until the playlist or target score is completed.

### 3.3 Spotify Authentication & Account Requirements
- Client-side PKCE flow directly against `https://accounts.spotify.com/authorize`.
- The host client passes the playlist metadata to the server on room setup.
- **Party Play:** Only the host requires a Spotify account. Guests on mobile controllers require no authentication.
- **Remote Play:** All participants require a Spotify Premium account to authorize the Spotify Web Playback SDK or Spotify Connect on their respective devices.

### 3.4 CI/CD & Delivery
- **Branching:** `develop` for ongoing integration; `master` for production releases.
- **GitHub Actions:**
  - Pull request workflows running `nx affected -t lint test build`.
  - Tagged release workflows building standalone production bundles of the server and web applications, published to GitHub Releases.

---

## 4. Architectural Calls Made by Builder
- **In-Memory Room Store:** Active rooms are stored in-memory on the NestJS server for v1; stale rooms are automatically pruned after 30 minutes of inactivity.
- **Graceful Disconnects:** A player who temporarily loses mobile connection has a 60-second grace window to reconnect using their original nickname without losing their score or turn order.
- **WebSocket Transport:** Built on Socket.io under `@nestjs/platform-socket.io` to ensure robust fallback and automatic reconnection handling across mobile browsers.
