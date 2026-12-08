#!/usr/bin/env bash
# Startet D.I.R.K. als komplette Desktop-Sitzung
APP=/opt/dirk-os; [ -d "$APP" ] || APP="$HOME/dirk-os"
xsetroot -solid "#04060b" 2>/dev/null
xset s off -dpms 2>/dev/null
openbox &
# Sperren (Ein/Aus-Menue) zeigt den D.I.R.K.-Anmeldebildschirm
command -v light-locker >/dev/null && light-locker --lock-on-suspend &
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
cd "$APP"
# Stuerzt die Oberflaeche ab, startet sie neu. Beenden ueber das Ein/Aus-Menue.
while true; do
  "$APP/node_modules/electron/dist/electron" "$APP" --no-sandbox
  [ -f /tmp/dirk-os-quit ] && { rm -f /tmp/dirk-os-quit; break; }
  sleep 1
done
openbox --exit
