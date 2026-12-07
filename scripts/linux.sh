#!/bin/bash
# Automatic Fang installation on Linux.
# Detects the distro (Debian/Arch/Fedora), installs the dependencies with
# its package manager, then clones the repository and starts the bot.
# Usage: bash scripts/linux.sh
set -e

if command -v apt >/dev/null 2>&1; then
  echo "######### Debian-based: installing dependencies..."
  sudo apt update
  sudo apt install -y wget curl nodejs nano npm git ffmpeg python3 imagemagick
elif command -v pacman >/dev/null 2>&1; then
  echo "######### Arch-based: installing dependencies..."
  sudo pacman -Syu --noconfirm wget curl nodejs nano npm git ffmpeg python imagemagick
elif command -v dnf >/dev/null 2>&1; then
  echo "######### Fedora: installing dependencies..."
  sudo dnf install -y wget curl nodejs nano npm git ffmpeg python3 imagemagick
else
  echo "######### Unrecognized distro. Install manually: wget curl nodejs nano npm git ffmpeg python3 imagemagick"
  exit 1
fi

if [ -d fang ]; then
  cd fang && git pull --ff-only
else
  git clone https://github.com/ashessalty/Fang.git fang && cd fang
fi
npm install && npm start
