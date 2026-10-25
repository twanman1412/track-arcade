# ADR 0005: Ephemeral Room Nicknames for v1

## Status
Accepted

## Date
2026-10-25

## Context
The v1 roadmap initially proposed "user authentication and profiles." Full user registration and persistent profiles involve managing personal data, passwords, database infrastructure, and complying with stringent European Union data privacy regulations (GDPR). In party gaming scenarios (like Jackbox or Kahoot), requiring guests to create or authenticate accounts before playing creates high friction and hurts the user experience.

## Decision
For v1, we will defer persistent database-backed user accounts and third-party social logins (Google, Apple, GitHub) to v2. 
- In v1, players join an active room by providing a room code and a unique nickname scoped to that room.
- Game scores and player identities are ephemeral and terminate when the room session ends.
- The host provides Spotify OAuth purely for playlist and music playback access.

## Consequences
### Positive
- Zero friction for party guests joining on mobile phones.
- No database or personal data storage, eliminating GDPR liability and compliance overhead for v1.
- Significantly simplifies server infrastructure and accelerates delivery.

### Negative
- Player statistics, lifetime leaderboards, and historical match logs are not persisted across games.
