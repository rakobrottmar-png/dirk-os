// D.I.R.K. 1.9: sich selbst aktualisieren.
// Updates liegen im oeffentlichen Repo rakobrottmar-png/dirk-os-updates (nur fertige Dateien, der Quellcode bleibt privat).
// Ablauf: latest.json lesen -> Paket laden -> SHA-256 pruefen -> nach ~/.local/share/dirk-os/next entpacken -> pruefen
// -> alte Version nach "prev", neue nach "app". linux/session.sh startet dann die neue Version.
// Startet sie dreimal hintereinander nicht, nimmt session.sh automatisch wieder die alte (Datei .kaputt).
const { app, net } = require('electron')
const fs = require('fs'), fsp = require('fs/promises'), path = require('path'), os = require('os'), crypto = require('crypto')
const { spawn } = require('child_process')

const REPO = 'rakobrottmar-png/dirk-os-updates'
const BASE = `https://github.com/${REPO}/releases`
const ROOT = path.join(os.homedir(), '.local', 'share', 'dirk-os')
const WIN = process.platform === 'win32'
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false } return false }
const sh = (cmd, args) => new Promise(r => { const p = spawn(cmd, args, { stdio: 'ignore' }); p.on('close', c => r(c === 0)); p.on('error', () => r(false)) })

module.exports = function updater ({ send }) {
  let busy = false
  async function check () {
    try {
      const r = await net.fetch(`${BASE}/latest/download/latest.json`, { cache: 'no-store' })
      if (!r.ok) return { ok: false, err: r.status === 404 ? 'Noch keine Updates veröffentlicht.' : 'Update-Server antwortet nicht.' }
      const m = await r.json()
      if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[\w.-]+\.tar\.gz$/.test(m.file) || !/^[a-f0-9]{64}$/.test(m.sha256)) return { ok: false, err: 'Update-Daten sind ungültig.' }
      return { ok: true, current: app.getVersion(), latest: m.version, available: newer(m.version, app.getVersion()), notes: String(m.notes || '').slice(0, 2000), size: +m.size || 0, m }
    } catch (e) { return { ok: false, err: 'Keine Verbindung zum Update-Server.' } }
  }
  async function install () {
    if (WIN) return { ok: false, err: 'Geht nur im echten D.I.R.K. (Linux).' }
    if (busy) return { ok: false, err: 'Läuft schon.' }
    busy = true
    try {
      const c = await check(); if (!c.ok) return c
      if (!c.available) return { ok: false, err: 'Du hast schon die neueste Version.' }
      const { m } = c, tmp = path.join(os.tmpdir(), 'dirk-update-' + m.version + '.tar.gz')
      // laden (nur von github.com, Weiterleitung zu GitHubs Download-Server ist normal) und dabei pruefen
      const r = await net.fetch(`${BASE}/download/v${m.version}/${m.file}`)
      if (!r.ok) return { ok: false, err: 'Download fehlgeschlagen.' }
      const total = +r.headers.get('content-length') || m.size || 0, hash = crypto.createHash('sha256'), out = fs.createWriteStream(tmp)
      let got = 0; const reader = r.body.getReader()
      for (;;) { const { done, value } = await reader.read(); if (done) break; hash.update(value); out.write(value); got += value.length; send({ upd: { phase: 'laden', got, total } }) }
      await new Promise(res => out.end(res))
      if (hash.digest('hex') !== m.sha256) { fs.rmSync(tmp, { force: true }); return { ok: false, err: 'Prüfsumme stimmt nicht. Update abgebrochen, nichts wurde geändert.' } }
      send({ upd: { phase: 'einspielen' } })
      const next = path.join(ROOT, 'next'), cur = path.join(ROOT, 'app'), prev = path.join(ROOT, 'prev')
      await fsp.rm(next, { recursive: true, force: true }); await fsp.mkdir(next, { recursive: true })
      if (!await sh('tar', ['-xzf', tmp, '-C', next, '--no-same-owner'])) return { ok: false, err: 'Entpacken fehlgeschlagen.' }
      fs.rmSync(tmp, { force: true })
      let pkg; try { pkg = JSON.parse(fs.readFileSync(path.join(next, 'package.json'), 'utf8')) } catch {}
      if (!pkg || pkg.version !== m.version || !fs.existsSync(path.join(next, 'main.js'))) { await fsp.rm(next, { recursive: true, force: true }); return { ok: false, err: 'Update-Paket ist unvollständig.' } }
      await fsp.rm(prev, { recursive: true, force: true })
      if (fs.existsSync(cur)) await fsp.rename(cur, prev)
      await fsp.rename(next, cur)
      return { ok: true, version: m.version }
    } catch (e) { return { ok: false, err: 'Update fehlgeschlagen: ' + e.message } } finally { busy = false }
  }
  // zur vorherigen Version zurueck (oder ganz zur installierten Systemversion)
  async function undo () {
    if (WIN) return { ok: false }
    const cur = path.join(ROOT, 'app'), prev = path.join(ROOT, 'prev')
    await fsp.rm(cur, { recursive: true, force: true })
    if (fs.existsSync(prev)) await fsp.rename(prev, cur)
    return { ok: true }
  }
  function state () {
    const cur = path.join(ROOT, 'app'), running = app.getAppPath()
    return { version: app.getVersion(), fromUpdate: running.startsWith(ROOT), canUndo: !WIN && (fs.existsSync(cur) || fs.existsSync(path.join(ROOT, 'prev'))), test: WIN }
  }
  // einmal am Tag nachsehen, nur Bescheid geben, nie von selbst installieren
  const auto = async () => { const c = await check(); if (c.ok && c.available) send({ updAvail: { version: c.latest } }) }
  setTimeout(auto, 90e3); setInterval(auto, 24 * 3600e3)
  return { check, install, undo, state, restart: () => app.exit(0) }
}
