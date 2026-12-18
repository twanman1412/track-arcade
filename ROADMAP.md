# Track Arcade Roadmap

## v0 (Proof of Concept) ✅

The initial proof-of-concept version of Track Arcade. A desktop application built with Electron and vanilla web technologies with local state management:

- [x] Spotify integration for music playback (PKCE auth flow in Electron)
- [x] Core game mode: Higher or Lower release year
- [x] Local multiplayer support on a single shared screen using `localStorage`

---

## v1 (Authoritative Server-Client Architecture, Shared-screen mode) ✅

Migrate the project into an Nx monorepo featuring an authoritative NestJS server and a decoupled React web client communicating over WebSockets.

### Core Features:
- [x] **Nx Monorepo Structure:** `apps/server` (NestJS), `apps/web` (React + Vite), and `libs/contracts` (shared types, events, DTOs).
- [x] **Authoritative Server Engine:** Real-time room lobbies, game state, scoring, and turn management managed securely on the server via WebSockets. The server fetches the playlist itself, so release years never reach any client before they are revealed.
- [x] **Shared-screen mode:** Main host screen acts as a dedicated stage display (QR code, album art, comparison year, scoreboard) and plays the music, while players join on their mobile phones with room code + nickname to use as controllers.
- [x] **Runs anywhere:** The server serves the web client from a single origin. The same application runs on a machine in the living room (phones join over the local network) or on a public HTTPS domain; only the HTTPS layer differs.
- [x] **Lightweight Ephemeral Nicknames:** Zero-friction room joins using room-scoped unique nicknames (no database accounts required for v1).
- [x] **Spotify Web Integration:** Browser-based PKCE authentication and Spotify Web Playback SDK playback on the host screen.
- [x] **CI/CD & Delivery:** GitHub Actions running lint, test, build and a Docker image smoke test on every push, with release pull requests and GitHub Releases generated from Conventional Commits.
- [x] **Guides & Tutorials:** Documentation for setting up and self-hosting the server (including Spotify Development Mode limitations), connecting clients, and an in-app gameplay guide.

### Fixed Game Rules (v1):
- The comparison year starts at 2000 (it now starts at the starting song's year, see [spec 0003](docs/specs/0003-lobby-music-in-every-game-mode.md)); the first player to 10 points wins, or the highest score when the playlist runs out.

---

## v1.1 (Game Settings & Game Modes)

- [x] **Configurable Game Settings:** Host chooses the target score, and can remove a player from the room.
- [x] **Game Modes:** Host chooses the game mode for each game, with settings per mode ([spec 0002](docs/specs/0002-game-modes-and-timeline.md)).
- [x] **Timeline:** A second game mode in which players take turns placing each song in a shared row of songs in release order.

---

## v2 (Accounts, Persistence & Community)

Expand Track Arcade into a persistent platform with cross-game progression and social capabilities:

- **Federated Social Authentication:** Third-party OAuth (Google, Apple, GitHub, Spotify) with privacy-first, EU/GDPR-compliant minimal profile persistence.
- **Persistent Profiles & Statistics:** Match history, player profiles, win-loss records, and global/friend leaderboards.
- **Simultaneous Round Play:** Optional fast-paced game modes where all players submit guesses simultaneously under a countdown timer.
- **Additional Game Modes:**
  - Guessing the song from a short audio clip
  - Guessing the song from progressively revealing hints
- **Social Features:** Friend lists, party chat, and custom room settings.

---

## Later

Not scheduled yet:

- **Remote mode:** Players join from separate locations; all players authenticate with Spotify Premium to enable synchronized audio streaming on each player's local device. Because every player's device plays music, every device needs a secure context, so Remote mode requires HTTPS; the app offers it only in a secure context.
