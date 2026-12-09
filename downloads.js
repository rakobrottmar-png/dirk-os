// D.I.R.K. 1.6: Dateien aus dem Internet herunterladen.
// Jeder Download in D.I.R.K. (Link eingefuegt, von Claude gestartet oder aus einem Widget) landet im
// Downloads-Ordner. Nichts wird ueberschrieben, nichts wird von selbst geoeffnet oder ausgefuehrt.
const { app, session } = require('electron')
const path = require('path'), fs = require('fs'), fsp = require('fs/promises')

const RISKY = /\.(exe|msi|bat|cmd|com|ps1|vbs|scr|jar|sh|run|bin|appimage|deb|rpm)$/i
const BAD = /[<>:"/\\|?*\x00-\x1f]/g

module.exports = function downloads ({ getWin }) {
  const items = new Map(), waiting = []
  let seq = 0
  const dir = () => process.env.DIRK_DL_DIR || app.getPath('downloads') // DIRK_DL_DIR nur fuer Tests
  const pub = d => ({ id: d.id, url: d.url, name: d.name, path: d.path, got: d.got, total: d.total, state: d.state, speed: d.speed, risky: RISKY.test(d.name), started: d.started })
  const send = m => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('ctl', m) }
  function freeName (name) {
    name = (name || 'download').replace(BAD, '_').replace(/^\.+/, '').trim().slice(0, 180) || 'download'
    const ext = path.extname(name), base = name.slice(0, name.length - ext.length)
    let n = name, i = 2
    while (fs.existsSync(path.join(dir(), n)) || [...items.values()].some(d => d.name === n && d.state === 'laeuft')) n = `${base} (${i++})${ext}`
    return n
  }

  session.defaultSession.on('will-download', (e, item) => {
    fs.mkdirSync(dir(), { recursive: true })
    const name = freeName(item.getFilename()), p = path.join(dir(), name)
    item.setSavePath(p)
    const d = { id: ++seq, url: item.getURL(), name, path: p, got: 0, total: item.getTotalBytes(), state: 'laeuft', speed: 0, started: Date.now(), item, last: 0, lastGot: 0, lastT: Date.now() }
    items.set(d.id, d)
    const w = waiting.findIndex(x => x.url === d.url || (item.getURLChain() || []).includes(x.url)); if (w >= 0) waiting.splice(w, 1)[0].resolve(pub(d))
    send({ dl: pub(d) })
    item.on('updated', (ev, state) => {
      const now = Date.now(); d.got = item.getReceivedBytes(); d.total = item.getTotalBytes(); d.state = state === 'interrupted' ? 'stockt' : 'laeuft'
      if (now - d.lastT >= 1000) { d.speed = (d.got - d.lastGot) / ((now - d.lastT) / 1000); d.lastGot = d.got; d.lastT = now }
      if (now - d.last > 300) { d.last = now; send({ dl: pub(d) }) }
    })
    item.once('done', (ev, state) => {
      d.got = item.getReceivedBytes(); d.state = state === 'completed' ? 'fertig' : state === 'cancelled' ? 'abgebrochen' : 'fehler'; d.speed = 0
      if (d.state !== 'fertig') try { fs.unlinkSync(p) } catch {}
      send({ dl: pub(d), dlDone: d.state === 'fertig' })
    })
  })

  // Download starten. Antwortet, sobald Name und Ziel feststehen (oder nach 20 Sekunden ohne Antwort).
  function start (url) {
    let u; try { u = new URL(String(url).trim()) } catch { return Promise.resolve({ ok: false, err: 'Das ist kein gültiger Link.' }) }
    if (!/^https?:$/.test(u.protocol)) return Promise.resolve({ ok: false, err: 'Nur Links mit http:// oder https:// gehen.' })
    const w = getWin(); if (!w || w.isDestroyed()) return Promise.resolve({ ok: false, err: 'D.I.R.K. ist nicht offen.' })
    return new Promise(resolve => {
      const job = { url: u.href, resolve: d => resolve({ ok: true, ...d }) }
      waiting.push(job)
      setTimeout(() => { const i = waiting.indexOf(job); if (i >= 0) { waiting.splice(i, 1); resolve({ ok: false, err: 'Der Server antwortet nicht oder schickt keine Datei.' }) } }, 20000)
      w.webContents.downloadURL(u.href)
    })
  }
  function cancel (id) { const d = items.get(+id); if (d && d.state === 'laeuft') { d.item.cancel(); return { ok: true } } return { ok: false } }
  // was gerade laeuft (und was in dieser Sitzung fertig wurde), dazu die neuesten Dateien im Ordner
  async function state () {
    const files = []
    try {
      for (const e of await fsp.readdir(dir(), { withFileTypes: true })) {
        if (!e.isFile() || e.name.startsWith('.') || /^desktop\.ini$/i.test(e.name) || /\.(crdownload|part)$/i.test(e.name)) continue
        const p = path.join(dir(), e.name); try { const st = await fsp.stat(p); files.push({ name: e.name, path: p, size: st.size, mtime: st.mtimeMs, risky: RISKY.test(e.name) }) } catch {}
      }
    } catch {}
    files.sort((a, b) => b.mtime - a.mtime)
    return { dir: dir(), items: [...items.values()].map(pub).reverse(), files: files.slice(0, 60) }
  }
  return { start, cancel, state }
}
