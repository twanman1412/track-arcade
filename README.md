# Track Arcade

A music party game for your Spotify playlists. A big screen plays the songs; everyone takes turns guessing on their phone whether each song came out **before** or **after** the year on screen.

- **Shared-screen mode:** the TV or laptop is the stage and plays the music. Players join by scanning a QR code. No app or Spotify account needed on phones.
- **Fair scoring:** the server keeps release years secret until each guess and checks every answer.
- **Survives real life:** phones that lock or reload rejoin with their score. The host screen can reload too.
- **Runs anywhere:** the same application runs on the computer next to the TV or on a server with an HTTPS domain; only the HTTPS layer differs.

See [how to play](docs/guides/how-to-play.md) for the rules.

## Quick start

You need Docker (with the Compose plugin), a [Spotify app](docs/guides/server-setup.md#1-create-a-spotify-app) and Spotify Premium for the host.

```bash
git clone git@github.com:mosskernel/track-arcade.git
cd track-arcade
cp .env.example .env   # set SPOTIFY_CLIENT_ID
docker compose up -d
```

This starts two containers, `server` and `web`, on one address. Open `http://127.0.0.1:3000` on the computer connected to the TV and choose **Host a game**. Phones join through the QR code. To serve it on a public HTTPS domain, add one more compose file — see the [setup guide](docs/guides/server-setup.md#4-add-https).

Want to try it without Spotify? Set `DEMO_MODE=true` in `.env` to get a built-in demo playlist (no music).

Spotify places limits on apps like this one: the host needs Premium, a Development Mode app allows only a few Spotify accounts, and only playlists you own or collaborate on can be used. The [setup guide](docs/guides/server-setup.md#spotify-limitations) explains these, along with hosting, configuration and development.

## Project layout

A [notch](https://github.com/mosskernel/notch-cli) Workspace of four projects, each with its own Version:

| Path | What it is |
| :--- | :--- |
| `.` | `track-arcade`, the product that operators run. Bundles server and web. |
| `apps/server` | `server`: NestJS server with the game rules, rooms, Socket.IO gateway and Spotify playlist loading, shipped as the `track-arcade-server` image. In production it serves only the API and Socket.IO. Bundles contracts. |
| `apps/web` | `web`: React + Vite web app, the host screen and the phone controller, shipped as the `track-arcade-web` image: Caddy with the built app, which proxies the API and Socket.IO to the server. Bundles contracts, uses server 1. |
| `libs/contracts` | `contracts`: types and events shared by server and web app. |
| `docs/` | [Guides](docs/guides/), [feature specs](docs/specs/), [architecture decisions](docs/adr/) and the [v1 design doc](docs/designs/). |
| `DESIGN.md` | Visual design system. |

To work on it you need Node.js 22 and [notch](https://github.com/mosskernel/notch-cli#installing-a-release) 0.5.0 or later:

```bash
notch run dev-setup   # install dependencies, write .env with DEMO_MODE=true
notch run dev         # server and web app on http://127.0.0.1:3000, with live reload
```

`notch workspace` lists the projects and their targets; `notch run lint`, `notch run build` and `notch run test` are what CI runs. Each project has its own tags (`server@…`, `web@…`, `contracts@…`, and `v…` for the product) and `CHANGELOG.md`; see [AGENTS.md](AGENTS.md#versions).

## Roadmap

See [ROADMAP.md](ROADMAP.md). Next up (v1.1): configurable game settings and game modes, starting with Timeline.

## License

[MIT](LICENSE)
