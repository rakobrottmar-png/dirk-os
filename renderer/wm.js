// D.I.R.K. 1.3: Fenster, Startmenue, Taskleiste, Schnelleinstellungen, Design
const sys = (ch, ...a) => window.os.sys(ch, ...a)
const fmtB = b => { if (b == null) return ''; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1000 && i < 4) { b /= 1000; i++ } return (i ? b.toLocaleString('de-DE', { maximumFractionDigits: b < 10 ? 1 : 0 }) : b) + ' ' + u[i] }

// ---------- Dialoge (statt Browser-Fenstern) ----------
function dialog ({ title, text = '', input = null, ok = 'OK', danger = false, cancel = 'Abbrechen' }) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg'
    d.innerHTML = `<div class="dbox"><h3>${escH(title)}</h3>${text ? `<p class="muted">${escH(text)}</p>` : ''}${input != null ? `<input class="field" value="${escH(input)}">` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:16px">${cancel ? `<button class="btn ghost" data-r="0">${cancel}</button>` : ''}<button class="btn ${danger ? 'red' : ''}" data-r="1">${ok}</button></div></div>`
    document.body.appendChild(d)
    const inp = d.querySelector('input'), done = v => { d.remove(); res(v) }
    if (inp) { inp.focus(); const dot = input.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : input.length) } else d.querySelector('[data-r="1"]').focus()
    d.querySelectorAll('[data-r]').forEach(b => b.onclick = () => done(b.dataset.r === '1' ? (inp ? inp.value : true) : null))
    d.onkeydown = e => { if (e.key === 'Enter') done(inp ? inp.value : true); if (e.key === 'Escape') { e.stopPropagation(); done(null) } }
    d.onclick = e => { if (e.target === d) done(null) }
  })
}

// ---------- Fenster ----------
const WM = (() => {
  let z = 30, seq = 0
  const wins = new Map()
  const layer = () => $('#wins')
  function open (appId, arg) {
    const A = APPS[appId]; if (!A) return
    if (!A.multi) for (const [id, w] of wins) if (w.app === appId) { w.min = false; w.el.classList.remove('mini'); focus(id); if (arg != null && w.api.go) w.api.go(arg); return id }
    const id = 'w' + (++seq), el = document.createElement('div'), L = layer(), n = wins.size % 6
    const w = Math.min(A.w || 940, L.clientWidth - 30), h = Math.min(A.h || 620, L.clientHeight - 30)
    el.className = 'win'; el.dataset.id = id
    el.style.cssText = `width:${w}px;height:${h}px;left:${Math.max(8, (L.clientWidth - w) / 2 + n * 28)}px;top:${Math.max(8, (L.clientHeight - h) / 2 - 24 + n * 28)}px`
    el.innerHTML = `<div class="wt"><span class="wi">${appTile(appId, 18)}</span><b>${A.title}</b><span class="sp"></span><button data-a="min" title="Minimieren">${icon('min', 15)}</button><button data-a="max" title="Maximieren">${icon('max', 13)}</button><button data-a="close" class="cl" title="Schließen">${icon('x', 15)}</button></div><div class="wc"></div><i class="rs"></i>`
    L.appendChild(el)
    const rec = { el, app: appId, min: false, api: {} }; wins.set(id, rec)
    el.addEventListener('pointerdown', () => focus(id), true)
    el.querySelector('[data-a=min]').onclick = () => minimize(id)
    el.querySelector('[data-a=max]').onclick = () => toggleMax(id)
    el.querySelector('[data-a=close]').onclick = () => close(id)
    el.querySelector('.wt').ondblclick = e => { if (!e.target.closest('button')) toggleMax(id) }
    move(el); resize(el)
    rec.api = A.mount(el.querySelector('.wc'), arg, { close: () => close(id), title: t => el.querySelector('.wt b').textContent = t }) || {}
    focus(id); bar()
    return id
  }
  function focus (id) {
    const r = wins.get(id); if (!r) return
    if (r.el.style.zIndex != z) r.el.style.zIndex = ++z
    wins.forEach((w, k) => w.el.classList.toggle('front', k === id)); bar()
  }
  function close (id) { const r = wins.get(id); if (!r) return; if (r.api.stop) r.api.stop(); r.el.classList.add('bye'); setTimeout(() => r.el.remove(), 160); wins.delete(id); bar() }
  function minimize (id) { const r = wins.get(id); if (!r) return; r.min = true; r.el.classList.add('mini'); r.el.classList.remove('front'); bar() }
  function toggleMax (id) {
    const r = wins.get(id); if (!r) return
    r.el.classList.toggle('maxed'); r.el.querySelector('[data-a=max]').innerHTML = icon(r.el.classList.contains('maxed') ? 'restore' : 'max', 13)
  }
  function move (el) {
    const t = el.querySelector('.wt')
    t.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.button) return
      const L = layer(), sx = e.clientX, sy = e.clientY
      if (el.classList.contains('maxed')) { // aus Vollbild ziehen: Fenster wieder normal, unter der Maus
        const fx = e.clientX / L.clientWidth; el.classList.remove('maxed'); el.querySelector('[data-a=max]').innerHTML = icon('max', 13)
        el.style.left = (e.clientX - el.offsetWidth * fx) + 'px'; el.style.top = '0px'
      }
      const ox = el.offsetLeft, oy = el.offsetTop
      t.setPointerCapture(e.pointerId); el.classList.add('moving')
      const mv = ev => { el.style.left = Math.min(Math.max(-el.offsetWidth + 120, ox + ev.clientX - sx), L.clientWidth - 120) + 'px'; el.style.top = Math.min(Math.max(0, oy + ev.clientY - sy), L.clientHeight - 40) + 'px' }
      const up = ev => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); el.classList.remove('moving'); if (ev.clientY < 52) { el.classList.add('maxed'); el.querySelector('[data-a=max]').innerHTML = icon('restore', 13) } }
      t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up)
    })
  }
  function resize (el) {
    const g = el.querySelector('.rs')
    g.addEventListener('pointerdown', e => {
      const sx = e.clientX, sy = e.clientY, w = el.offsetWidth, h = el.offsetHeight; g.setPointerCapture(e.pointerId)
      const mv = ev => { el.style.width = Math.max(420, w + ev.clientX - sx) + 'px'; el.style.height = Math.max(300, h + ev.clientY - sy) + 'px' }
      const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up) }
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up)
    })
  }
  // Taskleiste oben links: offene Fenster
  function bar () {
    const t = $('#task'); if (!t) return
    t.innerHTML = [...wins].map(([id, w]) => `<button class="tk ${w.el.classList.contains('front') && !w.min ? 'on' : ''} ${w.min ? 'mn' : ''}" data-id="${id}" title="${escH(APPS[w.app].title)}">${appTile(w.app, 18)}<span>${escH(APPS[w.app].title)}</span></button>`).join('')
    t.querySelectorAll('.tk').forEach(b => b.onclick = () => {
      const r = wins.get(b.dataset.id); if (!r) return
      if (r.min) { r.min = false; r.el.classList.remove('mini'); focus(b.dataset.id) } else if (r.el.classList.contains('front')) minimize(b.dataset.id); else focus(b.dataset.id)
    })
  }
  const anyOpen = () => [...wins.values()].some(w => !w.min)
  function frontClose () { const f = [...wins].find(([, w]) => w.el.classList.contains('front') && !w.min); if (f) { close(f[0]); return true } return false }
  return { open, close, focus, anyOpen, frontClose }
})()

// ---------- Startmenue ----------
let startApps = null
async function startMenu (show) {
  const m = $('#startMenu'); if (show === undefined) show = m.hidden
  ;['#powerMenu', '#wMenu', '#qs'].forEach(s => $(s).hidden = true)
  m.hidden = !show; if (!show) return
  $('#smIn').value = ''; $('#smIn').focus()
  const inf = await sys('sys:info'); $('#smUser').innerHTML = `<span class="av">${escH((inf.user || '?')[0].toUpperCase())}</span><b>${escH(inf.user)}</b>`
  smDraw()
}
async function smDraw () {
  const q = $('#smIn').value.trim().toLowerCase()
  if (!startApps) startApps = await window.os.apps()
  const pinned = ((cfg.look && cfg.look.pins) || ['files', 'settings', 'apps', 'downloads', 'snip', 'share', 'storage', 'claude']).map(k => [k, k.startsWith('app:') ? ((cfg.look.pinNames || {})[k.slice(4)] || 'App') : k === 'claude' ? 'Claude' : APPS[k] && APPS[k].title]).filter(x => x[1])
  $('#smPin').innerHTML = q ? '' : pinned.map(([k, n]) => k.startsWith('app:') ? `<button class="sa" data-app="${escH(k.slice(4))}"><span class="si tli">${appLogo(n)}</span><span>${escH(n)}</span></button>` : `<button class="sa" data-sys="${k}"><span class="si tli">${appTile(k, 44)}</span><span>${n}</span></button>`).join('')
  $('#smPinH').hidden = !!q
  const list = startApps.filter(a => !q || a.name.toLowerCase().includes(q))
  const sysHits = q ? Object.entries(APPS).filter(([, A]) => A.title.toLowerCase().includes(q)) : []
  $('#smAll').innerHTML = sysHits.map(([k, A]) => `<button class="sl" data-sys="${k}"><span class="si sm tli">${appTile(k, 26)}</span>${escH(A.title)}<span class="muted small" style="margin-left:auto">System</span></button>`).join('') +
    list.slice(0, q ? 40 : 400).map(a => `<button class="sl" data-app="${escH(a.id)}"><span class="si sm lgw" data-ic="${escH(a.id)}">${appLogo(a.name, 'sm')}</span>${escH(a.name)}</button>`).join('') || '<div class="muted" style="padding:10px">Nichts gefunden.</div>'
  $$('#startMenu [data-sys]').forEach(b => b.onclick = () => { startMenu(false); if (b.dataset.sys === 'claude') openChat(true); else WM.open(b.dataset.sys) })
  $$('#startMenu [data-app]').forEach(b => b.onclick = () => { startMenu(false); window.os.openApp(b.dataset.app); toast(b.textContent.trim() + ' startet') })
  // Symbole nachladen, nur fuer sichtbare
  const io = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; io.unobserve(en.target); const el = en.target; if (!isWinApp(el.parentElement.textContent.trim(), el.dataset.ic)) iconFor(el.dataset.ic).then(src => { if (src) el.innerHTML = `<span class="lg sm orig"><img src="${src}"></span>` }) }), { root: $('#smAll') })
  $$('#smAll [data-ic]').forEach(el => io.observe(el))
}
const iconCache = new Map()
function iconFor (id) { if (!iconCache.has(id)) iconCache.set(id, window.os.appIcon(id).catch(() => null)); return iconCache.get(id) }

// ---------- Schnelleinstellungen (Klick auf WLAN/Akku) ----------
async function quick (show) {
  const q = $('#qs'); if (show === undefined) show = q.hidden
  ;['#powerMenu', '#wMenu', '#startMenu'].forEach(s => $(s).hidden = true)
  q.hidden = !show; if (!show) return
  q.innerHTML = '<div class="muted small" style="padding:8px">Lädt …</div>'
  const [wf, sd, dp, b, pf] = await Promise.all([sys('sys:wifi'), sys('sys:sound'), sys('sys:display'), sys('sys:bt'), sys('sys:perf').catch(() => ({ error: true }))])
  const PN = { 'power-saver': 'Leise', balanced: 'Ausgewogen', performance: 'Leistung' }
  const cur = wf.nets && wf.nets.find(n => n.active)
  q.innerHTML = `<div class="qg">
      <button class="qt ${wf.on ? 'on' : ''}" data-go="wifi">${icon('wifi', 18)}<span><b>WLAN</b><small>${escH(cur ? cur.ssid : wf.on ? 'Nicht verbunden' : 'Aus')}</small></span></button>
      <button class="qt ${b.on ? 'on' : ''}" data-go="bt">${icon('bt', 18)}<span><b>Bluetooth</b><small>${b.error ? 'Nicht da' : b.on ? (b.devices || []).filter(d => d.connected).length + ' verbunden' : 'Aus'}</small></span></button>
      <button class="qt ${document.body.classList.contains('dark') ? 'on' : ''}" data-t="dark">${icon('moon', 18)}<span><b>Dunkel</b><small>Design</small></span></button>
      <button class="qt" data-go="info">${icon('gear', 18)}<span><b>Alle</b><small>Einstellungen</small></span></button></div>
    ${pf.error || !(pf.modes || []).length ? '' : `<div class="seg qperf">${pf.modes.map(m => `<button data-pf="${m}" class="${m === pf.mode ? 'on' : ''}">${PN[m]}</button>`).join('')}</div>`}
    ${sd.unsupported || sd.error ? '' : `<label class="sl2">${icon(sd.muted ? 'mute' : 'vol', 17)}<input type="range" min="0" max="100" value="${sd.vol}" data-k="vol"></label>`}
    ${dp.brightness == null ? '' : `<label class="sl2">${icon('sun', 17)}<input type="range" min="5" max="100" value="${dp.brightness}" data-k="br"></label>`}`
  q.querySelectorAll('[data-go]').forEach(x => x.onclick = () => { quick(false); WM.open('settings', x.dataset.go) })
  q.querySelector('[data-t=dark]').onclick = async e => { e.stopPropagation(); await setTheme({ dark: !document.body.classList.contains('dark') }); quick(true) }
  q.querySelectorAll('[data-pf]').forEach(x => x.onclick = async e => {
    e.stopPropagation(); const r = await sys('sys:perfSet', x.dataset.pf)
    if (r.ok) q.querySelectorAll('[data-pf]').forEach(y => y.classList.toggle('on', y === x)); else toast(r.err || 'Geht nicht')
  })
  const v = q.querySelector('[data-k=vol]'); if (v) v.oninput = () => sys('sys:soundSet', { vol: +v.value })
  const br = q.querySelector('[data-k=br]'); if (br) br.oninput = () => sys('sys:displaySet', { brightness: +br.value })
}

// ---------- Design ----------
const ACCENTS = { system: ['#2f7cf6', '#1f66d6'], ton: ['#d97757', '#c6613f'], rot: ['#d0524a', '#b23f38'], pink: ['#d65a8f', '#bb4477'], gelb: ['#d6a12b', '#b8871c'], gruen: ['#3d8a5a', '#2f6f47'],
  tuerkis: ['#2f9c9a', '#237f7d'], himmel: ['#3a9fd6', '#2c84b6'], blau: ['#4a7fc1', '#3a68a3'], lila: ['#8a63c9', '#7250ab'], grau: ['#6b6a64', '#4f4e49'] }
const ACCENT_NAMES = { system: 'System', ton: 'Ton', rot: 'Rot', pink: 'Pink', gelb: 'Gelb', gruen: 'Grün', tuerkis: 'Türkis', himmel: 'Himmelblau', blau: 'Blau', lila: 'Lila', grau: 'Grau' }
// Eigene Farbe (#rrggbb): die dunklere Variante fuer Hover wird ausgerechnet
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '')
const shade = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, '0')).join('')
function applyTheme () {
  const t = cfg.theme || {}, a = ACCENTS[t.accent] || (isHex(t.accent) ? [t.accent, shade(t.accent)] : ACCENTS.system), r = document.documentElement.style
  document.body.classList.toggle('dark', !!t.dark)
  document.body.dataset.bg = t.bg || 'system'
  r.setProperty('--accent', a[0]); r.setProperty('--accent2', a[1])
  const [R, G, B] = [1, 3, 5].map(i => parseInt(a[0].slice(i, i + 2), 16)); r.setProperty('--accentbg', `rgba(${R},${G},${B},.13)`); r.setProperty('--accentglow', `rgba(${R},${G},${B},${t.dark ? .30 : .16})`); r.setProperty('--accentglow2', `rgba(${R},${G},${B},${t.dark ? .20 : .10})`)
  if (typeof W !== 'undefined' && document.querySelector('.w')) {} // Widgets nutzen die Variablen direkt
}
async function setTheme (p) { cfg = await window.os.setCfg({ theme: { ...(cfg.theme || {}), ...p } }); applyTheme() }

// ---------- Einbinden ----------
;(() => {
  $('#startBtn').onclick = e => { e.stopPropagation(); startMenu() }
  $('#startMenu').onclick = e => e.stopPropagation()
  $('#qs').onclick = e => e.stopPropagation()
  $('#qsBtn').onclick = e => { e.stopPropagation(); quick() }
  $('#smIn').oninput = () => smDraw()
  $('#smIn').onkeydown = e => { if (e.key === 'Enter') { const f = $('#startMenu .sl, #startMenu .sa'); if (f) f.click() } if (e.key === 'Escape') startMenu(false) }
  $$('#smPower button').forEach(b => b.onclick = async () => {
    const p = b.dataset.p, txt = { off: 'Den PC ausschalten?', restart: 'Den PC neu starten?' }[p]
    if (txt && !(await dialog({ title: txt, text: 'Nicht gespeicherte Sachen in offenen Programmen gehen verloren.', ok: p === 'off' ? 'Ausschalten' : 'Neu starten' }))) return
    startMenu(false); window.os.power(p)
  })
  document.addEventListener('click', () => { $('#startMenu').hidden = true; $('#qs').hidden = true })
  document.addEventListener('keydown', e => {
    if (e.key === 'Meta' || (e.ctrlKey && e.key === 'Escape')) { e.preventDefault(); startMenu() }
    if (e.ctrlKey && e.key.toLowerCase() === 'e') { e.preventDefault(); WM.open('files') }
    if (e.ctrlKey && e.key.toLowerCase() === 'i') { e.preventDefault(); WM.open('settings') }
  })
  $('#startBtn').innerHTML = `<span class="mark sm">${MARK}</span>D.I.R.K.`
})()

// dirkctl: Befehle von Claude oder aus dem Terminal, die etwas auf dem Bildschirm zeigen
window.os.onCtl && window.os.onCtl(m => {
  if (m.open) WM.open(m.open, m.arg)
  if (m.theme) setTheme(m.theme)
  if (m.power) { $('#powerMenu').hidden = false; $('#startMenu').hidden = true; $('#qs').hidden = true }
})
