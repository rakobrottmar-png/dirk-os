#!/usr/bin/env bash
# D.I.R.K. auf Ubuntu installieren. Ausfuehren im Ordner dirk-os:  bash linux/install.sh
set -e
APP="$HOME/dirk-os"
echo "== D.I.R.K. wird eingerichtet =="

# 1. Grundprogramme: Fensterverwaltung, Node.js, Python, Browser
sudo apt update
sudo apt install -y openbox xorg nodejs npm git python3 python3-pip firefox flatpak curl
# 2. Obsidian fuer den Vault
sudo flatpak remote-add --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
sudo flatpak install -y flathub md.obsidian.Obsidian || true
# 3. Claude Code (offizielles Installationsskript von Anthropic)
command -v claude >/dev/null || curl -fsSL https://claude.ai/install.sh | bash

# 4. D.I.R.K. kopieren und Electron installieren
if [ "$(pwd)" != "$APP" ]; then mkdir -p "$APP"; cp -r ./* "$APP/"; fi
cd "$APP" && npm install --no-audit --no-fund
chmod +x "$APP/linux/session.sh" "$APP/bin/dirkctl" "$APP/bin/dirkctl.js"
sudo ln -sf "$APP/bin/dirkctl" /usr/local/bin/dirkctl

# 5. Als eigene Sitzung im Anmeldebildschirm eintragen
sudo tee /usr/share/xsessions/dirk-os.desktop >/dev/null <<DESK
[Desktop Entry]
Name=D.I.R.K.
Comment=Alles in einem Gespraech
Exec=$APP/linux/session.sh
Type=Application
DESK

echo
echo "Fertig. Abmelden, im Anmeldebildschirm unten rechts auf das Zahnrad klicken und 'D.I.R.K.' waehlen."
echo "Der Vault gehoert nach: $HOME/Business D.I.R.K"
