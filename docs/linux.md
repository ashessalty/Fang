# Installation on Linux

## Requirements

- **Node.js 26** (the distro package may be older; use [NodeSource](https://github.com/nodesource/distributions) or `nvm` if `node -v` is below 26)
- Git, ffmpeg, ImageMagick, python3
- yt-dlp (optional, for `dl`, `mp3`, `play`)

## Install the dependencies

Open a terminal and paste the commands for your distro.

**Debian and derivatives**

```bash
sudo apt install wget curl nodejs nano npm git ffmpeg python3 imagemagick -y
```

**Arch and derivatives**

```bash
sudo pacman -Syu wget curl nodejs nano npm git ffmpeg python imagemagick --noconfirm
```

**Fedora**

```bash
sudo dnf install -y wget curl nodejs nano npm git ffmpeg python3 imagemagick
```

## Clone and start

```bash
git clone https://github.com/ashessalty/Fang.git fang && cd fang && npm install && npm start
```

After that it asks for the number to sign in (or shows the QR code).

## Restart

```bash
cd fang && npm start
```

## Shortcut

`bash scripts/linux.sh` does the distro detection, dependency install, clone and start in one go.

If you want it to keep running in the background, `bash scripts/alive.sh` restarts Fang whenever it exits unexpectedly.
