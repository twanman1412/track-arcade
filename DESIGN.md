---
name: Track Arcade
colors:
  canvas: '#0B0C10'
  surface-1: '#12141A'
  surface-2: '#1B1E26'
  surface-3: '#262B36'
  primary: '#9D4EDD'
  on-primary: '#FFFFFF'
  before: '#9D4EDD'
  after: '#22D3EE'
  correct: '#00E676'
  incorrect: '#FF3366'
  highlight: '#FFB800'
  spotify-green: '#1DB954'
  on-spotify-green: '#0B0C10'
  text-high: '#FFFFFF'
  text-medium: '#A0A6B2'
  text-muted: '#5A606E'
  border-subtle: 'rgba(255, 255, 255, 0.06)'
  border-glass: 'rgba(255, 255, 255, 0.08)'
  border-ghost: 'rgba(255, 255, 255, 0.2)'
typography:
  headline-xl:
    fontFamily: Syne
    fontSize: 56px
    fontWeight: '800'
    lineHeight: 64px
    letterSpacing: -0.03em
  headline-xl-mobile:
    fontFamily: Syne
    fontSize: 36px
    fontWeight: '800'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Syne
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Syne
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Syne
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Syne
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-lg:
    fontFamily: Space Grotesk
    fontSize: 16px
    fontWeight: '700'
    lineHeight: 20px
    letterSpacing: 0.05em
  label-md:
    fontFamily: Space Grotesk
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.04em
  label-sm:
    fontFamily: Space Grotesk
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.06em
  display-year:
    fontFamily: Space Grotesk
    fontSize: 120px
    fontWeight: '700'
    lineHeight: 120px
    letterSpacing: -0.04em
  display-stat:
    fontFamily: Space Grotesk
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 52px
    letterSpacing: -0.02em
  display-stat-mobile:
    fontFamily: Space Grotesk
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 38px
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

# Track Arcade Design System

Track Arcade is a party game: a shared screen (TV or laptop) plays songs from a Spotify playlist, and players on their phones take turns guessing whether each song was released **before** or **after** the current comparison year. The look combines a dark, music-app atmosphere with arcade energy.

The token values in the front matter are the single source of truth. The sections below describe how to use them.

## Brand & Style

- **Dark canvas:** Near-black backgrounds and dark card surfaces, like a stage at night. The host screen is often viewed on a TV across a room, so contrast and size matter more than detail.
- **Neon signals:** Saturated accents carry meaning (before, after, correct, incorrect, winner). They are never decoration only.
- **Frosted glass:** Translucent, blurred panels for the overlays that float above the stage (scoreboard, result banner).
- **Tactile controls:** Large pill-shaped buttons with press feedback. On phones, controls must be easy to hit without looking.

### Spotify brand usage

Track Arcade is not a Spotify product and must not look like one. Spotify Green (`spotify-green`) is used **only** for Spotify-specific elements: the "Log in with Spotify" button and the "Powered by Spotify" attribution. Album artwork is shown unaltered (no cropping into shapes, no overlays on the art itself, no tinting). Follow the [Spotify Design Guidelines](https://developer.spotify.com/documentation/design) for logo and attribution placement.

## Colors

| Token | Value | Use |
| :--- | :--- | :--- |
| `canvas` | `#0B0C10` | Page background. |
| `surface-1` | `#12141A` | Resting cards: song card, player rows, lobby panels. |
| `surface-2` | `#1B1E26` | Hovered cards, modals, input fields. |
| `surface-3` | `#262B36` | Floating controls and score pills. |
| `primary` | `#9D4EDD` | Track Arcade brand color: main actions (Create room, Join, Start game), focus rings, ambient glow. |
| `before` | `#9D4EDD` | The BEFORE answer button and indicators. |
| `after` | `#22D3EE` | The AFTER answer button and indicators. |
| `correct` | `#00E676` | Correct answer feedback, +1 score animation. |
| `incorrect` | `#FF3366` | Wrong answer feedback, errors, disconnected players. |
| `highlight` | `#FFB800` | Comparison year, the active player, the winner. |
| `spotify-green` | `#1DB954` | Spotify login and attribution only (see above). |
| `text-high` | `#FFFFFF` | Headlines and primary text. |
| `text-medium` | `#A0A6B2` | Artist names, secondary text. |
| `text-muted` | `#5A606E` | Disabled text and placeholders only (too low-contrast for content). |

Before and after use two distinct colors (violet and cyan) so they never collide with the correct/incorrect feedback colors. Meaning is never carried by color alone: buttons always carry their text label, and results always carry a "Correct" / "Wrong" word and an icon.

## Typography

- **Headlines (`Syne`):** Screen titles, the room code, the winner announcement, the result banner.
- **Body (`Plus Jakarta Sans`):** Song titles, artist names, playlist names, instructions.
- **Labels & numbers (`Space Grotesk`):** Years, scores, room codes in inputs, button labels (uppercase).
- **`display-year`:** The comparison year on the host screen. It is the most important element on the stage and must be readable from across a room.

Load fonts from Google Fonts with system fallbacks (`system-ui, sans-serif`).

## Layout & Spacing

There are two main surfaces with different priorities.

### Host screen (TV / laptop, landscape)
- Designed for 1280×720 up to 1920×1080, readable from about 3 meters.
- Lobby: room code and QR code dominate, with the joined player list beside them.
- In play: comparison year and the current song card in the center, active player called out above, scoreboard on the side.
- Minimum body text size 18px; no essential information in `label-sm`.

### Phone controller (portrait)
- Single column, max width ~480px, margins `margin-mobile`.
- Actions sit in the bottom thumb zone. The BEFORE / AFTER buttons fill the bottom half of the screen when it is the player's turn.
- Touch targets are at least 48px square.
- When it is not the player's turn, the screen shows whose turn it is and the player's own score, with no active buttons.

### Spacing principles
- Song metadata sits tight under the artwork (`space-xs` to `space-sm`).
- Sections are separated by `space-xl` or more on the host screen.

## Elevation & Depth

1. **Canvas (level 0):** `canvas`.
2. **Ambient glow:** A soft radial gradient (`blur(120px)`) of `primary` at about 15% opacity behind the central stage area.
3. **Resting containers (level 1):** `surface-1` with a 1px `border-subtle` border, no shadow.
4. **Elevated cards (level 2):** `surface-2` with `box-shadow: 0 12px 32px -4px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.12)`.
5. **Glass overlays (level 3):** `background: rgba(18, 20, 26, 0.72)`, `backdrop-filter: blur(16px)`, inner stroke `rgba(255, 255, 255, 0.15)`.
6. **Feedback glows:** Short pulsing shadows tied to an outcome:
   - Correct: `0 0 28px rgba(0, 230, 118, 0.45)`
   - Wrong: `0 0 28px rgba(255, 51, 102, 0.45)`
   - Winner: `0 0 32px rgba(255, 184, 0, 0.5)`

All animation respects `prefers-reduced-motion`: pulses, flips and confetti are replaced by a simple fade.

## Shapes

- **Buttons, badges and chips:** Fully rounded (`rounded.full`).
- **Cards and modals:** `rounded.md` (1.5rem).
- **Album artwork:** Small corner radius only (`rounded.sm`), never masked into circles.

## Components

### Buttons
- **Primary:** `primary` background, `on-primary` text, uppercase `label-lg`. Hover scales to 1.03 with a soft primary glow; press scales to 0.97.
- **Spotify login:** `spotify-green` background, `on-spotify-green` text, Spotify logo per Spotify's guidelines.
- **BEFORE / AFTER duel buttons (phone):** Two large stacked pills. BEFORE has a `before` border and glow; AFTER has an `after` border and glow, both on `surface-1`. Each shows its label and the comparison year (for example "BEFORE 1994"). Press scales to 0.97. After submitting, both disable and the chosen one stays highlighted until the result arrives.
- **Ghost:** Transparent background, 1.5px `border-ghost` border, white text; hover background `rgba(255, 255, 255, 0.08)`.

### Song card (host screen)
- `surface-1` card with `rounded.md`: album artwork, song title (`headline-sm`), artist (`body-md`, `text-medium`).
- While guessing, the release year is replaced by a glowing `?` badge.
- On reveal, the badge flips (3D perspective, about 500ms) to show the release year, followed by the correct/wrong banner and score update.

### Comparison year
- Shown in `display-year` and `highlight` above the song card, labelled "Released before or after…".
- When a turn resolves, the revealed year slides into its place as the new comparison year.

### Scoreboard
- A list of players sorted by score. Each row: nickname, score (`display-stat-mobile` on the host), and a status dot (connected / disconnected in `incorrect`).
- The active player's row has a `highlight` outline.
- Shows the target score ("First to 10").

### Lobby (host screen)
- Room code in `headline-xl`, letter-spaced, plus a QR code that opens the join page with the code pre-filled.
- Join URL in plain text under the QR code for people who can't scan.
- Player list that animates in as players join.
- "Start game" primary button, disabled until at least one player has joined.

### Join form (phone)
- Room code input (`Space Grotesk`, uppercase, auto-filled from the QR link) and nickname input.
- Inputs: `surface-2` pill, placeholder in `text-muted`, focus border 1.5px `primary` with no layout shift.
- Errors (room not found, nickname taken) appear inline under the field in `incorrect`.

### Game over
- Winner name in `headline-xl` with the winner glow and confetti; final scoreboard below.
- Host gets "Play again" (same players, new game) and "New room" actions.

### Connection status
- A small status pill on both screens shows "Reconnecting…" when the socket drops, so players know the game is not frozen.
