# ADR 0003: Authoritative Server with NestJS and WebSockets

## Status
Accepted

## Date
2026-10-25

## Context
In the POC (v0), game logic and scores were evaluated directly in the Electron renderer using `localStorage`. For multiplayer play (Party and Remote modes), clients cannot be trusted to self-report scores or hold unreleased track release years without enabling cheating. In addition, real-time coordination (buzzing, turns, score updates) requires low-latency bidirectional communication.

## Decision
We will use NestJS for `apps/server` with `@nestjs/platform-socket.io` for WebSocket transport. The server will act as the authoritative source of truth:
- Room lifecycle (creation, join codes, player lists) is managed entirely on the server.
- The server stores the playlist track list and conceals track release years until the active player submits their answer.
- The server validates answers, calculates scores, advances turns, and broadcasts state snapshots to connected clients.

## Consequences
### Positive
- Prevents client-side manipulation of game rules, track dates, or scores.
- Low-latency real-time synchronization across desktop and mobile screens.
- Clean modular structure supported by NestJS dependency injection and gateways.

### Negative
- Requires maintaining active WebSocket connections and handling mobile disconnect/reconnect states.
- Server must hold in-memory state and implement pruning for abandoned rooms.
