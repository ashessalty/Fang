# Installation on macOS

## Requirements

- **Node.js 26** - `brew install node` (or nvm / volta if you need to pin the version)
- **Git** - `brew install git` (or the Xcode command line tools: `xcode-select --install`)
- **ffmpeg** (stickers, audio conversion) - `brew install ffmpeg`
- **yt-dlp** (optional, for `dl`, `mp3`, `play`) - `brew install yt-dlp`

## Manual installation

1. Open Terminal in the folder where you want the bot.
2. Clone the repository:
   ```bash
   git clone https://github.com/ashessalty/Fang.git
   cd Fang
   ```
3. Install the dependencies:
   ```bash
   npm install
   ```
4. Edit `config.js` and put your number in `owners`.
5. Start it:
   ```bash
   npm start
   ```
   Scan the QR code with WhatsApp → Linked devices, or set `PAIRING_NUMBER` and use the pairing code.

## Start the bot again

```bash
cd ~/Fang
npm start
```

## Keep it running in the background

Quick options: `tmux` / `screen`, or `nohup npm start > fang.log 2>&1 &`.

To start it at login and restart it when it dies, use launchd. Save this as `~/Library/LaunchAgents/com.fang.bot.plist` (adjust the paths - on Apple silicon Homebrew lives in `/opt/homebrew`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.fang.bot</string>
  <key>ProgramArguments</key>
  <array>
    <string>/opt/homebrew/bin/node</string>
    <string>index.js</string>
    <string>--server</string>
  </array>
  <key>WorkingDirectory</key><string>/Users/YOU/Fang</string>
  <key>KeepAlive</key><true/>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>/tmp/fang.log</string>
  <key>StandardErrorPath</key><string>/tmp/fang.err.log</string>
</dict>
</plist>
```

```bash
launchctl load -w ~/Library/LaunchAgents/com.fang.bot.plist
launchctl list | grep fang      # check it is running
```

## Keep the Mac awake

macOS sleeps when idle, which disconnects the bot. Either change *System Settings → Energy* (or *Battery*) or run it under `caffeinate`:

```bash
caffeinate -s npm start
```

## Reset the session (re-link WhatsApp)

```bash
rm -rf session
npm start
```

## Docker instead

Docker Desktop for Mac also works: see [deploy.md](deploy.md) (`docker compose up -d --build`).
