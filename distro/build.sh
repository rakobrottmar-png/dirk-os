#!/bin/sh
# Baut die D.I.R.K. ISO (Debian-Basis). Braucht Debian + live-build, als root.
set -e
cd "$(dirname "$0")"; ROOT=$(cd .. && pwd); W=${BUILD_DIR:-/tmp/dirk-build}
rm -rf "$W"; mkdir -p "$W" && cd "$W"
lb config \
  --distribution bookworm --archive-areas "main contrib non-free non-free-firmware" \
  --debian-installer live --debian-installer-gui false \
  --iso-application "D.I.R.K." --iso-volume "DIRK_OS" --iso-publisher "D.I.R.K." \
  --image-name dirk-os \
  --bootappend-live "boot=live components quiet splash locales=de_DE.UTF-8 keyboard-layouts=de username=jakob user-fullname=Jakob hostname=dirk"
cp "$ROOT/distro/lists/"* config/package-lists/
cp -r "$ROOT/distro/includes/." config/includes.chroot/
mkdir -p config/includes.chroot/opt/dirk-os
# Alle Programmteile von D.I.R.K. (fehlt hier eine Datei, startet das System nicht)
cp -r "$ROOT/main.js" "$ROOT/preload.js" "$ROOT/package.json" "$ROOT/system.js" "$ROOT/ctl.js" "$ROOT/ctl-path.js" "$ROOT/downloads.js" "$ROOT/share.js" "$ROOT/updater.js" "$ROOT/wallengine.js" "$ROOT/linux-look.js" "$ROOT/renderer" "$ROOT/linux" "$ROOT/bin" config/includes.chroot/opt/dirk-os/
cp "$ROOT/distro/lists/dirk.list.chroot" config/includes.chroot/opt/dirk-os/linux/pakete.list
cp "$ROOT/distro/hooks/"* config/hooks/normal/
chmod +x config/hooks/normal/*
lb build
ls -la "$W"/*.iso
