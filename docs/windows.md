# Installation on Windows

## Requirements

- **Node.js 26** (includes npm) - https://nodejs.org
- **Git** - https://git-scm.com
- **ffmpeg** (stickers, audio conversion) - `winget install ffmpeg`
- **yt-dlp** (optional, for `dl`, `mp3`, `play`) - `winget install yt-dlp`

## Manual installation

1. Open PowerShell in the folder where you want the bot.
2. Clone the repository:
   ```powershell
   git clone https://github.com/ashessalty/Fang.git
   cd Fang
   ```
3. Install the dependencies:
   ```powershell
   npm install
   ```
4. Edit `config.js` and put your number in `owners`.
5. Start it:
   ```powershell
   npm start
   ```
   Scan the QR code with WhatsApp → Linked devices, or set `PAIRING_NUMBER` and use the pairing code.

## Start the bot again

```powershell
cd C:\path\to\Fang
npm start
```

## Keep it running in the background

Windows pauses console programs when the window is minimized, and ffmpeg can pop up console windows. To avoid that, run Fang from Task Scheduler:

1. Open **Task Scheduler** → **Create Task**.
2. **General**: a name, and check *Run whether user is logged on or not*.
3. **Triggers**: *At startup* (or *At log on*).
4. **Actions**: program `node`, arguments `index.js`, and set *Start in* to the Fang folder.
5. **Settings**: uncheck *Stop the task if it runs longer than 3 days*.

This starts Fang automatically when the PC turns on, without a visible window.

## Reset the session (re-link WhatsApp)

If you want to link the bot again, delete the session folder and start it again:

```powershell
Remove-Item -Recurse -Force session
npm start
```

(In `cmd.exe`: `rd /s /q session`)
