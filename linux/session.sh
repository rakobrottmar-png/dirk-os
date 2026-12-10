#!/usr/bin/env bash
# Startet D.I.R.K. als komplette Desktop-Sitzung
APP=/opt/dirk-os; [ -d "$APP" ] || APP="$HOME/dirk-os"
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
export XDG_CURRENT_DESKTOP=DIRK
xsetroot -solid "#04060b" 2>/dev/null
xset s off -dpms 2>/dev/null
# Umgebung an systemd und dbus weitergeben (Ton, Flatpak-Apps, Portale)
command -v dbus-update-activation-environment >/dev/null && dbus-update-activation-environment --systemd DISPLAY XAUTHORITY XDG_CURRENT_DESKTOP PATH 2>/dev/null
openbox &
# Compositor fuer Durchsicht (Szenen aus Wallpaper Engine liegen hinter dem Desktop)
command -v picom >/dev/null && picom --config "$APP/linux/picom.conf" -b 2>/dev/null
# Passwort-Abfragen fuer System-Aktionen (z. B. USB-Stick einbinden, Treiber)
for a in /usr/lib/policykit-1-gnome/polkit-gnome-authentication-agent-1 /usr/libexec/polkit-gnome-authentication-agent-1; do [ -x "$a" ] && { "$a" & break; }; done
# Schluesselbund fuer Apps wie Discord, VS Code, Chromium
command -v gnome-keyring-daemon >/dev/null && eval "$(gnome-keyring-daemon --start --components=secrets,pkcs11 2>/dev/null)" && export GNOME_KEYRING_CONTROL SSH_AUTH_SOCK
# Benachrichtigungen im D.I.R.K.-Stil
command -v dunst >/dev/null && dunst -config "$APP/linux/dunstrc" &
# Tasten: Lautstaerke, Helligkeit, Musik, Bildschirmfoto, Windows-Taste
command -v xbindkeys >/dev/null && xbindkeys -f "$APP/linux/xbindkeysrc"
# Sperren (Ein/Aus-Menue) zeigt den D.I.R.K.-Anmeldebildschirm
command -v light-locker >/dev/null && light-locker --lock-on-suspend &
mkdir -p "$HOME/Bilder/Bildschirmfotos"
# Updates liegen in ~/.local/share/dirk-os/app (siehe updater.js). Die installierte Version in /opt bleibt immer da.
SYS="$APP"; UPD="$HOME/.local/share/dirk-os/app"; FAILS=0
pick() { if [ -f "$UPD/package.json" ] && [ -f "$UPD/main.js" ] && [ ! -f "$UPD/.kaputt" ]; then echo "$UPD"; else echo "$SYS"; fi }
cd "$SYS"
# Stuerzt die Oberflaeche ab, startet sie neu. Beenden ueber das Ein/Aus-Menue.
# Startet ein Update dreimal hintereinander nicht (unter 15 Sekunden), wird es als kaputt markiert: dann laeuft wieder die alte Version.
while true; do
  RUN=$(pick); T0=$(date +%s)
  "$SYS/node_modules/electron/dist/electron" "$RUN" --no-sandbox
  [ -f /tmp/dirk-os-quit ] && { rm -f /tmp/dirk-os-quit; break; }
  if [ "$RUN" = "$UPD" ] && [ $(( $(date +%s) - T0 )) -lt 15 ]; then FAILS=$((FAILS+1)); [ $FAILS -ge 3 ] && { touch "$UPD/.kaputt"; FAILS=0; }; else FAILS=0; fi
  sleep 1
done
pkill -u "$USER" xbindkeys 2>/dev/null
pkill -u "$USER" -x linux-wallpaperengine 2>/dev/null; pkill -u "$USER" -x picom 2>/dev/null
openbox --exit
