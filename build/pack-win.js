// Baut die Windows-Probeversion ohne Zusatz-Werkzeuge:
// Electron-Laufzeit kopieren, App-Code nach resources/app, exe umbenennen.
// Start: node build/pack-win.js
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const pkg = require(path.join(root, 'package.json'))
const out = path.join(root, 'dist-win', 'D.I.R.K. Probe')
const dist = path.join(root, 'node_modules', 'electron', 'dist')
const APP_FILES = ['main.js', 'preload.js', 'package.json', 'system.js', 'ctl.js', 'ctl-path.js', 'downloads.js', 'share.js', 'updater.js', 'wallengine.js', 'linux-look.js', 'renderer', 'bin']

// Erst umbenennen: klappt das nicht, ist die Probe gerade offen. Dann nichts loeschen und abbrechen.
if (fs.existsSync(out)) {
  try { fs.renameSync(out, out + ' alt') } catch { console.error('Die Probeversion ist gerade offen. Bitte schliessen und nochmal bauen.'); process.exit(1) }
  fs.rmSync(out + ' alt', { recursive: true, force: true })
}
fs.cpSync(dist, out, { recursive: true })
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'D.I.R.K..exe'))
fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true })

const app = path.join(out, 'resources', 'app')
fs.mkdirSync(app, { recursive: true })
for (const f of APP_FILES) fs.cpSync(path.join(root, f), path.join(app, f), { recursive: true })
fs.copyFileSync(path.join(__dirname, 'icon.ico'), path.join(out, 'D.I.R.K..ico'))
fs.writeFileSync(path.join(out, 'LIES MICH.txt'),
  `D.I.R.K. OS ${pkg.version} - Probeversion fuer Windows\r\n\r\n` +
  'Starten: D.I.R.K..exe doppelklicken (oder die Verknuepfung auf dem Desktop).\r\n' +
  'Beenden: Ein/Aus-Knopf im Startmenue (Herunterfahren beendet hier nur die App) oder Alt+F4.\r\n' +
  'Nach vorne holen: Strg+Alt+D.\r\n' +
  'Systemfunktionen (WLAN, Laufwerke, Treiber) gehen erst unter Linux, hier zeigt die App einen Hinweis.\r\n')
console.log('fertig:', out)
