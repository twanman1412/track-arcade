# Running Track Arcade

Track Arcade runs as two containers on one address ([ADR 0014](../adr/0014-separate-server-and-web-images-on-one-origin.md)):

- **server** (`track-arcade-server`): the NestJS server, with the API and the live game connection (Socket.IO). It listens on `127.0.0.1:${SERVER_PORT}` (3001), so only the web container reaches it.
- **web** (`track-arcade-web`): Caddy with the built web app. It listens on `PORT` (3000), hands out the built files, answers any other page path (`/host`, `/join/ABCD`) with the web app, and passes `/api/*` and `/socket.io/*` on to the server.

The host screen and phones open `http://<machine address>:3000`, and never see the server's own port. Because each part has its own container, an update that changes only the web app restarts only the web container, and the Rooms on the server keep running.

Where it runs is an infrastructure concern: the same application runs on a computer in the living room (phones join over the local network) or on a server with a public domain. The only difference the application sees is whether HTTPS is available, because Spotify login and playback need a secure browser context.

You need **Docker** (with the Compose plugin), a **git checkout of this repository** and a **Spotify app** (below). Linux is the supported platform; see the [Mac and Windows note](#mac-and-windows).

```bash
git clone git@github.com:mosskernel/track-arcade.git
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
| `PUBLIC_URL` | With a domain | The address other devices use to reach Track Arcade, e.g. `https://arcade.example.com`. Used for the QR code and join link. When unset, the server uses `http://<detected network address>:<PORT>`. With the HTTPS overlay, the web container serves this address. |
| `PORT` | No | The public port, the one the host screen and phones open. With Docker Compose the web container listens on it; in development the server does. The join address uses it. Default `3000`. |
| `SERVER_PORT` | No | The port the server listens on. Docker Compose uses `3001` when it is empty, and the web container passes `/api` and `/socket.io` on to it. In development, empty means `PORT`. |
| `BIND_ADDRESS` | No | Which interface the server listens on. Default is all interfaces. Docker Compose always sets it to `127.0.0.1`, so the server is reachable only through the web container. |
| `DEMO_MODE` | No | `true` adds a built-in playlist that works without Spotify (no music). Useful for development and testing. |
| `LOG_LEVEL` | No | `debug` for more detailed server logs. |

The application has no notion of "local" or "hosted": `PUBLIC_URL` is the one join-address setting, and `PORT`, `SERVER_PORT` and `BIND_ADDRESS` are plain networking settings.

---

## 3. Run the app

```bash
docker compose up -d
```

This builds both images from your checkout (`track-arcade-server:local` and `track-arcade-web:local`) and starts the `server` and `web` containers with host networking, so the server detects the machine's real network address and the web container reaches the server on `127.0.0.1`. The server prints two addresses:

```
Host screen: http://127.0.0.1:3000
Phones join via http://192.168.1.20:3000
```

Open the **host screen address on the computer connected to the TV** and choose **Host a game**. It has to be `127.0.0.1` so Spotify accepts the login. The QR code in the lobby automatically uses the network address for phones.

If phones can't connect, check that they're on the same Wi-Fi and that the computer's firewall allows incoming connections on `PORT`. Only `PORT` needs to be open: the server's own port (`SERVER_PORT`) listens on `127.0.0.1` only.

Rooms are kept in memory, so restarting the `server` container ends every Room. Restarting `web` does not: phones and the host screen reconnect on their own. Run a single instance.

---

## 4. Add HTTPS

To serve the game on a public domain, add the HTTPS overlay. It adds no container: it makes Caddy in the web container serve `PUBLIC_URL` on ports 80 and 443 instead of plain HTTP on `PORT`, and obtain the certificate for that domain. The certificates are kept in the `caddy_data` and `caddy_config` volumes, so they survive rebuilds.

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
docker compose up -d --build --remove-orphans
```

Add `-f compose.yaml -f compose.https.yaml` when you run the HTTPS overlay. `--remove-orphans` removes containers of services that no longer exist: the first time you update from a version with a single `app` container (and the overlay's separate `caddy` container), it removes those, so they don't hold on to the ports.

**Once, when you upgrade an HTTPS install from a version with a separate `caddy` container:** that container ran Caddy as root, so the certificates and keys in the `caddy_data` and `caddy_config` volumes belong to root and only root can read them. The web container runs Caddy as the unprivileged `caddy` user (uid and gid 1001), so without this step it can't read them, exits with `permission denied` and restarts over and over. Hand the volumes to that user after `git pull` and before you start the new containers:

```bash
git pull
docker run --rm -v track-arcade_caddy_data:/data -v track-arcade_caddy_config:/config alpine chown -R 1001:1001 /data /config
docker compose -f compose.yaml -f compose.https.yaml up -d --build --remove-orphans
```

The volume names start with the Compose project name, `track-arcade` when the checkout is in a folder of that name; `docker volume ls` shows yours. Plain HTTP installs and new HTTPS installs skip this step.

A release of the app is a `v<version>` git tag plus release notes (the `server@`, `web@` and `contracts@` tags version its parts); there is no image to download. Each image is built only from its own project and `contracts`, so Compose recreates only the containers whose part changed. A release that changes only the web app (`web@…`) recreates `web` and leaves `server` running, so Rooms in progress carry on and phones reconnect. A release that changes the server restarts `server`, which ends every Room.

---

## Mac and Windows

Linux is the supported platform. On Mac and Windows, Docker Desktop's host networking is unreliable, so the server may not detect the machine's network address. Set `PUBLIC_URL` by hand to an address phones can reach. This is documented but untested.

---

## 6. Development

You need Node.js 22 and [notch](https://github.com/mosskernel/notch-cli#installing-a-release) 0.5.0 or later.

```bash
notch run dev-setup   # npm ci, then writes .env from .env.example with DEMO_MODE=true
notch run dev
```

- The NestJS server runs Vite as middleware, so the web app, API and sockets share one origin on `PORT` (3000), the same origin as in production ([ADR 0010](../adr/0010-single-origin-development-server.md)). Caddy is not involved, and with `SERVER_PORT` empty the server listens on `PORT` itself. Server code reloads on save; the web app hot-reloads.
- Open the host screen at `http://127.0.0.1:3000/host`.
- Phones can join through `http://<your network address>:3000`.
- With `DEMO_MODE=true` you can play a full game without Spotify. Open phones in separate browser profiles or private windows: each browser keeps one player seat.
- `notch run prod` builds both images and runs them with your `.env` (`docker compose up --build`), so you can check what ships with one command.

Every command is a notch target. Run `dev-setup` in the root of the checkout, and the others from anywhere in it:

| Command | What it does |
| :--- | :--- |
| `notch run lint` | Lint, type-check and check formatting (Prettier). |
| `notch run format` | Format everything with Prettier. |
| `notch run test` | Unit and integration tests of every project. |
| `notch run build` | Builds the server to `dist/apps/server` and the web app to `dist/apps/web`. |
| `notch run clean` | Removes build output, coverage and tool caches. |
| `notch run web/test` | One project's target (`server`, `web` or `contracts`). Inside a project's folder, `notch run test -- -t Room` passes the arguments to Jest. |
| `notch run prod` | Builds both images and runs them with your `.env`. |
| `notch run server/image` | Builds the server's image, tagged with its Version (`track-arcade-server:<version>`). |
| `notch run web/image` | Builds the web app's image, tagged with its Version (`track-arcade-web:<version>`). |

Add `-j auto` to run independent targets at the same time. The projects' `build`, `test` and `lint` are skipped while nothing they read has changed; `--force` runs them anyway.

CI runs `notch run lint`, `notch run build` and `notch run test` (with `-j auto --force`), then starts both images with Docker Compose and runs `scripts/smoke-test.sh` against them. `notch workspace` lists every project and target.

### How it fits together

The repository is a notch Workspace of four projects, each with its own Version, tags and `CHANGELOG.md`: `track-arcade` (the root, the app you run), which bundles `server` and `web`, which both bundle `contracts`.

- `libs/contracts`: the types and events shared by server and web app, and the scoring rule.
- `apps/server`: NestJS, shipped as the `track-arcade-server` image. `game/room.ts` holds the game rules; `rooms/` tracks rooms, connections and reconnects; `gateway/` is the socket layer; `spotify/` reads playlists with the host's token. In production it serves only the API and Socket.IO.
- `apps/web`: React, shipped as the `track-arcade-web` image: Caddy with the built web app (`apps/web/Caddyfile`). `host/` is the TV screen, `player/` the phone controller.

The host's browser sends its Spotify token to the server once, when creating a room. The server reads the playlist with it and keeps the release years to itself until each guess. The token is not stored.
