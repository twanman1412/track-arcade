# Running Track Arcade

Track Arcade is one server process. It serves the web app, the API and the live game connection on a single port. You can run it in two ways:

- **Local play:** on the computer connected to the TV. Phones on the same Wi-Fi join through the computer's network address.
- **Hosted play:** on a server with a public HTTPS domain.

You need **Node.js 22 or newer** and a **Spotify app** (below).

---

## 1. Create a Spotify app

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and click **Create app**.
2. Under **Redirect URIs**, add every address the host screen will be opened on, followed by `/callback`:
   - Local play (release build or `npm start`): `http://127.0.0.1:3000/callback`
   - Development (`npm run dev`): `http://127.0.0.1:4200/callback`
   - Hosted play: `https://arcade.example.com/callback`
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
cp .env.dist .env
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `SPOTIFY_CLIENT_ID` | Yes | Client ID of your Spotify app. |
| `PORT` | No | Port the server listens on. Default `3000`. |
| `PUBLIC_URL` | Hosted only | Public HTTPS address, e.g. `https://arcade.example.com`. Used for the QR code and join link. Leave empty for local play. |
| `DEMO_MODE` | No | `true` adds a built-in 20-song playlist that works without Spotify (no music). Useful for development and testing. |
| `WEB_DIST` | No | Folder with the built web app. Default `dist/apps/web`, relative to the working directory. |
| `LOG_LEVEL` | No | `debug` for more detailed server logs. |

The server reads `.env` from the directory it is started in. Plain environment variables work too.

---

## 3a. Local play from a release

1. Download `track-arcade-<version>.tar.gz` from the [GitHub releases](https://github.com/twanman1412/track-arcade/releases) and unpack it.
2. In the unpacked folder, create `.env` as described above.
3. Start it:

   ```bash
   npm start
   ```

4. The server prints two addresses:

   ```
   Host screen: http://127.0.0.1:3000
   Phones join via http://192.168.1.20:3000
   ```

   Open the **host screen address on the computer connected to the TV**. It has to be `127.0.0.1` so Spotify accepts the login. The QR code in the lobby automatically uses the network address for phones.

If phones can't connect, check that they're on the same Wi-Fi and that the computer's firewall allows incoming connections on the port.

## 3b. Local play from source

```bash
git clone git@github.com:twanman1412/track-arcade.git
cd track-arcade
npm install
cp .env.dist .env   # then fill in SPOTIFY_CLIENT_ID
npm start           # builds everything and starts on PORT
```

## 3c. Hosted play

1. Build a release (`npm run package:release`) or download one, and copy it to your server.
2. Set `PUBLIC_URL=https://your-domain` and `SPOTIFY_CLIENT_ID` in `.env`, and register `https://your-domain/callback` in the Spotify dashboard.
3. Run `npm start` behind a reverse proxy that terminates HTTPS and forwards both normal requests and WebSocket upgrades to `PORT`. For example, with Caddy:

   ```
   arcade.example.com {
       reverse_proxy 127.0.0.1:3000
   }
   ```

   With nginx, forward the `Upgrade` and `Connection` headers so `/socket.io/` works.

Rooms are kept in memory, so restarting the server ends all running games. Run a single instance.

---

## 4. Development

```bash
npm install
cp .env.dist .env    # SPOTIFY_CLIENT_ID, optionally DEMO_MODE=true
npm run dev
```

- Open the host screen at `http://127.0.0.1:4200/host`.
- Phones can join through `http://<your network address>:4200`. Vite forwards API and live-connection traffic to the server on `PORT`.
- Server code reloads on save; the web app hot-reloads.
- With `DEMO_MODE=true` you can play a full game without Spotify. Open phones in separate browser profiles or private windows: each browser keeps one player seat.

Other commands:

| Command | What it does |
| :--- | :--- |
| `npm run validate` | Lint, type-check, test and build everything (same as CI). |
| `npm test` | Unit and integration tests. |
| `npm run build` | Builds the server to `dist/apps/server` and the web app to `dist/apps/web`. |
| `npm run package:release` | Builds a self-contained `track-arcade-<version>.tar.gz`. |

### How it fits together

- `libs/contracts`: the types and events shared by server and web app, and the scoring rule.
- `apps/server`: NestJS. `game/room.ts` holds the game rules; `rooms/` tracks rooms, connections and reconnects; `gateway/` is the socket layer; `spotify/` reads playlists with the host's token.
- `apps/web`: React. `host/` is the TV screen, `player/` the phone controller.

The host's browser sends its Spotify token to the server once, when creating a room. The server reads the playlist with it and keeps the release years to itself until each guess. The token is not stored.
