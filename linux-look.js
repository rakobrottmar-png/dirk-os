// D.I.R.K. 1.12: Aussehen der App-Fenster und Installieren per Klick (nur Linux).
// Laeuft bei jedem Start von D.I.R.K. und schreibt nur Dateien im eigenen Benutzerordner.
// Dateien, die der Nutzer selbst angepasst hat (ohne D.I.R.K.-Markierung), bleiben unangetastet.
const fs = require('fs'), path = require('path'), os = require('os')
const { execFile } = require('child_process')

const MARK = 'D.I.R.K. 1.12'
const H = os.homedir()

// Schreibt eine Datei, wenn sie fehlt oder von D.I.R.K. stammt (Markierung). Gibt true zurueck, wenn geschrieben.
function put (file, text) {
  try {
    if (fs.existsSync(file)) { const old = fs.readFileSync(file, 'utf8'); if (!old.includes('D.I.R.K.') || old === text) return false }
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return true
  } catch { return false }
}

// Fensterrahmen (Openbox): dunkel, flach, Ton-Akzent wie die Oberflaeche
const THEMERC = `# ${MARK}: Fensterrahmen
border.width: 1
padding.width: 8
padding.height: 6
window.handle.width: 0
window.client.padding.width: 0
window.client.padding.height: 0
window.active.border.color: #3a3935
window.inactive.border.color: #2a2927
window.active.title.bg: flat solid
window.active.title.bg.color: #262523
window.inactive.title.bg: flat solid
window.inactive.title.bg.color: #1d1c1a
window.active.label.bg: parentrelative
window.inactive.label.bg: parentrelative
window.active.label.text.color: #f1efe7
window.inactive.label.text.color: #8a877e
window.label.text.justify: center
window.active.button.unpressed.bg: parentrelative
window.active.button.unpressed.image.color: #d8d6cc
window.active.button.hover.bg: flat solid
window.active.button.hover.bg.color: #3a3935
window.active.button.hover.image.color: #ffffff
window.active.button.pressed.bg: flat solid
window.active.button.pressed.bg.color: #d97757
window.active.button.pressed.image.color: #ffffff
window.active.button.disabled.bg: parentrelative
window.active.button.disabled.image.color: #55534d
window.active.button.toggled.bg: parentrelative
window.active.button.toggled.image.color: #d97757
window.inactive.button.unpressed.bg: parentrelative
window.inactive.button.unpressed.image.color: #6b6962
window.inactive.button.hover.bg: flat solid
window.inactive.button.hover.bg.color: #2a2927
window.inactive.button.hover.image.color: #d8d6cc
window.inactive.button.pressed.bg: flat solid
window.inactive.button.pressed.bg.color: #d97757
window.inactive.button.disabled.bg: parentrelative
window.inactive.button.disabled.image.color: #3a3935
window.inactive.button.toggled.bg: parentrelative
window.inactive.button.toggled.image.color: #6b6962
window.active.handle.bg: flat solid
window.active.handle.bg.color: #262523
window.inactive.handle.bg: flat solid
window.inactive.handle.bg.color: #1d1c1a
window.active.grip.bg: flat solid
window.active.grip.bg.color: #262523
window.inactive.grip.bg: flat solid
window.inactive.grip.bg.color: #1d1c1a
menu.border.width: 1
menu.border.color: #3a3935
menu.items.bg: flat solid
menu.items.bg.color: #1d1c1a
menu.items.text.color: #d8d6cc
menu.items.disabled.text.color: #55534d
menu.items.active.bg: flat solid
menu.items.active.bg.color: #d97757
menu.items.active.text.color: #ffffff
menu.title.bg: flat solid
menu.title.bg.color: #262523
menu.title.text.color: #f1efe7
menu.separator.color: #3a3935
osd.border.width: 1
osd.border.color: #3a3935
osd.bg: flat solid
osd.bg.color: #1d1c1a
osd.label.text.color: #f1efe7
osd.hilight.bg: flat solid
osd.hilight.bg.color: #d97757
osd.unhilight.bg: flat solid
osd.unhilight.bg.color: #3a3935
`

// GTK-Apps (Dateien, Texteditor, Rechner ...): dunkles D.I.R.K.-Design
const GTK3 = `# ${MARK}: Design der Apps
[Settings]
gtk-theme-name=DIRK
gtk-application-prefer-dark-theme=1
gtk-icon-theme-name=Adwaita
gtk-font-name=Inter 11
gtk-decoration-layout=:minimize,maximize,close
`

// .flatpakref und .flatpak aus dem Browser: per Klick installieren (im Terminal, ohne Passwort, nur fuer diesen Benutzer)
const FLATPAK_SH = `#!/bin/sh
# ${MARK}: Apps aus dem Netz installieren
echo "App wird installiert ..."; echo
case "$1" in
  *.flatpak) flatpak install --user -y "$1" ;;
  *) flatpak install --user -y --from "$1" ;;
esac
echo; echo "Fertig. Enter zum Schliessen."; read x
`
const flatpakDesktop = sh => `[Desktop Entry]
# ${MARK}: Apps aus dem Netz installieren
Type=Application
Name=App installieren
Comment=Installiert Apps von Flathub (.flatpakref)
Exec=x-terminal-emulator -e ${sh} %f
Icon=system-software-install
Terminal=false
NoDisplay=true
MimeType=application/vnd.flatpak.ref;application/vnd.flatpak;
`

// Openbox-Einstellungen: Standard-Datei nehmen und nur das Design auf DIRK setzen
function openboxRc () {
  let base
  try { base = fs.readFileSync('/etc/xdg/openbox/rc.xml', 'utf8') } catch { return null }
  const t = base.replace(/(<theme>[\s\S]*?<name>)[^<]*(<\/name>)/, '$1DIRK$2')
    .replace(/(<theme>[\s\S]*?<titleLayout>)[^<]*(<\/titleLayout>)/, '$1LIMC$2')
  return t.replace(/^(<\?xml[^>]*\?>)/, `$1\n<!-- ${MARK}: Fensterrahmen im D.I.R.K.-Design -->`)
}

const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 8000 }, () => res()))

async function apply () {
  if (process.platform !== 'linux') return
  let ob = false
  ob = put(path.join(H, '.themes/DIRK/openbox-3/themerc'), THEMERC) || ob
  const rc = openboxRc(); if (rc) ob = put(path.join(H, '.config/openbox/rc.xml'), rc) || ob
  put(path.join(H, '.config/gtk-3.0/settings.ini'), GTK3)
  const sh = path.join(H, '.local/share/dirk-os/flatpak-install.sh')
  if (put(sh, FLATPAK_SH)) try { fs.chmodSync(sh, 0o755) } catch {}
  const app = path.join(H, '.local/share/applications/dirk-flatpak.desktop')
  if (put(app, flatpakDesktop(sh))) {
    await run('update-desktop-database', [path.dirname(app)])
    await run('xdg-mime', ['default', 'dirk-flatpak.desktop', 'application/vnd.flatpak.ref', 'application/vnd.flatpak'])
  }
  if (ob) await run('openbox', ['--reconfigure'])
}

module.exports = { apply }
