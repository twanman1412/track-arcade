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
- Authentication: the web client uses standard browser PKCE OAuth to obtain Spotify access tokens, without a client secret.
- Party Play (v1): only the host authenticates with Spotify. The host screen creates a Web Playback SDK device in its browser and plays each song on it, which requires Spotify Premium. Guests answering on their phones need no Spotify account.
- Remote Play (v1.1): all participants will need Spotify Premium, with playback started on each participant's own device when the server signals a new turn.

### Update (November 2026)
v1 ships Party Play only; Remote Play moved to v1.1. Since February 2026 Spotify also requires the owner of a Development Mode app to have Premium, limits new Development Mode apps to 5 users, and only returns playlist contents for playlists the user owns or collaborates on. These limits are documented in the setup guide.

## Consequences
### Positive
- Music is streamed legally and directly from Spotify, with no media hosting or bandwidth costs.
- Party Play guests need no account at all.

### Negative
- The host needs Spotify Premium, and playback only works in desktop browsers.
- Each host's Spotify account must be added to the Spotify app's user list (at most 5 for new Development Mode apps).
- Remote Play will not work for free-tier Spotify users, and remote players on phones will need the Spotify app running to receive playback via Spotify Connect.
