# ADR 0007: Server-Side Playlist Loading

## Status
Accepted

## Date
2026-11-11

## Context
The server must keep release years secret until each guess (ADR 0003). If the host's browser fetched the playlist and uploaded it, every release year would already sit in that browser, visible in the developer tools or the network log. Only the host has a Spotify token, so the server cannot read the playlist on its own.

## Decision
When creating a room, the host's browser sends the playlist ID and its current Spotify access token to the server (`host:create`). The server reads the playlist through the Spotify Web API (`GET /playlists/{id}/items`), keeps the tracks and release years in memory, and does not store the token. Clients only receive release years in the reveal after each guess.

## Consequences
### Positive
- No client ever holds a release year before it is revealed.
- Spotify parsing and error handling (expired login, playlists the user can't read) live in one tested place on the server.

### Negative
- The host's access token passes through the server once, so the server must be trusted by the host. Self-hosters run their own server; a public instance must not log request payloads.
- The host's browser still receives each track's Spotify URI to play it, so a determined host could look the song up. This is accepted for a party game: the goal is to keep years out of the protocol, not to stop the host from cheating against their own guests.
