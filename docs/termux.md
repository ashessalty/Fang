# Termux Installation Guide

## Download Termux

Install Termux from the [Termux GitHub releases](https://github.com/termux/termux-app/releases) or from [F-Droid](https://f-droid.org). Grant it all the permissions it asks for.

> The Termux version from Google Play does not work.

## Install Fang

Copy and paste this into Termux:

```bash
apt update -y && yes | apt upgrade && pkg install -y wget proot-distro && proot-distro install archlinux && wget -O - https://raw.githubusercontent.com/ashessalty/Fang/master/scripts/termux.sh | bash
```

If you get the error **"Arch already installed"**, either delete Termux data and start over, or skip the Arch install step:

```bash
apt update -y && yes | apt upgrade && pkg install -y wget proot-distro && wget -O - https://raw.githubusercontent.com/ashessalty/Fang/master/scripts/termux.sh | bash
```

> Do not minimize Termux while it installs.

## Restart

To start Fang again:

```bash
proot-distro login archlinux -- bash -c "cd fang && bash scripts/update.sh"
```

No auto-start is installed by default. If you want it on every Termux launch, add that command (or `bash scripts/termux-start.sh`, which adds the wake-lock and a cancel countdown) to your shell profile.

## Delete session data

If you want to link the bot again, remove the session and start it:

```bash
proot-distro login archlinux -- bash -c "rm -rf ~/fang/session"
```

Then close and open Termux, or run the restart command above, and it will ask for the number again.

## Bot preferences

Edit `config.js`:

```bash
proot-distro login archlinux -- bash -c "cd fang && nano config.js"
```

Change what you need; save with `Ctrl+O` then `Enter`, and exit nano with `Ctrl+X`.

If you have root (or a version below Android 11), you can also browse Termux files from the Android file explorer at `/data/data/com.termux/files/home/`.

## Keep Termux open

> The bot works as long as Termux is open and connected to the Internet. Allow Termux to run without battery optimizations and enable the WakeLock from the Termux notification.

Android 12 and above have execution limits that can break background apps. That can only be solved with ADB, root or a custom ROM.

## Prevent forced closing (optional)

If Termux closes often, these optional steps help.

With ADB:

```bash
adb shell "/system/bin/device_config set_sync_disabled_for_tests persistent"
adb shell "/system/bin/device_config put activity_manager max_phantom_processes 2147483647"
adb shell settings put global settings_enable_monitor_phantom_procs false
```

With root:

```bash
su -c /system/bin/device_config set_sync_disabled_for_tests persistent
su -c /system/bin/device_config put activity_manager max_phantom_processes 2147483647
su -c setprop persist.sys.fflag.override.settings_enable_monitor_phantom_procs false
```

## Eco-friendly server

You can reuse an old phone to keep the bot running (for example with a solar panel and Tasker to automate it).

You can also run Linux on your phone and use it like a PC: see the [proot Arch documentation](https://github.com/LinuxDroidMaster/Termux-Desktops/blob/main/Documentation/proot/arch_proot.md).
