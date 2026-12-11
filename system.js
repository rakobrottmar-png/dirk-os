// D.I.R.K. System: Einstellungen, Dateien, Speicher, Apps.
// Unter Linux (dem echten D.I.R.K.-System) funktioniert alles. Unter Windows laeuft es nur zum Testen, manches nur zum Ansehen.
// Befehle laufen immer mit festen Argumenten (execFile, keine Shell), Eingaben werden nie als Befehl ausgefuehrt.
const { ipcMain, shell, app } = require('electron')
const path = require('path'), fs = require('fs'), fsp = fs.promises, os = require('os')
const { execFile, spawn } = require('child_process')

const WIN = process.platform === 'win32'
// nmcli antwortet sonst auf Deutsch ("ja" statt "yes"): dann stand oben faelschlich "Offline" (1.12)
const runEnv = cmd => cmd === 'nmcli' ? { ...process.env, LC_ALL: 'C' } : process.env
const run = (cmd, args, timeout = 8000) => new Promise(res => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 16e6, env: runEnv(cmd) }, (err, out, eo) =>
  res({ ok: !err, out: String(out || ''), err: String(eo || (err && err.message) || '').trim() })))
const ps = cmd => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], 12000)
const nope = { unsupported: true }
const isAbs = p => typeof p === 'string' && path.isAbsolute(p) && !p.includes('\0')

// Sichtbares Terminal fuer Dinge, die ein Passwort brauchen (sudo). Der Nutzer tippt es dort selbst und bestaetigt selbst.
function terminal (args) {
  if (WIN) return false
  const p = spawn('x-terminal-emulator', ['-e', ...args], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); return true
}

// ---------- System ----------
function info () {
  const c = os.cpus()
  return {
    name: 'D.I.R.K.', version: app.getVersion(), test: WIN,
    base: WIN ? 'Testversion' : 'Linux-Kern ' + os.release(),
    host: os.hostname(), user: os.userInfo().username, cpu: c[0] ? c[0].model.replace(/\s+/g, ' ').trim() : '', cores: c.length,
    ram: os.totalmem(), ramFree: os.freemem(), up: os.uptime(), arch: os.arch()
  }
}

// ---------- WLAN ----------
const splitT = l => l.split(/(?<!\\):/).map(s => s.replace(/\\:/g, ':'))
async function wifi () {
  if (WIN) {
    const cur = (await run('netsh', ['wlan', 'show', 'interfaces'])).out
    const ssid = (cur.match(/^\s*SSID\s*:\s*(.+)$/m) || [])[1], sig = (cur.match(/^\s*(Signal)\s*:\s*(\d+)/m) || [])[2]
    const list = (await run('netsh', ['wlan', 'show', 'networks', 'mode=bssid'])).out
    const nets = []; let n = null
    for (const l of list.split(/\r?\n/)) {
      const s = l.match(/^SSID \d+ : (.*)$/); if (s) { n = { ssid: s[1].trim(), signal: 0, secure: true }; if (n.ssid) nets.push(n); continue }
      const g = l.match(/^\s*Signal\s*:\s*(\d+)/); if (g && n) n.signal = Math.max(n.signal, +g[1])
      const a = l.match(/^\s*(Authentifizierung|Authentication)\s*:\s*(.*)$/); if (a && n) n.secure = !/open|offen/i.test(a[2])
    }
    nets.forEach(x => x.active = x.ssid === (ssid || '').trim())
    if (ssid && !nets.find(x => x.active)) nets.unshift({ ssid: ssid.trim(), signal: +sig || 0, secure: true, active: true })
    return { on: true, nets: nets.sort((a, b) => b.active - a.active || b.signal - a.signal), readOnly: true }
  }
  const radio = (await run('nmcli', ['radio', 'wifi'])).out.trim()
  const r = await run('nmcli', ['-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list', '--rescan', 'auto'], 15000)
  if (!r.ok && !radio) return { error: 'WLAN-Verwaltung (NetworkManager) nicht gefunden.' }
  const seen = new Map()
  for (const l of r.out.split('\n').filter(Boolean)) {
    const [use, ssid, sig, sec] = splitT(l); if (!ssid) continue
    const o = { ssid, signal: +sig || 0, secure: !!sec && sec !== '--', active: use === '*' }
    const old = seen.get(ssid); if (!old || o.active || o.signal > old.signal) seen.set(ssid, o)
  }
  return { on: radio === 'enabled', nets: [...seen.values()].sort((a, b) => b.active - a.active || b.signal - a.signal) }
}
async function wifiSet (o) {
  if (WIN) return nope
  if (typeof o.on === 'boolean') return run('nmcli', ['radio', 'wifi', o.on ? 'on' : 'off'])
  if (o.disconnect) { const d = (await run('nmcli', ['-t', '-f', 'DEVICE,TYPE', 'dev'])).out.split('\n').map(splitT).find(x => x[1] === 'wifi'); return d ? run('nmcli', ['dev', 'disconnect', d[0]]) : { ok: false } }
  if (typeof o.ssid !== 'string' || !o.ssid) return { ok: false }
  // Passwort kommt aus dem Eingabefeld des Nutzers und geht direkt an NetworkManager
  const args = ['dev', 'wifi', 'connect', o.ssid]; if (o.pw) args.push('password', String(o.pw)); if (o.hidden) args.push('hidden', 'yes')
  const r = await run('nmcli', args, 30000)
  return { ok: r.ok, err: r.ok ? '' : (/Secrets were required|password/i.test(r.err) ? 'Falsches Passwort.' : r.err) }
}

// ---------- Bluetooth ----------
async function bt () {
  if (WIN) {
    const r = await ps("Get-PnpDevice -Class Bluetooth -PresentOnly | Where-Object { $_.FriendlyName -notmatch 'Enumerator|Adapter|Protocol|Service|RFCOMM|LE Generic|Avrcp|Transport|Wireless Bluetooth' } | ForEach-Object { $_.FriendlyName + '|' + $_.Status }")
    return { on: true, readOnly: true, devices: r.out.split(/\r?\n/).filter(Boolean).map(l => { const [name, st] = l.split('|'); return { name, mac: '', paired: true, connected: st === 'OK' } }) }
  }
  const show = await run('bluetoothctl', ['show'])
  if (!show.ok || !show.out.trim()) return { error: 'Kein Bluetooth gefunden.' }
  const on = /Powered: yes/.test(show.out)
  let list = (await run('bluetoothctl', ['devices', 'Paired'])).out
  if (!list.trim()) list = (await run('bluetoothctl', ['paired-devices'])).out
  const devices = []
  for (const l of list.split('\n')) {
    const m = l.match(/^Device ([0-9A-F:]{17}) (.*)$/i); if (!m) continue
    const i = (await run('bluetoothctl', ['info', m[1]])).out
    devices.push({ mac: m[1], name: m[2], paired: true, connected: /Connected: yes/.test(i) })
  }
  return { on, devices }
}
const MAC = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/i
async function btSet (o) {
  if (WIN) return nope
  if (typeof o.on === 'boolean') return run('bluetoothctl', ['power', o.on ? 'on' : 'off'])
  if (o.scan) {
    await run('bluetoothctl', ['--timeout', '8', 'scan', 'on'], 12000)
    const all = (await run('bluetoothctl', ['devices'])).out
    return { found: all.split('\n').map(l => l.match(/^Device ([0-9A-F:]{17}) (.*)$/i)).filter(Boolean).map(m => ({ mac: m[1], name: m[2] })).filter(d => !/^([0-9A-F]{2}-){5}/i.test(d.name)) }
  }
  if (!MAC.test(o.mac || '')) return { ok: false }
  if (o.do === 'pair') { const p = await run('bluetoothctl', ['pair', o.mac], 30000); await run('bluetoothctl', ['trust', o.mac]); const c = await run('bluetoothctl', ['connect', o.mac], 20000); return { ok: p.ok || c.ok } }
  if (o.do === 'connect') return run('bluetoothctl', ['connect', o.mac], 20000)
  if (o.do === 'disconnect') return run('bluetoothctl', ['disconnect', o.mac])
  if (o.do === 'remove') return run('bluetoothctl', ['remove', o.mac])
  return { ok: false }
}

// ---------- Ton ----------
async function sound () {
  if (WIN) return nope
  const r = await run('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@'])
  const m = r.out.match(/Volume:\s*([\d.]+)/); if (!m) return { error: 'Kein Lautsprecher gefunden.' }
  const mic = (await run('wpctl', ['get-volume', '@DEFAULT_AUDIO_SOURCE@'])).out.match(/Volume:\s*([\d.]+)/)
  return { vol: Math.round(+m[1] * 100), muted: /MUTED/.test(r.out), mic: mic ? Math.round(+mic[1] * 100) : null }
}
async function soundSet (o) {
  if (WIN) return nope
  const dev = o.mic ? '@DEFAULT_AUDIO_SOURCE@' : '@DEFAULT_AUDIO_SINK@'
  if (o.mute) return run('wpctl', ['set-mute', dev, 'toggle'])
  const v = Math.max(0, Math.min(150, Math.round(+o.vol || 0)))
  return run('wpctl', ['set-volume', '-l', '1.5', dev, (v / 100).toFixed(2)])
}

// ---------- Bildschirm ----------
async function display () {
  const out = { brightness: null, outputs: [] }
  if (WIN) {
    const b = await ps('(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue).CurrentBrightness')
    if (/^\d+/.test(b.out.trim())) out.brightness = +b.out.trim().split(/\s+/)[0]
    const { screen } = require('electron'); const d = screen.getPrimaryDisplay()
    out.outputs = [{ name: 'Bildschirm 1', current: d.size.width * d.scaleFactor + 'x' + d.size.height * d.scaleFactor, modes: [], readOnly: true }]
    return out
  }
  const b = await run('brightnessctl', ['-m']); const bm = b.out.split(',')
  if (b.ok && bm[3]) out.brightness = parseInt(bm[3])
  const x = (await run('xrandr', ['--query'])).out; let o = null
  for (const l of x.split('\n')) {
    const c = l.match(/^(\S+) connected/); if (c) { o = { name: c[1], current: '', modes: [] }; out.outputs.push(o); continue }
    if (/^\S/.test(l)) { o = null; continue }
    const m = l.match(/^\s+(\d+x\d+)\s+(.*)$/); if (m && o) { o.modes.push(m[1]); if (m[2].includes('*')) o.current = m[1] }
  }
  return out
}
async function displaySet (o) {
  if (o.brightness != null) {
    const v = Math.max(5, Math.min(100, Math.round(+o.brightness)))
    if (WIN) return ps(`Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = ${v} } | Out-Null`)
    return run('brightnessctl', ['set', v + '%'])
  }
  if (WIN) return nope
  if (/^[\w.-]+$/.test(o.output || '') && /^\d+x\d+$/.test(o.mode || '')) return run('xrandr', ['--output', o.output, '--mode', o.mode])
  return { ok: false }
}

// ---------- Datum, Updates, Konto ----------
async function clock () {
  if (WIN) { const z = await run('tzutil', ['/g']); return { tz: z.out.trim(), ntp: true, readOnly: true } }
  const tz = (await run('timedatectl', ['show', '-p', 'Timezone', '--value'])).out.trim()
  const ntp = (await run('timedatectl', ['show', '-p', 'NTP', '--value'])).out.trim() === 'yes'
  return { tz, ntp }
}
async function updates () {
  if (WIN) return nope
  const a = await run('apt', ['list', '--upgradable'], 20000)
  const apt = a.out.split('\n').filter(l => l.includes('/') && !l.startsWith('Listing') && !l.startsWith('Auflistung')).length
  const f = await run('flatpak', ['remote-ls', '--updates', '--columns=application'], 30000)
  return { apt, flatpak: f.ok ? f.out.split('\n').filter(Boolean).length : 0 }
}
// 1.11: vor dem Update ein Sicherungspunkt, wenn Timeshift da ist und es nicht abgeschaltet wurde
function updateNow (snap = true) {
  const pre = snap ? 'if command -v timeshift >/dev/null; then echo "Lege Sicherungspunkt an ..."; sudo timeshift --create --comments "Vor Update" --snapshot-device "$(findmnt -no SOURCE /)" >/dev/null 2>&1 && echo "Sicherungspunkt fertig." || echo "Sicherungspunkt ging nicht, Update laeuft trotzdem."; fi; ' : ''
  return terminal(['sh', '-c', 'echo "D.I.R.K. wird aktualisiert. Dein Passwort eingeben:"; sudo true && ' + '{ ' + pre + 'sudo apt update && sudo apt full-upgrade; }; flatpak update; echo; echo "Fertig. Fenster mit Enter schliessen."; read x'])
}
function passwd () { return terminal(['sh', '-c', 'echo "Passwort aendern:"; passwd; echo "Enter zum Schliessen"; read x']) }

// ---------- Dateien ----------
const HOME = os.homedir()
function places (vault) {
  const pick = (...names) => names.map(n => path.join(HOME, n)).find(p => fs.existsSync(p))
  const list = [
    ['Persönlicher Ordner', HOME, 'home'], ['Schreibtisch', pick('Schreibtisch', 'Desktop'), 'desk'], ['Dokumente', pick('Dokumente', 'Documents'), 'doc'],
    ['Downloads', pick('Downloads'), 'down'], ['Bilder', pick('Bilder', 'Pictures'), 'img'], ['Musik', pick('Musik', 'Music'), 'music'], ['Videos', pick('Videos'), 'video'],
    ['Vault', fs.existsSync(vault) ? vault : null, 'vault']
  ]
  return list.filter(x => x[1]).map(([name, p, ic]) => ({ name, path: p, icon: ic }))
}
async function list (dir, hidden) {
  if (!isAbs(dir)) return { error: 'Ungültiger Ordner' }
  let ents
  try { ents = await fsp.readdir(dir, { withFileTypes: true }) } catch (e) { return { error: e.code === 'EACCES' || e.code === 'EPERM' ? 'Kein Zugriff auf diesen Ordner.' : 'Ordner nicht gefunden.' } }
  const items = []
  for (const e of ents.slice(0, 3000)) {
    if (!hidden && (e.name.startsWith('.') || /^(desktop\.ini|thumbs\.db|ntuser\.)/i.test(e.name) || e.name.startsWith('$'))) continue
    const p = path.join(dir, e.name); let st = null
    try { st = await fsp.stat(p) } catch { continue }
    items.push({ name: e.name, path: p, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: st.mtimeMs, ext: st.isDirectory() ? '' : path.extname(e.name).slice(1).toLowerCase() })
  }
  items.sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name, 'de', { numeric: true }))
  const parent = path.dirname(dir)
  return { dir, parent: parent !== dir ? parent : null, items }
}
const okName = n => typeof n === 'string' && n.trim() && !/[\\/\0]/.test(n) && n !== '.' && n !== '..' && !(WIN && /[<>:"|?*]/.test(n))
async function fileOp (o) {
  try {
    if (o.op === 'open') { if (!isAbs(o.path)) return { ok: false }; const e = await shell.openPath(o.path); return { ok: !e, err: e } }
    if (o.op === 'show') { if (isAbs(o.path)) shell.showItemInFolder(o.path); return { ok: true } }
    if (o.op === 'mkdir') {
      if (!isAbs(o.dir) || !okName(o.name)) return { ok: false, err: 'Ungültiger Name' }
      let n = o.name.trim(), p = path.join(o.dir, n), i = 2; while (fs.existsSync(p)) p = path.join(o.dir, `${n} (${i++})`)
      await fsp.mkdir(p); return { ok: true, path: p }
    }
    if (o.op === 'newfile') {
      if (!isAbs(o.dir) || !okName(o.name)) return { ok: false, err: 'Ungültiger Name' }
      const p = path.join(o.dir, o.name.trim()); if (fs.existsSync(p)) return { ok: false, err: 'Gibt es schon.' }
      await fsp.writeFile(p, '', { flag: 'wx' }); return { ok: true, path: p }
    }
    if (o.op === 'rename') {
      if (!isAbs(o.path) || !okName(o.name)) return { ok: false, err: 'Ungültiger Name' }
      const to = path.join(path.dirname(o.path), o.name.trim()); if (to === o.path) return { ok: true }
      if (fs.existsSync(to)) return { ok: false, err: 'Diesen Namen gibt es hier schon.' }
      await fsp.rename(o.path, to); return { ok: true, path: to }
    }
    if (o.op === 'trash') { // in den Papierkorb, nicht endgueltig loeschen
      for (const p of (o.paths || []).filter(isAbs)) await shell.trashItem(p)
      return { ok: true }
    }
    if (o.op === 'paste') { // kopieren oder verschieben, nie etwas ueberschreiben
      if (!isAbs(o.dir)) return { ok: false }
      for (const src of (o.paths || []).filter(isAbs)) {
        const base = path.basename(src), ext = path.extname(base), stem = ext ? base.slice(0, -ext.length) : base
        let to = path.join(o.dir, base), i = 2
        if (to === src && o.cut) continue
        if ((to + path.sep).startsWith(src + path.sep)) return { ok: false, err: 'Ein Ordner kann nicht in sich selbst.' }
        while (fs.existsSync(to)) to = path.join(o.dir, `${stem} (${i++})${ext}`)
        if (o.cut) { try { await fsp.rename(src, to) } catch (e) { if (e.code !== 'EXDEV') throw e; await fsp.cp(src, to, { recursive: true, errorOnExist: true, force: false }); await shell.trashItem(src) } }
        else await fsp.cp(src, to, { recursive: true, errorOnExist: true, force: false })
      }
      return { ok: true }
    }
  } catch (e) { return { ok: false, err: e.code === 'EACCES' || e.code === 'EPERM' ? 'Keine Berechtigung.' : e.message } }
  return { ok: false }
}

// ---------- Speicher ----------
async function drives () {
  const out = []
  if (WIN) {
    for (const L of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const root = L + ':\\'; if (!fs.existsSync(root)) continue
      try { const s = await fsp.statfs(root); const total = s.blocks * s.bsize; if (total) out.push({ name: 'Laufwerk ' + L + ':', path: root, total, free: s.bavail * s.bsize }) } catch {}
    }
    return out
  }
  let m = ''; try { m = fs.readFileSync('/proc/mounts', 'utf8') } catch {}
  const seen = new Set()
  for (const l of m.split('\n')) {
    const [dev, mnt, type] = l.split(' '); if (!dev || !dev.startsWith('/dev/') || /loop|squash/.test(dev + type) || seen.has(dev)) continue
    const target = mnt.replace(/\\040/g, ' '); if (target.startsWith('/boot')) continue
    seen.add(dev)
    try { const s = await fsp.statfs(target); out.push({ name: target === '/' ? 'System' : path.basename(target), path: target, total: s.blocks * s.bsize, free: s.bavail * s.bsize, dev }) } catch {}
  }
  return out
}
// Groesse von Ordnern zaehlen (mit Zeitlimit, damit nichts haengt). Merkt sich die groessten Dateien.
async function sizeOf (dir, deadline, big) {
  let total = 0, stack = [dir]
  while (stack.length) {
    if (Date.now() > deadline) return { total, partial: true }
    const d = stack.pop(); let ents
    try { ents = await fsp.readdir(d, { withFileTypes: true }) } catch { continue }
    for (const e of ents) {
      const p = path.join(d, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) { if (!/^(node_modules|\.git)$/.test(e.name) || stack.length < 5000) stack.push(p); continue }
      try { const s = await fsp.stat(p); total += s.size; if (s.size > 50e6) { big.push({ name: e.name, path: p, size: s.size }); big.sort((a, b) => b.size - a.size); big.length = Math.min(big.length, 12) } } catch {}
    }
  }
  return { total, partial: false }
}
async function storage (vault) {
  const deadline = Date.now() + 9000, big = [], cats = []
  for (const pl of places(vault).filter(p => p.icon !== 'home' && p.icon !== 'vault')) { const s = await sizeOf(pl.path, deadline, big); cats.push({ name: pl.name, path: pl.path, size: s.total, partial: s.partial }) }
  const trashDir = WIN ? null : path.join(HOME, '.local/share/Trash')
  const trash = trashDir && fs.existsSync(trashDir) ? (await sizeOf(path.join(trashDir, 'files'), deadline + 2000, [])).total : null
  return { drives: await drives(), cats, big, trash, partial: Date.now() > deadline }
}
async function emptyTrash () {
  if (WIN) return nope
  const r = await run('gio', ['trash', '--empty'])
  if (r.ok) return { ok: true }
  const t = path.join(HOME, '.local/share/Trash')
  for (const sub of ['files', 'info']) { try { await fsp.rm(path.join(t, sub), { recursive: true, force: true }); await fsp.mkdir(path.join(t, sub)) } catch {} }
  return { ok: true }
}

// ---------- Apps: laufende Programme, Store ----------
async function procs () {
  if (WIN) {
    const r = await run('tasklist', ['/fo', 'csv', '/nh'])
    const map = new Map()
    for (const l of r.out.split(/\r?\n/)) {
      const c = l.match(/"([^"]*)"/g); if (!c || c.length < 5) continue
      const [name, pid, , , mem] = c.map(x => x.slice(1, -1)); const kb = parseInt(mem.replace(/\D/g, '')) || 0
      const k = name.toLowerCase(), o = map.get(k) || { name: name.replace(/\.exe$/i, ''), pids: [], mem: 0, cpu: null }
      o.pids.push(+pid); o.mem += kb * 1024; map.set(k, o)
    }
    return [...map.values()].sort((a, b) => b.mem - a.mem).slice(0, 40)
  }
  const r = await run('ps', ['-u', os.userInfo().username, '-o', 'pid=,rss=,pcpu=,comm='])
  const map = new Map()
  for (const l of r.out.split('\n')) {
    const m = l.trim().match(/^(\d+)\s+(\d+)\s+([\d.]+)\s+(.+)$/); if (!m) continue
    const k = m[4], o = map.get(k) || { name: k, pids: [], mem: 0, cpu: 0 }
    o.pids.push(+m[1]); o.mem += +m[2] * 1024; o.cpu += +m[3]; map.set(k, o)
  }
  return [...map.values()].sort((a, b) => b.mem - a.mem).slice(0, 40)
}
function kill (pids) {
  const mine = new Set([process.pid, process.ppid])
  let n = 0
  for (const pid of (pids || []).map(Number)) { if (!pid || mine.has(pid)) continue; try { process.kill(pid); n++ } catch {} }
  return { ok: n > 0, n }
}
async function store (q) {
  if (WIN) return nope
  if (typeof q !== 'string' || q.trim().length < 2) return { apps: [] }
  const r = await run('flatpak', ['search', '--columns=name,description,application', q.trim()], 20000)
  if (!r.ok) return { error: 'App-Laden (Flathub) nicht erreichbar.' }
  return { apps: r.out.split('\n').filter(Boolean).map(l => l.split('\t')).filter(x => x[2]).slice(0, 30).map(([name, desc, id]) => ({ name, desc, id })) }
}
const APPID = /^[A-Za-z0-9._-]+$/
function storeInstall (id) { if (WIN || !APPID.test(id || '')) return false; return terminal(['sh', '-c', 'flatpak install --user flathub "$1"; echo; echo "Fertig. Enter zum Schliessen."; read x', 'x', id]) }
// ---------- Musik: jedes Programm mit Medien-Steuerung (Spotify, Firefox, VLC, mpv) ueber playerctl/MPRIS ----------
const artCache = new Map()
async function artData (url) {
  if (!/^https:\/\//.test(url || '')) return ''
  if (artCache.has(url)) return artCache.get(url)
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) })
    const type = r.headers.get('content-type') || 'image/jpeg'
    if (!r.ok || !/^image\//.test(type)) return ''
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 2e6) return ''
    const d = 'data:' + type + ';base64,' + buf.toString('base64')
    if (artCache.size > 30) artCache.clear()
    artCache.set(url, d); return d
  } catch { return '' }
}
async function music () {
  if (WIN) return nope
  const r = await run('playerctl', ['metadata', '--format', '{{status}}\t{{playerName}}\t{{artist}}\t{{title}}\t{{mpris:artUrl}}\t{{position}}\t{{mpris:length}}'], 3000)
  if (/ENOENT/.test(r.err)) return { none: true, missing: true }
  const line = r.out.split('\n').find(l => l.trim())
  if (!r.ok || !line) return { none: true }
  const [status, player, artist, title, art, pos, len] = line.split('\t')
  return { playing: status === 'Playing', status, player, artist, title, art: await artData(art), pos: (+pos || 0) / 1e6, len: (+len || 0) / 1e6 }
}
async function musicCtl (o) {
  if (WIN) return nope
  const c = { play: 'play-pause', pause: 'pause', weiter: 'next', zurueck: 'previous', stop: 'stop' }[o && o.do]
  if (!c) return { ok: false }
  return run('playerctl', [c], 3000)
}

// ---------- Fenster anderer Programme (Firefox, Spotify ...) fuer die Taskleiste ----------
const WID = /^0x[0-9a-f]{1,10}$/i
async function windows () {
  if (WIN) return nope
  const r = await run('wmctrl', ['-lpx'], 3000)
  if (!r.ok) return { list: [], missing: /ENOENT/.test(r.err) }
  const act = (await run('xdotool', ['getactivewindow'], 2000)).out.trim()
  const list = []
  for (const l of r.out.split('\n')) {
    // Fenster-ID, Arbeitsflaeche, Prozess, Klasse, Rechner, Titel
    const m = l.match(/^(0x[0-9a-f]+)\s+(-?\d+)\s+(\d+)\s+(\S+)\s+\S+\s*(.*)$/i); if (!m) continue
    if (m[2] === '-1' || +m[3] === process.pid) continue // Leisten und D.I.R.K. selbst
    list.push({ id: m[1], pid: +m[3], cls: m[4].split('.').pop(), title: m[5] || m[4].split('.').pop(), active: act !== '' && parseInt(m[1], 16) === +act })
  }
  return { list }
}
async function windowAct (o) {
  if (WIN) return nope
  if (!o || !WID.test(o.id || '')) return { ok: false }
  if (o.do === 'focus') return run('wmctrl', ['-ia', o.id])
  if (o.do === 'close') return run('wmctrl', ['-ic', o.id])
  if (o.do === 'min') return run('xdotool', ['windowminimize', String(parseInt(o.id, 16))])
  return { ok: false }
}

// ---------- Bildschirmfoto ----------
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}` }
async function screenshot (o = {}) {
  if (WIN) return nope
  const dir = path.join(os.homedir(), 'Bilder', 'Bildschirmfotos'); fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'Bildschirmfoto_' + stamp() + '.png')
  const args = o.area ? ['-s', '-f', file] : o.window ? ['-u', file] : [file]
  const r = await run('scrot', args, o.area ? 60000 : 8000)
  if (!r.ok) return { ok: false, err: /ENOENT/.test(r.err) ? 'Programm scrot fehlt.' : r.err }
  run('notify-send', ['-a', 'D.I.R.K.', 'Bildschirmfoto gespeichert', path.basename(file)])
  return { ok: true, file }
}

// ---------- Akku ----------
async function battery () {
  if (WIN) {
    const r = await run('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus,EstimatedRunTime | ConvertTo-Json'], 8000)
    let b; try { b = JSON.parse(r.out) } catch { return { none: true } }
    if (!b) return { none: true }
    const st = +b.BatteryStatus, charging = [2, 6, 7, 8, 9].includes(st)
    return { level: +b.EstimatedChargeRemaining || 0, status: st === 3 ? 'Full' : charging ? 'Charging' : 'Discharging', minutes: !charging && b.EstimatedRunTime < 10000 ? +b.EstimatedRunTime : null }
  }
  try {
    const b = fs.readdirSync('/sys/class/power_supply').find(x => /^BAT/.test(x)); if (!b) return { none: true }
    const rd = f => { try { return fs.readFileSync(path.join('/sys/class/power_supply', b, f), 'utf8').trim() } catch { return '' } }
    const status = rd('status'), now = +rd('energy_now') || +rd('charge_now'), full = +rd('energy_full') || +rd('charge_full'), pw = +rd('power_now') || +rd('current_now')
    const minutes = pw > 0 ? Math.round((status === 'Charging' ? (full - now) : now) / pw * 60) : null
    return { level: +rd('capacity') || 0, status, minutes }
  } catch { return { none: true } }
}
// Grafikkarten: was steckt drin und welcher Treiber laeuft
async function gpuInfo () {
  if (WIN) {
    const r = await run('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion | ConvertTo-Json'], 8000)
    let l; try { l = JSON.parse(r.out) } catch { l = [] }
    return { test: true, gpus: [].concat(l || []).map(g => ({ name: g.Name, driver: 'Windows ' + (g.DriverVersion || '') })) }
  }
  const r = await run('lspci', ['-k'])
  const gpus = []; let cur = null
  for (const line of r.out.split('\n')) {
    if (/VGA compatible|3D controller|Display controller/.test(line)) { cur = { name: line.replace(/^.*?: /, ''), driver: '' }; gpus.push(cur) }
    else if (cur && /Kernel driver in use:/.test(line)) cur.driver = line.split(':')[1].trim()
    else if (/^\S/.test(line)) cur = null
  }
  const nvidia = gpus.some(g => /nvidia/i.test(g.name)), nvOk = fs.existsSync('/proc/driver/nvidia')
  return { gpus, nvidia, nvOk, prime: fs.existsSync('/usr/local/bin/prime-run') }
}
// Verbindung fuer das Symbol oben: WLAN mit Signal und Name, Kabel oder nichts
async function netNow () {
  if (WIN) {
    const o = (await run('netsh', ['wlan', 'show', 'interfaces'])).out
    const ssid = (o.match(/^\s*SSID\s*:\s*(.+)$/m) || [])[1], sig = (o.match(/^\s*Signal\s*:\s*(\d+)/m) || [])[1], conn = /^\s*(State|Status)\s*:\s*(connected|verbunden)/mi.test(o)
    return conn && ssid ? { type: 'wifi', ssid: ssid.trim(), signal: +sig || 0 } : { type: 'none' }
  }
  const d = (await run('nmcli', ['-t', '-f', 'TYPE,STATE', 'dev'])).out.split('\n').map(splitT)
  const w = (await run('nmcli', ['-t', '-f', 'ACTIVE,SSID,SIGNAL', 'dev', 'wifi'])).out.split('\n').map(splitT).find(x => x[0] === 'yes')
  if (w) return { type: 'wifi', ssid: w[1], signal: +w[2] || 0 }
  if (d.some(x => x[0] === 'ethernet' && x[1] === 'connected')) return { type: 'lan' }
  return { type: 'none', wifiOff: d.some(x => x[0] === 'wifi' && /unavailable|disabled/.test(x[1])) }
}
// WLAN reparieren: Funk entsperren, WLAN an, NetworkManager neu starten (Passwort im Terminal)
function wifiFix () {
  if (WIN) return nope
  return { ok: terminal(['sh', '-c', 'echo "WLAN wird repariert. Dein Passwort eingeben:"; sudo rfkill unblock wifi; sudo systemctl restart NetworkManager; sleep 3; nmcli radio wifi on; nmcli dev wifi rescan; echo; nmcli -f DEVICE,STATE dev; echo; echo "Fertig. Enter zum Schliessen."; read x']) }
}

// ---------- Sicherung: Vault auf ein Laufwerk kopieren (z. B. USB-Stick) ----------
async function backup (o, vault) {
  const target = o && o.target
  const ds = await drives()
  const d = ds.find(x => x.path === target)
  if (!d) return { ok: false, err: 'Dieses Laufwerk gibt es nicht.' }
  const sys = WIN ? (process.env.SystemDrive || 'C:') + '\\' : '/'
  if (path.resolve(d.path) === path.resolve(sys) || (!WIN && !/^\/(media|run\/media|mnt)\//.test(d.path))) return { ok: false, err: 'Bitte ein externes Laufwerk wählen (USB-Stick oder Festplatte), nicht das System.' }
  if (!fs.existsSync(vault)) return { ok: false, err: 'Vault-Ordner nicht gefunden.' }
  const dest = path.join(d.path, 'D.I.R.K. Sicherung', path.basename(vault) + ' ' + stamp())
  let n = 0
  try {
    await fsp.cp(vault, dest, { recursive: true, errorOnExist: false, force: false, filter: s => { const b = path.basename(s); if (b === '.git' || b === '.trash' || b === 'node_modules') return false; n++; return true } })
  } catch (e) { return { ok: false, err: e.message, dest } }
  return { ok: true, dest, n }
}

// ---------- Spiele ----------
// Welche Spiele-Apps schon da sind und ob eine NVIDIA-Grafikkarte ihren Treiber hat
async function games () {
  if (WIN) return nope
  const l = await run('flatpak', ['list', '--app', '--columns=application'])
  const pci = (await run('lspci', [])).out
  return { installed: l.out.split(/\r?\n/).map(x => x.trim()).filter(Boolean), nvidia: /NVIDIA/i.test(pci), nvidiaDriver: fs.existsSync('/proc/driver/nvidia/version') }
}
// Xbox Cloud Gaming: laeuft in Chromium-Browsern, nicht in Firefox
function xcloud () {
  const url = 'https://www.xbox.com/play'
  if (WIN) return shell.openExternal(url)
  const p = spawn('chromium', [url], { detached: true, stdio: 'ignore' }); p.on('error', () => shell.openExternal(url)); p.unref(); return true
}
// NVIDIA-Treiber aus Debian (non-free). Laeuft sichtbar im Terminal, Passwort tippt der Nutzer
function gpuDriver () {
  if (WIN) return false
  return terminal(['sh', '-c', 'echo "NVIDIA-Grafiktreiber installieren (fuer Spiele). Dein Passwort eingeben:"; sudo apt update && sudo apt install -y linux-headers-amd64 nvidia-driver firmware-misc-nonfree && echo && echo "Fertig. Bitte den PC neu starten."; echo "Enter zum Schliessen."; read x'])
}
async function uninstall (desktopFile) {
  if (WIN || !isAbs(desktopFile) || !desktopFile.endsWith('.desktop')) return false
  const fp = desktopFile.match(/flatpak\/exports\/share\/applications\/(.+)\.desktop$/)
  if (fp) return terminal(['sh', '-c', 'flatpak uninstall "$1"; echo; echo "Enter zum Schliessen."; read x', 'x', fp[1]])
  const pkg = (await run('dpkg', ['-S', desktopFile])).out.split(':')[0].trim()
  if (!/^[a-z0-9.+-]+$/.test(pkg)) return false
  return terminal(['sh', '-c', 'echo "$1 entfernen:"; sudo apt remove "$1"; echo; echo "Enter zum Schliessen."; read x', 'x', pkg])
}
// App-Symbole unter Linux: Icon= aus der .desktop-Datei im Symbol-Ordner suchen
function linuxIcon (desktopFile) {
  let t = ''; try { t = fs.readFileSync(desktopFile, 'utf8') } catch { return null }
  const name = (t.match(/^Icon=(.*)$/m) || [])[1]; if (!name) return null
  const cands = path.isAbsolute(name) ? [name] : []
  if (!cands.length) {
    const bases = ['/usr/share/icons/hicolor', path.join(HOME, '.local/share/icons/hicolor'), '/var/lib/flatpak/exports/share/icons/hicolor', path.join(HOME, '.local/share/flatpak/exports/share/icons/hicolor')]
    for (const b of bases) for (const s of ['scalable', '256x256', '128x128', '64x64', '48x48']) for (const e of ['svg', 'png']) cands.push(path.join(b, s, 'apps', name + '.' + e))
    for (const e of ['svg', 'png', 'xpm']) cands.push(path.join('/usr/share/pixmaps', name + '.' + e))
  }
  const f = cands.find(p => fs.existsSync(p)); if (!f || f.endsWith('.xpm')) return null
  try { return 'data:image/' + (f.endsWith('.svg') ? 'svg+xml' : 'png') + ';base64,' + fs.readFileSync(f).toString('base64') } catch { return null }
}


// ---------- 1.7: Datenschutz und Sicherheit ----------
// Liest nur, was ohne Passwort lesbar ist. Aendern geht im sichtbaren Terminal, das Passwort tippt der Nutzer.
async function security (lockMin) {
  if (WIN) return { test: true, lockMin }
  const crypt = (await run('lsblk', ['-rno', 'TYPE'])).out.split('\n').includes('crypt')
  let firewall = null, autoUpd = null
  try { firewall = /^ENABLED=yes/m.test(fs.readFileSync('/etc/ufw/ufw.conf', 'utf8')) } catch {}
  try { autoUpd = /Unattended-Upgrade\s+"1"/.test(fs.readFileSync('/etc/apt/apt.conf.d/20auto-upgrades', 'utf8')) } catch {}
  return { crypt, firewall, autoUpd, lockMin }
}
function secSet (o) {
  if (WIN) return { unsupported: true }
  const end = '; echo; echo "Fertig. Fenster mit Enter schliessen."; read x'
  if (o.firewall !== undefined) return { ok: terminal(['sh', '-c', `echo "Firewall ${o.firewall ? 'einschalten' : 'ausschalten'}. Dein Passwort eingeben:"; sudo ufw ${o.firewall ? 'enable' : 'disable'}` + end]) }
  if (o.autoUpd !== undefined) {
    const v = o.autoUpd ? 1 : 0
    return { ok: terminal(['sh', '-c', `echo "Automatische Sicherheitsupdates ${o.autoUpd ? 'einschalten' : 'ausschalten'}. Dein Passwort eingeben:"; printf 'APT::Periodic::Update-Package-Lists "${v}";\\nAPT::Periodic::Unattended-Upgrade "${v}";\\n' | sudo tee /etc/apt/apt.conf.d/20auto-upgrades >/dev/null && echo Erledigt.` + end]) }
  }
  return { ok: false }
}

// Leistungsmodus (statt Medion Control Center): power-profiles-daemon, Debian 12 Paket 0.12 (geprueft 10.12.2026).
// Leise = power-saver, Ausgewogen = balanced, Leistung = performance (nur wenn der Laptop es kann).
// Unter Windows nur gespielt, die echten Energieeinstellungen bleiben unangetastet.
const PERF = ['power-saver', 'balanced', 'performance']
let perfTest = 'balanced'
async function perf () {
  if (WIN) return { test: true, mode: perfTest, modes: PERF }
  const r = await run('powerprofilesctl', ['list'])
  if (!r.ok) return { error: true }
  const modes = PERF.filter(m => new RegExp('^[ *]*' + m + ':', 'm').test(r.out))
  const cur = (r.out.match(/^\s*\*\s*([a-z-]+):/m) || [])[1] || 'balanced'
  return { mode: cur, modes }
}
async function perfSet (mode) {
  if (!PERF.includes(mode)) return { ok: false }
  if (WIN) { perfTest = mode; return { ok: true, test: true } }
  const r = await run('powerprofilesctl', ['set', mode])
  return { ok: r.ok, err: r.ok ? '' : 'Geht auf diesem Gerät nicht.' }
}

// ---------- 1.11: Energie (Netzschalter, Zuklappen) ----------
// systemd-logind liest /etc/systemd/logind.conf.d/*.conf. Aendern im sichtbaren Terminal, Passwort tippt der Nutzer.
// Gilt ab dem naechsten Neustart (logind wird nicht im laufenden Betrieb neu gestartet, das wuerde die Sitzung beenden).
const LOGIND_DROP = '/etc/systemd/logind.conf.d/dirk.conf'
const POWER_ACT = ['suspend', 'poweroff', 'ignore']
let powerTest = { key: 'poweroff', lid: 'suspend', lidAc: 'suspend' }
function powerCfg () {
  if (WIN) return { test: true, ...powerTest }
  const read = f => { try { return fs.readFileSync(f, 'utf8') } catch { return '' } }
  const t = read('/etc/systemd/logind.conf') + '\n' + read(LOGIND_DROP)
  const get = (k, d) => { const m = [...t.matchAll(new RegExp('^\\s*' + k + '=(\\w+)', 'gm'))]; return m.length ? m[m.length - 1][1] : d }
  const lid = get('HandleLidSwitch', 'suspend')
  return { key: get('HandlePowerKey', 'poweroff'), lid, lidAc: get('HandleLidSwitchExternalPower', lid) }
}
function powerCfgSet (o) {
  const cur = powerCfg(), ok = x => POWER_ACT.includes(x)
  const v = { key: ok(cur.key) ? cur.key : 'poweroff', lid: ok(cur.lid) ? cur.lid : 'suspend', lidAc: ok(cur.lidAc) ? cur.lidAc : 'suspend' }
  for (const k of ['key', 'lid', 'lidAc']) if (o && o[k] !== undefined) { if (!ok(o[k])) return { ok: false }; v[k] = o[k] }
  if (WIN) { powerTest = v; return { ok: true, test: true } }
  const conf = `[Login]\\nHandlePowerKey=${v.key}\\nHandleLidSwitch=${v.lid}\\nHandleLidSwitchExternalPower=${v.lidAc}\\n`
  return { ok: terminal(['sh', '-c', `echo "Energie-Einstellung speichern. Dein Passwort eingeben:"; sudo mkdir -p /etc/systemd/logind.conf.d && printf '${conf}' | sudo tee ${LOGIND_DROP} >/dev/null && echo "Gespeichert. Gilt ab dem naechsten Neustart."; echo; echo "Enter zum Schliessen."; read x`]) }
}

// ---------- 1.11: Sicherungspunkte (Timeshift, rsync-Modus auf der Systempartition) ----------
const TS_DIR = '/timeshift/snapshots', TS_NAME = /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$/
let restoreTest = [{ name: '2026-12-10_21-00-00', note: 'Vor Update' }]
function restorePts () {
  if (WIN) return { test: true, installed: true, list: restoreTest }
  if (!fs.existsSync('/usr/bin/timeshift')) return { installed: false }
  let names
  try { names = fs.readdirSync(TS_DIR).filter(n => TS_NAME.test(n)) } catch { return { installed: true, list: fs.existsSync('/timeshift') ? null : [] } }
  const list = names.sort().reverse().map(name => {
    let note = ''; try { note = JSON.parse(fs.readFileSync(path.join(TS_DIR, name, 'info.json'), 'utf8')).comments || '' } catch {}
    return { name, note }
  })
  return { installed: true, list }
}
async function restoreAct (o) {
  const act = o && o.act, end = '; echo; echo "Enter zum Schliessen."; read x'
  if (WIN) {
    if (act === 'create') { const d = new Date(), p = n => String(n).padStart(2, '0'); restoreTest.unshift({ name: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`, note: 'D.I.R.K.' }) }
    if (act === 'delete') restoreTest = restoreTest.filter(x => x.name !== o.name)
    return { ok: true, test: true }
  }
  if (act === 'install') return { ok: terminal(['sh', '-c', 'echo "Sicherungspunkte einrichten (Timeshift). Dein Passwort eingeben:"; sudo apt update && sudo apt install -y timeshift && echo "Fertig."' + end]) }
  if (act === 'create') {
    const dev = (await run('findmnt', ['-no', 'SOURCE', '/'])).out.trim()
    if (!/^\/dev\/[\w/.-]+$/.test(dev)) return { ok: false }
    return { ok: terminal(['sh', '-c', 'echo "Sicherungspunkt anlegen (beim ersten Mal ein paar Minuten). Dein Passwort eingeben:"; sudo timeshift --create --comments "D.I.R.K." --snapshot-device "$1"' + end, 'x', dev]) }
  }
  if ((act === 'restore' || act === 'delete') && TS_NAME.test(o.name || '')) {
    const txt = act === 'restore' ? 'Zurueck zum Stand $1. Danach startet der PC neu.' : 'Sicherungspunkt $1 loeschen.'
    return { ok: terminal(['sh', '-c', `echo "${txt} Dein Passwort eingeben:"; sudo timeshift --${act} --snapshot "$1"` + end, 'x', o.name]) }
  }
  return { ok: false }
}

module.exports = function register (getCfg) {
  const h = (ch, fn) => ipcMain.handle(ch, (e, ...a) => fn(...a))
  h('sys:info', info)
  h('sys:gpuInfo', gpuInfo); h('sys:wifiFix', wifiFix); h('sys:netNow', netNow)
  h('sys:security', () => security(getCfg().lockMin ?? 10)); h('sys:secSet', secSet)
  h('sys:wifi', wifi); h('sys:wifiSet', wifiSet)
  h('sys:bt', bt); h('sys:btSet', btSet)
  h('sys:sound', sound); h('sys:soundSet', soundSet)
  h('sys:display', display); h('sys:displaySet', displaySet)
  h('sys:perf', perf); h('sys:perfSet', perfSet)
  h('sys:clock', clock); h('sys:updates', updates); h('sys:updateNow', () => updateNow(getCfg().restoreAuto !== false)); h('sys:passwd', passwd)
  h('sys:powerCfg', powerCfg); h('sys:powerCfgSet', powerCfgSet); h('sys:restorePts', restorePts); h('sys:restoreAct', restoreAct)
  h('fs:places', () => places(getCfg().vault)); h('fs:list', list); h('fs:op', fileOp)
  h('sys:drives', drives); h('sys:storage', () => storage(getCfg().vault)); h('sys:emptyTrash', emptyTrash)
  h('sys:procs', procs); h('sys:kill', kill)
  h('sys:store', store); h('sys:storeInstall', storeInstall); h('sys:uninstall', uninstall)
  h('sys:games', games); h('sys:gpuDriver', gpuDriver); h('sys:xcloud', xcloud)
  h('sys:music', music); h('sys:musicCtl', musicCtl); h('sys:windows', windows); h('sys:windowAct', windowAct)
  h('sys:screenshot', screenshot); h('sys:battery', battery); h('sys:backup', o => backup(o, getCfg().vault))
  // Dieselben Funktionen fuer dirkctl (Claude steuert das System), siehe ctl.js
  const api = { info, wifi, wifiSet, bt, btSet, sound, soundSet, display, displaySet, procs, kill, store, storeInstall, games, gpuDriver, xcloud, music, musicCtl, windows, windowAct, screenshot, battery, drives, perf, perfSet, storage: () => storage(getCfg().vault) }
  return { linuxIcon, api }
}
