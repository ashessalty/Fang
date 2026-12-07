#!/bin/bash
# Installs and starts Fang inside Arch Linux (via proot-distro on Termux).
# Termux side: pkg install proot-distro && proot-distro install archlinux
# Usage: bash scripts/termux.sh

proot-distro login archlinux -- bash -c '
  set -e
  pacman -Syu --noconfirm --disable-download-timeout
  pacman -S --noconfirm --disable-download-timeout --needed \
    gcc make wget curl git ffmpeg imagemagick python python-pip nodejs npm
  if [ -d fang ]; then
    cd fang && git pull --ff-only
  else
    git clone https://github.com/ashessalty/Fang.git fang && cd fang
  fi
  npm install
  npm start
'
