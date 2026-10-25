# ADR 0004: React and Vite for Decoupled Web Client

## Status
Accepted

## Date
2026-10-25

## Context
The POC used vanilla HTML, CSS, and DOM manipulation scripts inside an Electron desktop app. To support mobile players joining lobbies as controllers without installing software, and to allow hosts to run the game from standard web browsers on TVs or PCs, the client must be responsive, mobile-friendly, and accessible via the web.

## Decision
We will build `apps/web` as a compiled React application using Vite:
- **Responsive Views:** A dedicated Host Stage View (designed for TVs and desktop screens showing QR code, album artwork, comparison year, and leaderboard) and a Player Controller View (touch-optimized mobile view for submitting answers).
- **Vite Bundling:** Fast HMR during development and optimized static assets for production releases.
- **Decoupled Client Protocol:** The client will only interact with the backend via WebSocket events and REST endpoints, paving the way for future native mobile applications without changing backend contracts.

## Consequences
### Positive
- Component reusability across host and player views.
- Accessible on any mobile browser without app store installation.
- Clean separation between presentation and game state.

### Negative
- Requires a build step (Vite) compared to raw HTML/vanilla JS.
