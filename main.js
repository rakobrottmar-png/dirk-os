// D.I.R.K. - Oberflaeche. Laeuft unter Linux als eigene Desktop-Sitzung, unter Windows zum Testen.
const { app, BrowserWindow, ipcMain, shell, globalShortcut, protocol, desktopCapturer, screen, clipboard, nativeImage, session } = require('electron')
const path = require('path'), fs = require('fs'), os = require('os')
const { spawn } = require('child_process')
// Grafik: Beschleunigung voll nutzen, auch wenn Chromium die Karte vorsichtshalber sperrt; Videos per Hardware (VA-API)
app.commandLine.appendSwitch('enable-gpu-rasterization'); app.commandLine.appendSwitch('enable-zero-copy'); app.commandLine.appendSwitch('ignore-gpu-blocklist')
if (process.platform !== 'win32') app.commandLine.appendSwitch('enable-features', 'VaapiVideoDecoder,VaapiVideoDecodeLinuxGL')

const WIN = process.platform === 'win32'
// Datenordner bleibt "D.I.R.K. OS", damit Widgets, Kunden, Gewohnheiten und das Claude-Gespraech erhalten bleiben
app.setPath('userData', process.env.DIRK_USERDATA || path.join(app.getPath('appData'), 'D.I.R.K. OS')) // DIRK_USERDATA nur fuer Tests
const CFG_FILE = path.join(app.getPath('userData'), 'config.json')
const DEFAULT_VAULT = WIN ? 'C:\\Users\\Jakob_2\\Documents\\Business D.I.R.K' : path.join(os.homedir(), 'Business D.I.R.K')

function loadCfg () {
  let c = {}
  try { c = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')) } catch {}
  return { vault: DEFAULT_VAULT, kapital: 0, kapitalZiel: 15000, ...c }
}
let cfg = loadCfg()
const sys = require('./system')(() => cfg)
const saveCfg = () => { fs.mkdirSync(path.dirname(CFG_FILE), { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2)) }

// ---- Eigene Widgets (von Claude gebaut) ----
// Jedes Widget ist eine kleine Seite unter dirkw://w/<id>. Sie laeuft im Rahmen mit sandbox und
// strenger Regel: Skripte ja, aber keine fremden Skript-Dateien, kein Zugriff auf D.I.R.K. selbst.
const wallEngine = require('./wallengine')
protocol.registerSchemesAsPrivileged([{ scheme: 'dirkw', privileges: { standard: true, secure: true } }, { scheme: 'dirkbg', privileges: { standard: true, secure: true } }, wallEngine.scheme])
const WIDGET_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https:; font-src data:; connect-src https:"
const color = (v, d) => /^(#[0-9a-f]{3,8}|rgba?\([0-9., %]+\))$/i.test(v || '') ? v : d
function widgetDoc (w, q) {
  const dark = q.get('dark') === '1'
  const c = { acc: color(q.get('acc'), '#d97757'), txt: color(q.get('txt'), dark ? '#f2efe6' : '#141413'), mut: color(q.get('mut'), '#8a887f'),
    card: color(q.get('card'), dark ? '#1f1e1b' : '#ffffff'), c2: color(q.get('c2'), dark ? '#2a2925' : '#f5f4ed'), ln: color(q.get('ln'), dark ? '#34332e' : '#e8e6dc') }
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
:root{--accent:${c.acc};--text:${c.txt};--muted:${c.mut};--card:${c.card};--card2:${c.c2};--line:${c.ln};
--serif:"Tiempos Headline","Copernicus",Georgia,"Noto Serif","DejaVu Serif",serif}
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:transparent;color:var(--text)}
body{padding:2px 10px 10px;font:14px/1.45 "Segoe UI Variable Text","Segoe UI",Inter,"Noto Sans",system-ui,sans-serif;user-select:none}
.big{font:400 36px/1.1 var(--serif);letter-spacing:-.6px}.huge{font:400 56px/1 var(--serif);letter-spacing:-1.2px}.serif{font-family:var(--serif)}
.muted{color:var(--muted)}.accent{color:var(--accent)}.small{font-size:12px}
.row{display:flex;gap:8px;align-items:center}.col{display:flex;flex-direction:column;gap:6px}.grow{flex:1}
.card{background:var(--card2);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
button,.btn{font:inherit;background:var(--accent);color:#fff;border:0;border-radius:10px;padding:7px 13px;cursor:pointer}
.btn.ghost,button.ghost{background:var(--card2);color:var(--text)}
</style><script>
window.dirk = (() => { let n = 0; const wait = {}
  addEventListener('message', e => { const m = e.data; if (m && m.dirk === 'antwort' && wait[m.id]) { wait[m.id](m.data); delete wait[m.id] } })
  const ask = (was) => new Promise(r => { const id = ++n; wait[id] = r; parent.postMessage({ dirk: 'lies', was, id }, '*') })
  return { open: a => parent.postMessage({ dirk: 'open', app: String(a) }, '*'), link: u => parent.postMessage({ dirk: 'link', url: String(u) }, '*'),
    musik: t => t ? parent.postMessage({ dirk: 'musik', tun: t }, '*') : ask('musik'), akku: () => ask('akku'), wetter: () => ask('wetter') } })()
document.addEventListener('click', e => { const a = e.target.closest('[data-open],[data-link]'); if (!a) return; e.preventDefault(); a.dataset.open ? dirk.open(a.dataset.open) : dirk.link(a.dataset.link) })
</script></head><body>${w.html}</body></html>`
}

// ---- Vault lesen ----
function walk (dir, out = []) {
  let list = []
  try { list = fs.readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of list) {
    if (e.name.startsWith('.')) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.md')) out.push(p)
  }
  return out
}
const plain = s => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, '$1').replace(/\*\*/g, '').replace(/→\s*$/, '').trim()
const rel = f => path.relative(cfg.vault, f)

function tasks () {
  const f = path.join(cfg.vault, '07 Entscheidungen & Aufgaben', 'Offene Punkte & Nächste Schritte.md')
  let txt = ''
  try { txt = fs.readFileSync(f, 'utf8') } catch { return [] }
  const out = []; let group = ''
  txt.split(/\r?\n/).forEach((l, i) => {
    const h = l.match(/^#{2,3}\s+(.*)/); if (h) group = plain(h[1])
    const m = l.match(/^- \[ \] (.*)/); if (m) out.push({ line: i, raw: l, text: plain(m[1]).replace(/\s*→.*$/, ''), group, file: rel(f) })
  })
  return out
}
function doneTask (t) {
  const f = path.join(cfg.vault, t.file)
  const lines = fs.readFileSync(f, 'utf8').split(/(\r?\n)/)
  // nur die exakt gleiche Zeile abhaken, sonst nichts aendern
  const idx = lines.findIndex(l => l === t.raw)
  if (idx < 0) return false
  lines[idx] = t.raw.replace('- [ ]', '- [x]')
  fs.writeFileSync(f, lines.join(''))
  return true
}
function search (q) {
  q = q.toLowerCase().trim(); if (!q) return []
  const hits = []
  for (const f of walk(cfg.vault)) {
    const name = path.basename(f, '.md')
    let txt = ''
    try { txt = plain(fs.readFileSync(f, 'utf8')) } catch { continue }
    const low = txt.toLowerCase(), inName = name.toLowerCase().includes(q), at = low.indexOf(q)
    if (!inName && at < 0) continue
    const snip = at < 0 ? '' : plain(txt.slice(Math.max(0, at - 50), at + 90).replace(/\s+/g, ' '))
    hits.push({ name, folder: path.dirname(rel(f)), snip, score: inName ? 2 : 1 })
    if (hits.length > 60) break
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 12)
}
function stats () {
  const files = walk(cfg.vault)
  let latest = null
  for (const f of files) { try { const s = fs.statSync(f); if (!latest || s.mtimeMs > latest.t) latest = { t: s.mtimeMs, name: path.basename(f, '.md') } } catch {} }
  return { notes: files.length, latest, vaultOk: fs.existsSync(cfg.vault) }
}

// ---- Claude: das Herz von D.I.R.K. ----
const CLAUDE = WIN ? path.join(os.homedir(), '.local', 'bin', 'claude.exe') : (fs.existsSync('/usr/local/bin/claude') ? '/usr/local/bin/claude' : 'claude')
// Nur ueber das Claude-Abo, nie ueber API-Guthaben: API-Schluessel aus der Umgebung entfernen
// bin/ kommt nach vorne in den PATH, damit Claude den Befehl dirkctl findet
const aboEnv = () => { const e = { ...process.env }; delete e.ANTHROPIC_API_KEY; delete e.ANTHROPIC_AUTH_TOKEN; const k = Object.keys(e).find(x => x.toUpperCase() === 'PATH') || 'PATH'; e[k] = path.join(__dirname, 'bin') + path.delimiter + (e[k] || ''); return e }
const workDir = () => fs.existsSync(cfg.vault) ? cfg.vault : os.homedir()
const SYSTEM = 'Du bist der Kern von D.I.R.K., dem eigenen Betriebssystem des Nutzers. Er arbeitet nur mit dir: Programme oeffnen, Dateien, Vault, Mails, Prototyp, Training. ' +
  'Antworte kurz, locker und auf Deutsch, ohne Emojis. Programme und Links oeffnest du ueber die Shell (' + (WIN ? 'start ""' : 'xdg-open') + '). ' +
  'Vor allem, was nach aussen geht oder sich nicht rueckgaengig machen laesst (Mails senden, loeschen, kaufen), fragst du erst nach. ' +
  'Das System steuerst du mit dem Befehl dirkctl (WLAN, Bluetooth, Ton, Helligkeit, Musik in Spotify und anderen Playern, Bildschirmfoto, Fenster wechseln, Akku, Meldungen, Programme oeffnen, App-Laden, Spiele, Fenster der Einstellungen, Design, Sperren). ' +
  'Eigene Widgets fuer den Schreibtisch baust du mit dirkctl widget (erst dirkctl widget anleitung lesen), zum Beispiel ein Widget fuer jede App, die der Nutzer nennt. ' +
  'Dateien aus dem Internet laedst du mit dirkctl download <Link> in den Ordner Downloads, aber nur was der Nutzer will; Programme lieber ueber den App-Laden (dirkctl app suchen). Heruntergeladenes nie ausfuehren. ' +
  'Ausschneiden (Bildschirmausschnitt mit Stift und Schwaerzen) startest du mit dirkctl ausschneiden. Bildschirm teilen startet nur der Nutzer selbst, du oeffnest hoechstens das Fenster (dirkctl teilen). ' +
  'Aussehen aenderst du mit dirkctl anpassen (erst dirkctl anpassen liste). ' +
  'Bei Unklarheit zuerst dirkctl hilfe. Passwoerter tippt der Nutzer immer selbst; Ausschalten und Neustart klickt er selbst. Programme beenden nur nach Rueckfrage.'
let job = null
function ask (e, text) {
  if (job) return
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', 'Bash(dirkctl *)', '--append-system-prompt', SYSTEM]
  if (cfg.session) args.push('--resume', cfg.session)
  const send = m => { if (!e.sender.isDestroyed()) e.sender.send('claude', m) }
  try { job = spawn(CLAUDE, args, { cwd: workDir(), windowsHide: true, env: aboEnv() }) } catch (err) { return send({ t: 'error', text: String(err) }) }
  let buf = ''
  job.stdout.on('data', d => {
    buf += d; let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1)
      let m; try { m = JSON.parse(line) } catch { continue }
      if (m.session_id && m.type === 'system' && m.subtype === 'init') { cfg.session = m.session_id; saveCfg() }
      if (m.type === 'assistant' && m.message.model !== '<synthetic>') for (const b of m.message.content || []) {
        if (b.type === 'text') send({ t: 'text', text: b.text })
        if (b.type === 'tool_use') send({ t: 'tool', name: b.name, info: b.input && (b.input.description || b.input.file_path || b.input.command || b.input.pattern || '') })
      }
      if (m.type === 'result') send({ t: 'done', error: m.is_error, text: m.is_error ? m.result : '', login: /logged in|login/i.test(m.result || '') })
    }
  })
  job.stderr.on('data', () => {})
  job.on('error', err => { send({ t: 'error', text: 'Claude nicht gefunden: ' + err.message }); job = null })
  job.on('close', () => { job = null; send({ t: 'end' }) })
  job.stdin.end(text)
}
function openLogin () {
  if (WIN) spawn('cmd', ['/c', 'start', 'cmd', '/k', CLAUDE], { cwd: workDir(), detached: true, stdio: 'ignore', env: aboEnv() }).unref()
  else spawn('x-terminal-emulator', ['-e', CLAUDE], { cwd: workDir(), detached: true, stdio: 'ignore', env: aboEnv() }).unref()
}
// Kurze KI-Antwort fuer Widgets: eigenes Gespraech, darf nur lesen (Vault), nichts aendern
function quick (prompt) {
  return new Promise(resolve => {
    const args = ['-p', '--output-format', 'json', '--allowedTools', 'Read', 'Grep', 'Glob', '--append-system-prompt',
      'Du antwortest fuer ein kleines Widget in D.I.R.K.. Deutsch, ohne Emojis, hoechstens 6 kurze Zeilen, Markdown-Liste erlaubt. Nichts aendern, nur lesen.']
    let out = '', p
    try { p = spawn(CLAUDE, args, { cwd: workDir(), windowsHide: true, env: aboEnv() }) } catch (err) { return resolve({ error: String(err) }) }
    p.stdout.on('data', d => out += d); p.stderr.on('data', () => {})
    p.on('error', err => resolve({ error: 'Claude nicht gefunden: ' + err.message }))
    p.on('close', () => {
      try { const r = JSON.parse(out.trim().split('\n').pop()); resolve(r.is_error ? { error: r.result, login: /logged in|login/i.test(r.result || '') } : { text: r.result }) } catch { resolve({ error: 'Keine Antwort bekommen.' }) }
    })
    p.stdin.end(prompt)
  })
}

// ---- Apps: alle Programme wie gewohnt starten ----
let appCache = null
// Nur echte Programme zeigen: keine Dokumente, Ordner oder Windows-Werkzeuge (System32, Verwaltung ...)
const JUNK = /^(x?term|uxterm|openbox|obconf|lightdm|debian|reportbug|htop|vim|nano|python|policykit|dunst|light-locker|xdg|bluetooth-adapter|uxterm|org\.freedesktop)/i
const WIN_JUNK = /^(control panel|systemsteuerung|file explorer|datei-explorer|run|ausführen|command prompt|eingabeaufforderung|windows powershell.*|developer .*|git (cmd|bash|faqs.*|release notes)|node\.js.*|office language preferences|office-spracheinstellungen|.*privater modus|.*private window|.*driver|.*treiber|.*(reset|skinned|support|installer|legacy).*)$/i
function isRealApp (p) {
  if (WIN_JUNK.test(path.basename(p).replace(/\.(lnk|url)$/i, ''))) return false
  if (/\.url$/i.test(p)) return true
  try {
    const t = shell.readShortcutLink(p).target || ''
    if (!t) return true // z. B. Office: Ziel steht nicht in der Verknuepfung, ist aber eine App
    if (/^[a-z]:\\windows\\/i.test(t)) return false
    return /\.exe$/i.test(t)
  } catch { return true }
}
function listApps () {
  if (appCache) return appCache
  const out = new Map()
  if (WIN) {
    const dirs = [path.join(os.homedir(), 'Desktop'), path.join(process.env.APPDATA || '', 'Microsoft\\Windows\\Start Menu\\Programs'), path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs')]
    const rec = (d, depth) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
      for (const e of l) { const p = path.join(d, e.name)
        if (e.isDirectory() && depth < 3) rec(p, depth + 1)
        else if (/\.(lnk|url)$/i.test(e.name)) { const n = e.name.replace(/\.(lnk|url)$/i, ''); if (!/uninstall|deinstall|readme|hilfe|help|website|release notes|documentation/i.test(n) && !out.has(n.toLowerCase()) && isRealApp(p)) out.set(n.toLowerCase(), { name: n, id: p }) } } }
    dirs.forEach(d => rec(d, 0))
  } else {
    const dirs = ['/usr/share/applications', path.join(os.homedir(), '.local/share/applications'), '/var/lib/flatpak/exports/share/applications']
    for (const d of dirs) { let l = []; try { l = fs.readdirSync(d) } catch { continue }
      for (const f of l.filter(x => x.endsWith('.desktop'))) {
        let t = ''; try { t = fs.readFileSync(path.join(d, f), 'utf8').split(/\n\[/)[0] } catch { continue }
        const get = k => (t.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1]
        if (get('NoDisplay') === 'true' || get('Type') !== 'Application' || !get('Exec') || JUNK.test(f) || JUNK.test(get('Name') || '')) continue
        const n = get('Name[de]') || get('Name'); if (!out.has(n.toLowerCase())) out.set(n.toLowerCase(), { name: n, id: path.join(d, f), exec: get('Exec').replace(/ ?%[a-zA-Z]/g, '') })
      } }
  }
  appCache = [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return appCache
}
// Spiele (und auf Wunsch jede App) auf der NVIDIA-Karte starten, wenn ihr Treiber laeuft (Laptop mit zwei Grafikkarten)
const GAME = /steam|minecraft|prism|heroic|lutris|bedrock|mcpelauncher|blender|game|spiel/i
function openApp (id, gpu) {
  const a = listApps().find(x => x.id === id); if (!a) return false
  if (WIN) shell.openPath(a.id)
  else {
    const usePrime = (gpu || (cfg.gpuGames !== false && GAME.test(a.name + ' ' + a.exec))) && fs.existsSync('/proc/driver/nvidia') && fs.existsSync('/usr/local/bin/prime-run')
    const p = spawn((usePrime ? 'prime-run ' : '') + a.exec, { shell: true, detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref()
  }
  return true
}
async function appIcon (id) {
  if (!WIN) return sys.linuxIcon(id)
  // Verknuepfung: Symbol vom eigentlichen Programm nehmen, nicht das Verknuepfungs-Symbol
  let target = id
  if (/\.lnk$/i.test(id)) { try { const l = shell.readShortcutLink(id); target = l.icon && fs.existsSync(l.icon) ? l.icon : (l.target && fs.existsSync(l.target) ? l.target : id) } catch {} }
  try { return (await app.getFileIcon(target, { size: 'large' })).toDataURL() } catch { return null }
}
// Wetter in Leutkirch (Open-Meteo, ohne Konto und ohne Schluessel)
async function weather () {
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=47.83&longitude=10.02&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=Europe%2FBerlin&forecast_days=4')
    return await r.json()
  } catch { return null }
}

function openNote (name) { shell.openExternal('obsidian://open?vault=' + encodeURIComponent(path.basename(cfg.vault)) + '&file=' + encodeURIComponent(name)) }

let win
function create () {
  win = new BrowserWindow({
    fullscreen: !process.env.DIRK_SHOT, width: 1440, height: 900, frame: false, show: false,
    // Durchsichtig moeglich: Szenen aus Wallpaper Engine liegen dahinter (Linux: linux-wallpaperengine, Windows: die echte App).
    // Sichtbar wird das nur, wenn eine Szene laeuft, sonst ist der Desktop wie immer deckend.
    transparent: true, backgroundColor: '#00000000',
    icon: path.join(__dirname, 'renderer', 'img', 'app-icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  })
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  win.once('ready-to-show', () => win.show())
  // Test: DIRK_SHOT=datei.png macht ein Bildschirmfoto und beendet
  if (process.env.DIRK_SHOT) win.webContents.on('console-message', (e) => { const x = e.message !== undefined ? e : { message: arguments[2] }; if (/error|fehler|undefined|not a function/i.test(x.message || '')) console.log('[ui]', x.message) })
  if (process.env.DIRK_JS) setTimeout(() => win.webContents.executeJavaScript(process.env.DIRK_JS), 1700)
  if (process.env.DIRK_SHOT) setTimeout(async () => { fs.writeFileSync(process.env.DIRK_SHOT, (await win.webContents.capturePage()).toPNG()); app.quit() }, +process.env.DIRK_WAIT || 3000)
}

// Anzeigename: unter Linux der volle Name aus /etc/passwd (z. B. "Jakob"), sonst der Benutzername
function userName () {
  const u = os.userInfo().username
  if (!WIN) try { const l = fs.readFileSync('/etc/passwd', 'utf8').split(String.fromCharCode(10)).find(x => x.startsWith(u + ':')); const full = l && l.split(':')[4].split(',')[0].trim(); if (full) return full } catch {}
  return u
}
ipcMain.handle('cfg', () => ({ ...cfg, platform: process.platform, user: userName() }))
ipcMain.handle('cfg:set', (e, patch) => { cfg = { ...cfg, ...patch }; saveCfg(); return cfg })
ipcMain.handle('tasks', () => tasks())
ipcMain.handle('task:done', (e, t) => doneTask(t))
ipcMain.handle('search', (e, q) => search(q))
ipcMain.handle('stats', () => stats())
ipcMain.on('ask', (e, text) => ask(e, text))
ipcMain.handle('stop', () => { if (job) job.kill() })
ipcMain.handle('new', () => { delete cfg.session; saveCfg() })
ipcMain.handle('login', () => openLogin())
ipcMain.handle('open', (e, u) => { if (/^(https?|obsidian):/.test(u)) shell.openExternal(u) })
ipcMain.handle('note', (e, n) => openNote(n))
ipcMain.handle('quick', (e, p) => quick(p))
ipcMain.handle('apps', () => listApps().map(a => ({ name: a.name, id: a.id })))
ipcMain.handle('app:open', (e, id) => openApp(id)); ipcMain.handle('sys:openGpu', (e, id) => openApp(id, true))
ipcMain.handle('app:icon', (e, id) => appIcon(id))
ipcMain.handle('weather', () => weather())
function power (what) {
  // Probeversion auf Windows: Ausschalten/Neustart beendet nur die App, nicht den PC
  if (WIN && app.isPackaged && (what === 'off' || what === 'restart')) what = 'leave'
  if (what === 'leave') { if (!WIN) try { fs.writeFileSync('/tmp/dirk-os-quit', '1') } catch {} ; return app.quit() }
  const cmds = WIN ? { off: 'shutdown /s /t 0', restart: 'shutdown /r /t 0', lock: 'rundll32.exe user32.dll,LockWorkStation' }
                   : { off: 'systemctl poweroff', restart: 'systemctl reboot', lock: 'loginctl lock-session' }
  // Dual-Boot: einmal Windows starten (danach wieder D.I.R.K.). Darf nur genau dieses Skript ohne Passwort (siehe Hook)
  if (what === 'windows') {
    if (WIN) return { ok: false, test: true }
    spawn('sh', ['-c', 'sudo -n /usr/local/sbin/dirk-windows && systemctl reboot'], { detached: true, stdio: 'ignore' }).unref()
    return { ok: true }
  }
  if (cmds[what]) spawn(cmds[what], { shell: true, detached: true, stdio: 'ignore' }).unref()
}
ipcMain.handle('power', (e, what) => power(what))
// Groesse von allem (Anpassen): echter Fenster-Zoom, 80 bis 130 %
ipcMain.handle('sys:zoom', (e, z) => { z = +z; if (z >= 0.5 && z <= 2) e.sender.setZoomFactor(z); return true })
// Gibt es Windows im Startmenue? (Probe: nur beim Entwickeln zeigen, zum Testen)
ipcMain.handle('sys:hasWindows', () => {
  if (WIN) return !app.isPackaged
  try { return /menuentry '[^']*Windows/.test(fs.readFileSync('/boot/grub/grub.cfg', 'utf8')) } catch { return false }
})

app.whenReady().then(() => {
  // 1.12: Fensterrahmen und App-Design im D.I.R.K.-Stil, Apps aus dem Netz per Klick installieren (nur Linux)
  require('./linux-look').apply().catch(() => {})
  // Wallpaper Engine: Videos aus dem Steam-Workshop als Hintergrund (siehe wallengine.js)
  protocol.handle('dirkwe', req => wallEngine.serve(req))
  ipcMain.handle('sys:weList', () => wallEngine.list())
  ipcMain.handle('sys:weSelected', () => wallEngine.selected())
  ipcMain.handle('sys:weScene', (e, o) => wallEngine.sceneStart(o || {})); ipcMain.handle('sys:weSceneStop', () => wallEngine.sceneStop())
  // App Wallpaper Engine starten (laeuft in Steam, unter Linux ueber Proton)
  ipcMain.handle('sys:weOpen', () => shell.openExternal('steam://rungameid/431960').then(() => true, () => false))
  protocol.handle('dirkw', req => {
    const u = new URL(req.url), id = decodeURIComponent(u.pathname.slice(1)), w = (cfg.custom || {})[id]
    if (u.hostname !== 'w' || !w) return new Response('Widget nicht gefunden', { status: 404 })
    return new Response(widgetDoc(w, u.searchParams), { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': WIDGET_CSP } })
  })
  create()
  // Downloads: Link -> Ordner Downloads, mit Fortschritt (siehe downloads.js)
  const dl = require('./downloads')({ getWin: () => win })
  ipcMain.handle('sys:dlStart', (e, url) => dl.start(url)); ipcMain.handle('sys:dlState', () => dl.state()); ipcMain.handle('sys:dlCancel', (e, id) => dl.cancel(id))

  // ---- 1.7: Ausschneiden, Bildschirm teilen, Datenschutz, Anpassen ----
  const send = m => { if (win && !win.isDestroyed()) win.webContents.send('ctl', m) }
  async function grab () {
    const d = screen.getPrimaryDisplay(), size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) }
    const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size })
    return s[0] ? s[0].thumbnail.toDataURL() : null
  }
  // Ausschneiden: erst das Bild machen, dann D.I.R.K. nach vorne holen und den Bereich waehlen lassen
  async function snip (delay = 0) {
    if (delay) await new Promise(r => setTimeout(r, Math.min(10, delay) * 1000))
    const img = await grab(); if (!img || !win) return false
    send({ snip: { img } }); win.show(); win.focus(); return true
  }
  const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
  ipcMain.handle('sys:grab', () => grab())
  ipcMain.handle('sys:snipAgain', (e, delay) => snip(+delay || 0))
  ipcMain.handle('sys:clipImage', (e, data) => { if (!IMG.test(data || '')) return false; clipboard.writeImage(nativeImage.createFromDataURL(data)); return true })
  ipcMain.handle('sys:clipClear', () => { clipboard.clear(); return true })
  ipcMain.handle('sys:saveImage', async (e, data) => {
    if (!IMG.test(data || '') || data.length > 60e6) return { ok: false }
    const dir = path.join(app.getPath('pictures'), 'Bildschirmfotos'); fs.mkdirSync(dir, { recursive: true })
    const t = new Date(), pad = n => String(n).padStart(2, '0')
    const p = path.join(dir, `Ausschnitt ${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}-${pad(t.getMinutes())}-${pad(t.getSeconds())}.png`)
    fs.writeFileSync(p, nativeImage.createFromDataURL(data).toPNG()); return { ok: true, path: p }
  })
  // eigenes Hintergrundbild: liegt als Datei im D.I.R.K.-Datenordner, nicht in der Einstellungsdatei
  // 4K und groesser: das Bild liegt als echte Datei im Datenordner und kommt ueber dirkbg:// (bis 80 MB)
  const WALL_OLD = path.join(app.getPath('userData'), 'hintergrund.txt'), WALL = path.join(app.getPath('userData'), 'hintergrund.bin'), WALL_TYPE = WALL + '.typ'
  try { const old = fs.readFileSync(WALL_OLD, 'utf8'), m = old.match(/^data:(image\/(png|jpeg|webp));base64,/); if (m) { fs.writeFileSync(WALL, Buffer.from(old.slice(m[0].length), 'base64')); fs.writeFileSync(WALL_TYPE, m[1]) } fs.unlinkSync(WALL_OLD) } catch {}
  protocol.handle('dirkbg', () => { try { return new Response(fs.readFileSync(WALL), { headers: { 'content-type': fs.readFileSync(WALL_TYPE, 'utf8') } }) } catch { return new Response('', { status: 404 }) } })
  ipcMain.handle('sys:wallGet', () => { try { return 'dirkbg://bild/hintergrund?v=' + Math.round(fs.statSync(WALL).mtimeMs) } catch { return null } })
  ipcMain.handle('sys:wallSet', (e, data) => {
    if (data === null) { try { fs.unlinkSync(WALL); fs.unlinkSync(WALL_TYPE) } catch {} return true }
    const m = /^data:(image\/(png|jpeg|webp));base64,/.exec(data || ''); if (!m || data.length > 110e6) return false
    fs.writeFileSync(WALL, Buffer.from(data.slice(m[0].length), 'base64')); fs.writeFileSync(WALL_TYPE, m[1]); return true
  })
  // Bildschirm teilen (siehe share.js). Bildschirm-Aufnahme fuer WebRTC nur, solange Teilen an ist.
  const sh = require('./share')({ send })
  // Updates fuer D.I.R.K. selbst (siehe updater.js)
  const up = require('./updater')({ send })
  // Wallpaper Engine: Auswahl in der App beobachten, D.I.R.K. zeigt sie dann an
  wallEngine.watch(send)
  ipcMain.handle('sys:updCheck', () => up.check().then(c => { delete c.m; return c })); ipcMain.handle('sys:updInstall', () => up.install()); ipcMain.handle('sys:updUndo', () => up.undo()); ipcMain.handle('sys:updState', () => up.state()); ipcMain.handle('sys:updRestart', () => up.restart())
  ipcMain.handle('sys:pkgMissing', () => up.pkgMissing()); ipcMain.handle('sys:pkgInstall', () => up.pkgInstall())
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    if (!sh.status().on || req.frame !== win.webContents.mainFrame) return cb({})
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb(s[0] ? { video: s[0] } : {}), () => cb({}))
  })
  ipcMain.handle('sys:shareStart', () => sh.start()); ipcMain.handle('sys:shareStop', () => sh.stop()); ipcMain.handle('sys:shareStatus', () => sh.status())
  ipcMain.handle('sys:shareDecide', (e, o) => sh.decide(o.id, o.ok)); ipcMain.handle('sys:shareKick', (e, id) => sh.kick(id))
  ipcMain.handle('sys:shareOffer', (e, o) => o && o.offer && o.offer.type === 'offer' && typeof o.offer.sdp === 'string' ? sh.offer(o.id, { type: 'offer', sdp: o.offer.sdp }) : false)
  // Datenschutz
  ipcMain.handle('sys:forget', () => { delete cfg.session; saveCfg(); return true })
  ipcMain.handle('sys:lockSet', (e, min) => {
    min = Math.max(0, Math.min(120, Math.round(+min || 0))); cfg.lockMin = min; saveCfg()
    if (WIN) return { ok: true, test: true }
    const p = spawn('xset', min ? ['s', String(min * 60), String(min * 60)] : ['s', 'off'], { stdio: 'ignore' }); p.on('error', () => {}); return { ok: true }
  })
  if (!WIN) { const m = cfg.lockMin ?? 10, p = spawn('xset', m ? ['s', String(m * 60), String(m * 60)] : ['s', 'off'], { stdio: 'ignore' }); p.on('error', () => {}) }
  // Einstellungen sichern und laden (nur Aussehen und Schreibtisch, keine Gespraeche)
  const KEEP = ['theme', 'look', 'widgets', 'sizes', 'custom', 'lockMin', 'privacy']
  ipcMain.handle('sys:cfgExport', () => {
    const out = { 'D.I.R.K.': app.getVersion() }; for (const k of KEEP) if (cfg[k] !== undefined) out[k] = cfg[k]
    const p = path.join(app.getPath('documents'), 'D.I.R.K. Einstellungen.json'); fs.writeFileSync(p, JSON.stringify(out, null, 2)); return p
  })
  ipcMain.handle('sys:cfgImport', (e, o) => { if (!o || typeof o !== 'object' || !o['D.I.R.K.']) return false; for (const k of KEEP) if (o[k] !== undefined) cfg[k] = o[k]; saveCfg(); return cfg })
  globalShortcut.register('Super+Shift+S', () => snip()); globalShortcut.register('Control+Alt+S', () => snip())
  // dirkctl: Claude (und das Terminal) koennen das System steuern, siehe ctl.js
  require('./ctl')({ api: sys.api, listApps, openApp, getWin: () => win, getCfg: () => cfg, dl, snip, share: sh, setCfg: p => { cfg = { ...cfg, ...p }; saveCfg(); return cfg }, power })
  // Strg+Alt+D: D.I.R.K. nach vorne holen
  globalShortcut.register('Control+Alt+D', () => { if (win) { win.show(); win.focus() } })
})
app.on('window-all-closed', () => app.quit())
