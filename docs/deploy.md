# Deploying Fang

Fang is a long-running Node process. Any host that runs a `Dockerfile` or `npm start` with **Node 26** works. On headless hosts you link WhatsApp through the web panel (`--server`, listens on `$PORT`).

Two directories are worth keeping across restarts:

| Path | Contents |
|---|---|
| `session/` | the WhatsApp session (credentials, Signal keys) |
| `data/db.json` | chat settings, users, warnings, reminders... |

If the platform has no persistent disk, both are lost on every deploy/restart and you have to re-link the device from the panel. The escape hatch is `FANG_SESSION_ID`: put a session ID (the pair site messages it to the linked number) in the platform's secrets and a fresh install connects with it on boot — no QR scan, no panel visit.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | web panel port (set automatically by most platforms) |
| `WEB_PASSWORD` | panel password. Without it, one is generated into `data/panel-password.txt` and logged |
| `PAIRING_NUMBER` | link with a phone number instead of scanning the QR |
| `SESSION_DIR` | where the session lives (e.g. `/data/session`) |
| `DATA_FILE` | database path (e.g. `/data/db.json`) |
| `SUBBOTS_DIR` | sub-bot sessions (e.g. `/data/sessions`) |
| `AI_API_KEY` | for `ai` / `autoai` |
| `PROXY_URL` | proxy for the WhatsApp connection and every request |
| `FANG_SESSION_ID` | session ID imported on first boot when no session exists yet (pair site, or the WhatsApp message it sends you) |
| `FANG_SESSION_KEY` | decryption key for encrypted (`FANG1E.`) session IDs — the site's `SITE_KEY` |
| `SITE_PORT` | serves the pair site on this port (same as the `--site` flag) |
| `SITE_KEY` | encrypts every session ID the pair site issues |

Most platforms run the Docker image, which already includes `ffmpeg` and `imagemagick`. Add `yt-dlp` yourself if you want `dl` / `mp3` / `play`.

## Docker (works everywhere)

```bash
docker build -t fang .
docker run -d --name fang -p 3000:3000 \
  -e WEB_PASSWORD=change-me \
  -v fang_data:/data \
  -e SESSION_DIR=/data/session -e DATA_FILE=/data/db.json -e SUBBOTS_DIR=/data/sessions \
  fang
```

Then open `http://localhost:3000` and scan the QR (or set `PAIRING_NUMBER`).

## Heroku

`Procfile` (`web: node . --server`) and `app.json` are ready:

```bash
heroku create
heroku config:set WEB_PASSWORD=change-me
git push heroku master
heroku open
```

Heroku's disk is ephemeral: each dyno restart (at least daily) loses the session, so re-link from the panel. Set `PAIRING_NUMBER` to link without a QR.

## Render

`render.yaml` defines a Docker web service. Use the deploy button in the README or import the blueprint. Set `WEB_PASSWORD` in the dashboard. On paid plans a disk can keep the session: uncomment the `disk` block and the `SESSION_DIR` / `DATA_FILE` variables in `render.yaml`. The free plan spins down when idle and loses the session on deploy.

## Railway

`railway.toml` builds the Docker image; Railway injects `PORT`.

1. Create the project from the repo.
2. Add a volume mounted at `/data`.
3. Variables: `WEB_PASSWORD`, `SESSION_DIR=/data/session`, `DATA_FILE=/data/db.json`, `SUBBOTS_DIR=/data/sessions`.

## Fly.io

`fly.toml` is included:

```bash
fly launch            # first time (keeps the existing fly.toml)
fly volumes create fang_data --size 3
# uncomment [mounts] and SESSION_DIR/DATA_FILE in fly.toml
fly secrets set WEB_PASSWORD=change-me
fly deploy
fly logs
```

## DigitalOcean App Platform

`.do/app.yaml` is an App Platform spec:

```bash
doctl apps create --spec .do/app.yaml
```

App Platform storage is ephemeral: re-link the device after a deploy. Set `WEB_PASSWORD` in the dashboard.

## Koyeb, Replit, Glitch

The README has buttons for these. Koyeb builds the Dockerfile directly (recommended). Replit uses `replit.nix`; Glitch runs plain Node. Check that the platform offers Node 26 - otherwise use a Docker-based host.

## Panels (Pterodactyl, Pelican and similar)

1. Create a server with a Node 26 egg (or import the Docker image), allocate a port and set `PORT` to it.
2. Upload the repo (or `git clone` it in the console) and run `npm install`.
3. Start command: `node . --server` (or `npm start` if the panel sets `--server`).
4. Set `WEB_PASSWORD` in the startup variables if the panel exposes them.

Panels keep the files on disk, so the session survives restarts. `ffmpeg` / `yt-dlp` must exist on the host for the media commands.

## VPS / bare metal

A VPS keeps everything on disk, so the session survives restarts - the best option for a bot that must stay linked.

Requirements: Node 26 (nvm or NodeSource), git, and `ffmpeg` for media commands (`yt-dlp` too for `dl` / `mp3` / `play`). See [linux.md](linux.md), [windows.md](windows.md) and [termux.md](termux.md).

### With Docker Compose (recommended)

`docker-compose.yml` is included:

```bash
git clone https://github.com/ashessalty/Fang.git && cd Fang
echo "WEB_PASSWORD=change-me" > .env
docker compose up -d --build
ssh -L 3000:localhost:3000 user@your-vps   # then open http://localhost:3000
```

The session and database live in the `fang_data` volume. `docker compose logs -f` shows the panel password if you did not set one.

### With Node directly

```bash
git clone https://github.com/ashessalty/Fang.git /opt/fang && cd /opt/fang
npm install
# edit config.js (owners), then link the device once:
node index.js --server    # Ctrl+C when linked / or set PAIRING_NUMBER
```

Keep it running with systemd (survives reboots):

```ini
# /etc/systemd/system/fang.service
[Unit]
Description=Fang WhatsApp bot
After=network-online.target

[Service]
Type=simple
User=fang
WorkingDirectory=/opt/fang
ExecStart=/usr/bin/node index.js --server
Restart=always
RestartSec=10
Environment=WEB_PASSWORD=change-me

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now fang
```

Quick alternatives: `bash scripts/alive.sh --server` inside `tmux`/`screen`, or `nohup bash scripts/alive.sh --server &`.

### Security

The panel can link a WhatsApp device, so do not expose port 3000 to the internet without protection:

- keep it on localhost and use an SSH tunnel (both examples above), or
- put it behind a TLS reverse proxy (nginx/Caddy) with an extra auth layer, and open the firewall only for 443.

Back up `session/` and `data/db.json` (they are equivalent to your WhatsApp login). `.backup` also sends the database to you from the bot.
