# Running Track Arcade

Track Arcade is one server process. It serves the web app, the API and the live game connection on a single port.

Where it runs is an infrastructure concern: the same application runs on a computer in the living room (phones join over the local network) or on a server with a public domain. The only difference the application sees is whether HTTPS is available, because Spotify login and playback need a secure browser context ([ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)).

You need **Docker** (with the Compose plugin), a **git checkout of this repository** and a **Spotify app** (below). Linux is the supported platform; see the [Mac and Windows note](#mac-and-windows).

```bash
git clone git@github.com:twanman1412/track-arcade.git
cd track-arcade
```

---

## 1. Create a Spotify app

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and click **Create app**.
2. Under **Redirect URIs**, add every address the host screen will be opened on, followed by `/callback`:
   - Running locally (and development): `http://127.0.0.1:3000/callback`
   - With an HTTPS domain: `https://<your-domain>/callback`
3. Under **Which API/SDKs are you planning to use?**, tick **Web API** and **Web Playback SDK**.
4. Save, open **Settings** and copy the **Client ID**. Track Arcade does not need the client secret.

Spotify only accepts plain `http://` redirect addresses on `127.0.0.1` (not `localhost`). Anything else must be `https://`.

### Spotify limitations

These come from Spotify's rules for apps in Development Mode (since February 2026), not from Track Arcade:

- **The owner of the Spotify app needs Spotify Premium**, or the app stops working.
- **A Development Mode app can be used by at most 5 Spotify accounts** (apps created before February 2026 keep their old limit). Add each host's Spotify account under **User Management** in the dashboard. Players on phones don't use Spotify and don't count.
- **The host needs Spotify Premium.** The music plays in the host's browser through the Spotify Web Playback SDK, which requires Premium. It works in desktop browsers, not on phones.
- **Only playlists the host owns or collaborates on can be used.** To play someone else's playlist, open it in Spotify and add its songs to a playlist of your own.
- **Release years come from the album.** A song from a remaster, a compilation or a "greatest hits" album shows that album's year, which can be later than the original release. Pick playlists built from original albums for the fairest game.

---

## 2. Configure

Copy the example file and fill it in:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `SPOTIFY_CLIENT_ID` | Yes | Client ID of your Spotify app. |
| `PUBLIC_URL` | With a domain | The address other devices use to reach the server, e.g. `https://arcade.example.com`. Used for the QR code and join link. When unset, the server uses `http://<detected network address>:<port>`. |
| `PORT` | No | Port the server listens on. Default `3000`. |
| `BIND_ADDRESS` | No | Which interface to listen on. Default is all interfaces. The HTTPS overlay sets it to `127.0.0.1` so the server is reachable only through Caddy. |
| `DEMO_MODE` | No | `true` adds a built-in playlist that works without Spotify (no music). Useful for development and testing. |
| `LOG_LEVEL` | No | `debug` for more detailed server logs. |

The application has no notion of "local" or "hosted": `PUBLIC_URL` is the one join-address setting, and `BIND_ADDRESS` is a plain networking setting.

---

## 3. Run the app

```bash
docker compose up -d
```

This builds the image from your checkout and runs the application with host networking, so it detects the machine's real network address. The server prints two addresses:

```
Host screen: http://127.0.0.1:3000
Phones join via http://192.168.1.20:3000
```

Open the **host screen address on the computer connected to the TV** and choose **Host a game**. It has to be `127.0.0.1` so Spotify accepts the login. The QR code in the lobby automatically uses the network address for phones.

If phones can't connect, check that they're on the same Wi-Fi and that the computer's firewall allows incoming connections on the port.

Rooms are kept in memory, so restarting the server ends all running games. Run a single instance.

---

## 4. Add HTTPS

To serve the game on a public domain, add the HTTPS overlay. It runs Caddy, which obtains certificates for the domain in `PUBLIC_URL` and sets `BIND_ADDRESS=127.0.0.1` so the application is reachable only through Caddy.

1. Point your domain's DNS at the server and set `PUBLIC_URL=https://<your-domain>` in `.env`.
2. Register `https://<your-domain>/callback` in the Spotify dashboard.
3. Start both layers:

   ```bash
   docker compose -f compose.yaml -f compose.https.yaml up -d
   ```

An HTTPS domain is required for Remote mode (v1.1), because every player's own device then plays music and so needs a secure context.

---

## 5. Update

Track the `master` branch and rebuild:

```bash
git pull
docker compose up -d --build
```

Add `-f compose.yaml -f compose.https.yaml` when you run the HTTPS overlay. A release is a git tag plus release notes; there is no image to download. Every update restarts the server, which ends all running games.

---

## Mac and Windows

Linux is the supported platform. On Mac and Windows, Docker Desktop's host networking is unreliable, so the server may not detect the machine's network address. Set `PUBLIC_URL` by hand to an address phones can reach. This is documented but untested.

---

## 6. Development

```bash
make dev-setup   # npm ci, then writes .env from .env.example with DEMO_MODE=true
make dev
```

- The NestJS server runs Vite as middleware, so the web app, API and sockets share one origin on `PORT` (3000), the same as in production ([ADR 0010](../adr/0010-single-origin-development-server.md)). Server code reloads on save; the web app hot-reloads.
- Open the host screen at `http://127.0.0.1:3000/host`.
- Phones can join through `http://<your network address>:3000`.
- With `DEMO_MODE=true` you can play a full game without Spotify. Open phones in separate browser profiles or private windows: each browser keeps one player seat.
- `npm run prod` builds the Docker image locally and runs it with your `.env`, so you can check the artifact that ships with one command.

Other commands:

| Command | What it does |
| :--- | :--- |
| `make lint` | Lint, type-check and check formatting (Prettier). |
| `make format` | Format everything with Prettier. |
| `make test` | Unit and integration tests. |
| `make build` | Builds the server to `dist/apps/server` and the web app to `dist/apps/web`. |

CI runs `make lint`, `make test` and `make build`. `make help` lists every target.

### How it fits together

- `libs/contracts`: the types and events shared by server and web app, and the scoring rule.
- `apps/server`: NestJS. `game/room.ts` holds the game rules; `rooms/` tracks rooms, connections and reconnects; `gateway/` is the socket layer; `spotify/` reads playlists with the host's token.
- `apps/web`: React. `host/` is the TV screen, `player/` the phone controller.

The host's browser sends its Spotify token to the server once, when creating a room. The server reads the playlist with it and keeps the release years to itself until each guess. The token is not stored.
