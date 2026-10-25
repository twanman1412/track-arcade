# Track Arcade Roadmap

## v0 (Proof of Concept)

The initial proof-of-concept version of Track Arcade. A desktop application built with Electron and vanilla web technologies with local state management:

- Spotify integration for music playback (PKCE auth flow in Electron)
- Core game mode: Higher or Lower release year
- Local multiplayer support on a single shared screen using `localStorage`

---

## v1 (Authoritative Server-Client Architecture)

Migrate the project into an Nx monorepo featuring an authoritative NestJS server and a decoupled React web client communicating over WebSockets.

### Core Features:
- **Nx Monorepo Structure:** `apps/server` (NestJS), `apps/web` (React + Vite), and `libs/contracts` (shared types, events, DTOs).
- **Authoritative Server Engine:** Real-time room lobbies, game state, scoring, and turn management managed securely on the server via WebSockets.
- **Two Multiplayer Game Modes:**
  - **Party Play (Couch Mode):** Main host screen acts as a dedicated stage display (QR code, album art, timer, leaderboard), while players join on their mobile phones with room code + nickname to use as controllers.
  - **Remote Play (Online Mode):** Players join from separate locations; all players authenticate with Spotify Premium to enable synchronized audio streaming on each player's local device.
- **Lightweight Ephemeral Nicknames:** Zero-friction room joins using room-scoped unique nicknames (no database accounts required for v1).
- **Spotify Web Integration:** Browser-based PKCE authentication and Spotify Web Playback SDK / Connect API integration.
- **CI/CD & Delivery:** GitHub Actions running lint, test, and build workflows across affected projects, with GitHub Releases bundling production artifacts.
- **Guides & Tutorials:** Documentation for setting up and self-hosting the server, connecting clients, and an in-app gameplay guide.

---

## v2 (Accounts, Persistence & Community)

Expand Track Arcade into a persistent platform with cross-game progression and social capabilities:

- **Federated Social Authentication:** Third-party OAuth (Google, Apple, GitHub, Spotify) with privacy-first, EU/GDPR-compliant minimal profile persistence.
- **Persistent Profiles & Statistics:** Match history, player profiles, win-loss records, and global/friend leaderboards.
- **Simultaneous Round Play:** Optional fast-paced game modes where all players submit guesses simultaneously under a countdown timer.
- **Additional Game Modes:**
  - Placing songs chronologically on a shared timeline
  - Guessing the song from a short audio clip
  - Guessing the song from progressively revealing hints
- **Social Features:** Friend lists, party chat, and custom room settings.
