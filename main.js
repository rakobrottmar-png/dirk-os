// D.I.R.K. - Oberflaeche. Laeuft unter Linux als eigene Desktop-Sitzung, unter Windows zum Testen.
const { app, BrowserWindow, ipcMain, shell, globalShortcut } = require('electron')
const path = require('path'), fs = require('fs'), os = require('os')
const { spawn } = require('child_process')

const WIN = process.platform === 'win32'
// Datenordner bleibt "D.I.R.K. OS", damit Widgets, Kunden, Gewohnheiten und das Claude-Gespraech erhalten bleiben
app.setPath('userData', path.join(app.getPath('appData'), 'D.I.R.K. OS'))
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
function listApps () {
  if (appCache) return appCache
  const out = new Map()
  if (WIN) {
    const dirs = [path.join(os.homedir(), 'Desktop'), path.join(process.env.APPDATA || '', 'Microsoft\\Windows\\Start Menu\\Programs'), path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs')]
    const rec = (d, depth) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
      for (const e of l) { const p = path.join(d, e.name)
        if (e.isDirectory() && depth < 3) rec(p, depth + 1)
        else if (/\.(lnk|url)$/i.test(e.name)) { const n = e.name.replace(/\.(lnk|url)$/i, ''); if (!/uninstall|deinstall|readme|hilfe|help|website|release notes/i.test(n) && !out.has(n.toLowerCase())) out.set(n.toLowerCase(), { name: n, id: p }) } } }
    dirs.forEach(d => rec(d, 0))
  } else {
    const dirs = ['/usr/share/applications', path.join(os.homedir(), '.local/share/applications'), '/var/lib/flatpak/exports/share/applications']
    for (const d of dirs) { let l = []; try { l = fs.readdirSync(d) } catch { continue }
      for (const f of l.filter(x => x.endsWith('.desktop'))) {
        let t = ''; try { t = fs.readFileSync(path.join(d, f), 'utf8').split(/\n\[/)[0] } catch { continue }
        const get = k => (t.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1]
        if (get('NoDisplay') === 'true' || get('Type') !== 'Application' || !get('Exec')) continue
        const n = get('Name[de]') || get('Name'); if (!out.has(n.toLowerCase())) out.set(n.toLowerCase(), { name: n, id: path.join(d, f), exec: get('Exec').replace(/ ?%[a-zA-Z]/g, '') })
      } }
  }
  appCache = [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return appCache
}
function openApp (id) {
  const a = listApps().find(x => x.id === id); if (!a) return false
  if (WIN) shell.openPath(a.id)
  else { const p = spawn(a.exec, { shell: true, detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref() }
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
    fullscreen: !process.env.DIRK_SHOT, width: 1440, height: 900, frame: false, backgroundColor: '#05070d', show: false,
    icon: path.join(__dirname, 'renderer', 'logo.png'),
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
ipcMain.handle('app:open', (e, id) => openApp(id))
ipcMain.handle('app:icon', (e, id) => appIcon(id))
ipcMain.handle('weather', () => weather())
function power (what) {
  if (what === 'leave') { if (!WIN) try { fs.writeFileSync('/tmp/dirk-os-quit', '1') } catch {} ; return app.quit() }
  const cmds = WIN ? { off: 'shutdown /s /t 0', restart: 'shutdown /r /t 0', lock: 'rundll32.exe user32.dll,LockWorkStation' }
                   : { off: 'systemctl poweroff', restart: 'systemctl reboot', lock: 'loginctl lock-session' }
  if (cmds[what]) spawn(cmds[what], { shell: true, detached: true, stdio: 'ignore' }).unref()
}
ipcMain.handle('power', (e, what) => power(what))

app.whenReady().then(() => {
  create()
  // dirkctl: Claude (und das Terminal) koennen das System steuern, siehe ctl.js
  require('./ctl')({ api: sys.api, listApps, openApp, getWin: () => win, getCfg: () => cfg, power })
  // Strg+Alt+D: D.I.R.K. nach vorne holen
  globalShortcut.register('Control+Alt+D', () => { if (win) { win.show(); win.focus() } })
})
app.on('window-all-closed', () => app.quit())
