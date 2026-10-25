# ADR 0006: Spotify Web Playback SDK & Premium Requirement for Remote Play

## Status
Accepted

## Date
2026-10-25

## Context
Track Arcade relies on music playback from user-selected Spotify playlists. In Party Play, music is played on a single host device (such as a TV, PC, or sound system). In Remote Play, players connect from separate physical locations and need to hear the audio synchronized with their turns.
The Spotify Web Playback SDK and Spotify Connect API enforce strict platform constraints:
1. They require an active Spotify Premium subscription.
2. Web Playback SDK is officially supported on desktop web browsers, while mobile devices generally rely on Spotify Connect targeting a running Spotify client app.

## Decision
- Authentication: The web client will use standard browser PKCE OAuth to obtain Spotify access tokens without exposing client secrets or proxying credentials through the backend.
- Party Play: Only the host is required to authenticate with Spotify and have an active Spotify account. Guests submitting answers from mobile controllers do not require Spotify.
- Remote Play: All participants are explicitly required to have Spotify Premium. The client application will initialize the Spotify Web Playback SDK (or detect an active Spotify Connect device) and trigger playback concurrently when the server signals a new turn.

## Consequences
### Positive
- Music is streamed completely legally and directly from Spotify servers without any custom media hosting or backend bandwidth costs.
- High-fidelity synchronized playback across remote participants.

### Negative
- Remote Play cannot be played by free-tier Spotify users.
- Remote players on mobile devices must have the Spotify native app running in the background to receive playback commands via Spotify Connect.
