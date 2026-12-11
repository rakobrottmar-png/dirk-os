// D.I.R.K. 1.10: Hintergruende aus Wallpaper Engine (Steam-Workshop, App 431960).
// Videos spielt D.I.R.K. selbst ab. Szenen (eigenes 3D-Format) kommen spaeter ueber linux-wallpaperengine.
// Gelesen wird nur aus den Workshop-Ordnern von Steam, nichts wird veraendert oder hochgeladen.
const fs = require('fs'), path = require('path'), os = require('os')
const { Readable } = require('stream')
const { spawn, execFileSync } = require('child_process')

const WE = '431960'
const WIN = process.platform === 'win32'
const MIME = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' }

// Steam-Bibliotheken finden (auch auf zweiter Festplatte, steht in libraryfolders.vdf)
function steamRoots () {
  const h = os.homedir()
  const base = WIN ? ['C:/Program Files (x86)/Steam', 'C:/Program Files/Steam']
    : [path.join(h, '.steam/steam'), path.join(h, '.local/share/Steam'), path.join(h, '.var/app/com.valvesoftware.Steam/.local/share/Steam')]
  const roots = new Set()
  for (const b of base) {
    if (!fs.existsSync(path.join(b, 'steamapps'))) continue
    roots.add(path.resolve(b))
    try {
      const vdf = fs.readFileSync(path.join(b, 'steamapps', 'libraryfolders.vdf'), 'utf8')
      for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) roots.add(path.resolve(m[1].replace(/\\\\/g, '\\')))
    } catch {}
  }
  return [...roots]
}
const workshopDirs = () => steamRoots().map(r => path.join(r, 'steamapps', 'workshop', 'content', WE)).filter(d => fs.existsSync(d))

function findDir (id) {
  if (!/^\d{1,20}$/.test(id)) return null
  for (const d of workshopDirs()) { const p = path.join(d, id); if (fs.existsSync(path.join(p, 'project.json'))) return p }
  return null
}

// Ein Hintergrund: Video (spielt D.I.R.K. ab) oder sonst (Szene, Web): vorerst sein Vorschaubild
function info (d, id) {
  let p; try { p = JSON.parse(fs.readFileSync(path.join(d, id, 'project.json'), 'utf8')) } catch { return null }
  const type = String(p.type || '').toLowerCase(), file = String(p.file || ''), prev = String(p.preview || '')
  const ok = type === 'video' && /\.(mp4|webm|mkv)$/i.test(file) && fs.existsSync(path.join(d, id, file))
  const pv = /\.(jpe?g|png|gif|webp)$/i.test(prev) ? prev : ''
  return { id, title: String(p.title || 'Ohne Namen').slice(0, 80), type, ok, file: ok ? file : '', still: pv, preview: pv ? `dirkwe://w/${id}/${encodeURIComponent(pv)}` : '' }
}
function list () {
  const out = []
  for (const d of workshopDirs()) {
    let ids = []; try { ids = fs.readdirSync(d) } catch {}
    for (const id of ids) { if (/^\d+$/.test(id)) { const x = info(d, id); if (x) out.push(x) } }
  }
  return out.sort((a, b) => (b.ok - a.ok) || a.title.localeCompare(b.title))
}

// Was ist in der App Wallpaper Engine gerade ausgewaehlt? Steht in ihrer config.json unter
// <Nutzer>.general.wallpaperconfig.selectedwallpapers.Monitor0.file (nicht "wallpaperconfigrecent").
// Unter Linux laeuft die App in Steam ueber Proton, die Pfade sehen dann z. B. wie Z:/home/... aus. Wir nehmen nur die Workshop-Nummer.
function configFiles () { return steamRoots().map(r => path.join(r, 'steamapps', 'common', 'wallpaper_engine', 'config.json')).filter(f => fs.existsSync(f)) }
function selected () {
  for (const f of configFiles()) {
    let c; try { c = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { continue }
    for (const u of Object.values(c || {})) {
      const sw = u && u.general && u.general.wallpaperconfig && u.general.wallpaperconfig.selectedwallpapers
      const file = sw && (sw.Monitor0 || Object.values(sw)[0] || {}).file
      const m = /431960[/\\](\d+)[/\\]/.exec(String(file || '')); if (!m) continue
      for (const d of workshopDirs()) { const x = info(d, m[1]); if (x) return x }
    }
  }
  return null
}
// Alle paar Sekunden nachsehen, ob sich die Auswahl in der App geaendert hat (nur Dateizeit, kostet fast nichts)
function watch (send) {
  let last = '', stamp = ''
  const tick = () => {
    const fs1 = configFiles(); const st = fs1.map(f => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }).join()
    if (st === stamp) return; stamp = st
    const s = selected(); const k = s ? s.id : ''
    if (k && k !== last) { last = k; send({ weSel: s }) }
  }
  setTimeout(tick, 4000); setInterval(tick, 4000)
}

// dirkwe://w/<id>/<datei>: liefert nur Dateien aus genau diesem Workshop-Ordner, mit Range fuer Videos
function serve (req) {
  const u = new URL(req.url), [, id, ...rest] = decodeURIComponent(u.pathname).split('/')
  const dir = findDir(id); if (!dir) return new Response('', { status: 404 })
  const file = path.resolve(dir, rest.join('/'))
  if (!file.startsWith(dir + path.sep) || !MIME[path.extname(file).toLowerCase()]) return new Response('', { status: 403 })
  let st; try { st = fs.statSync(file) } catch { return new Response('', { status: 404 }) }
  const type = MIME[path.extname(file).toLowerCase()], rg = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '')
  if (!rg) return new Response(Readable.toWeb(fs.createReadStream(file)), { headers: { 'content-type': type, 'content-length': String(st.size), 'accept-ranges': 'bytes' } })
  let s = rg[1] === '' ? Math.max(0, st.size - +rg[2]) : +rg[1], e = rg[1] !== '' && rg[2] !== '' ? +rg[2] : st.size - 1
  e = Math.min(e, st.size - 1); if (s > e) return new Response('', { status: 416, headers: { 'content-range': `bytes */${st.size}` } })
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: s, end: e })), { status: 206, headers: { 'content-type': type, 'content-length': String(e - s + 1), 'content-range': `bytes ${s}-${e}/${st.size}`, 'accept-ranges': 'bytes' } })
}

// ---------- Szenen (Linux): linux-wallpaperengine malt sie auf den Desktop-Hintergrund ----------
// Der Compositor picom zeigt diesen Hintergrund hinter dem durchsichtigen D.I.R.K. an.
// --no-fullscreen-pause: sonst haelt es an, weil D.I.R.K. selbst den ganzen Bildschirm fuellt.
const LWE = '/usr/local/bin/linux-wallpaperengine'
let scene = null, sceneKey = ''
const has = (cmd, args) => { try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 3000 }); return true } catch { return false } }
function screenName () {
  try { const o = String(execFileSync('xrandr', ['--listmonitors'], { timeout: 3000 })); const m = /\+\*?(\S+)\s/.exec(o.split(/\r?\n/)[1] || ''); return m ? m[1] : '' } catch { return '' }
}
// Windows (Probe): die echte App Wallpaper Engine malt die Szene auf den Windows-Desktop, D.I.R.K. wird durchsichtig.
// Steuerung laut Anleitung von Wallpaper Engine: wallpaper64.exe -control openWallpaper -file <Pfad> (help.wallpaperengine.io, Command Line Controls)
function weExe () { for (const r of steamRoots()) { const e = path.join(r, 'steamapps', 'common', 'wallpaper_engine', 'wallpaper64.exe'); if (fs.existsSync(e)) return e } return null }
const weRunning = () => { try { return /wallpaper(32|64)\.exe/i.test(String(execFileSync('tasklist', ['/FI', 'IMAGENAME eq wallpaper64.exe', '/NH'], { timeout: 4000, windowsHide: true }))) } catch { return false } }
let winScene = ''
function sceneStartWin (id) {
  const exe = weExe(); if (!exe) return { ok: false, err: 'Wallpaper Engine fehlt' }
  let proj = null; for (const d of workshopDirs()) { const p = path.join(d, String(id), 'project.json'); if (fs.existsSync(p)) proj = p }
  if (!proj) return { ok: false, err: 'Szene nicht gefunden' }
  const run = args => { const p = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true }); p.on('error', () => {}); p.unref() }
  const send = () => { run(['-control', 'openWallpaper', '-file', proj]); setTimeout(() => run(['-control', 'play']), 1500) }
  if (weRunning()) send(); else { run([]); setTimeout(send, 6000) }
  winScene = String(id); return { ok: true }
}
function sceneStart ({ id, fps }) {
  if (WIN) return /^\d{1,20}$/.test(String(id)) ? sceneStartWin(id) : { ok: false }
  if (!/^\d{1,20}$/.test(String(id))) return { ok: false }
  if (!fs.existsSync(LWE)) return { ok: false, err: 'Szenen-Programm fehlt.' }
  if (!has('pgrep', ['-x', 'picom'])) return { ok: false, err: 'Compositor läuft nicht.' }
  const root = steamRoots().find(r => fs.existsSync(path.join(r, 'steamapps', 'common', 'wallpaper_engine', 'assets')))
  if (!root) return { ok: false, err: 'Wallpaper Engine ist in Steam nicht installiert.' }
  const scr = screenName(); if (!scr) return { ok: false, err: 'Bildschirm nicht erkannt.' }
  fps = Math.max(5, Math.min(60, +fps || 30))
  const key = id + '@' + fps; if (scene && sceneKey === key) return { ok: true }
  sceneStop()
  scene = spawn(LWE, ['--silent', '--no-fullscreen-pause', '--disable-mouse', '--fps', String(fps),
    '--assets-dir', path.join(root, 'steamapps', 'common', 'wallpaper_engine', 'assets'),
    '--scaling', 'fill', '--screen-root', scr, '--bg', String(id)], { stdio: 'ignore' })
  sceneKey = key
  const me = scene; me.on('exit', () => { if (scene === me) { scene = null; sceneKey = '' } }); me.on('error', () => {})
  return { ok: true }
}
function sceneStop () {
  if (WIN && winScene) { winScene = ''; const exe = weExe(); if (exe) { const p = spawn(exe, ['-control', 'pause'], { detached: true, stdio: 'ignore', windowsHide: true }); p.on('error', () => {}); p.unref() } return true }
 if (scene) { try { scene.kill() } catch {} scene = null; sceneKey = '' } return true }
process.on('exit', sceneStop)

module.exports = { list, serve, selected, watch, sceneStart, sceneStop, scheme: { scheme: 'dirkwe', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } } }
