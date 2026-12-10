// D.I.R.K. 1.7: Ausschneiden, Bildschirm teilen, Datenschutz und Anpassen
Object.assign(P, {
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1L20 20M8.1 15.9L20 4"/>',
  cast: '<path d="M3 17a4 4 0 014 4M3 13a8 8 0 018 8M3 9a12 12 0 0112 12"/><path d="M7 5h12a2 2 0 012 2v10a2 2 0 01-2 2h-4"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  marker: '<path d="M4 20h7"/><path d="M14 4l6 6-8 8H6v-6z"/>',
  square: '<rect x="4" y="5" width="16" height="14" rx="1"/>',
  arrow: '<path d="M5 19L19 5M9 5h10v10"/>',
  textT: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  redact: '<rect x="3" y="8" width="18" height="8" rx="1" fill="currentColor"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
  save: '<path d="M5 4h11l4 4v12H5z"/><path d="M8 4v5h8M8 20v-6h8v6"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'
})

// =================== Ausschneiden ===================
// 1. Hauptprozess macht ein Bild vom ganzen Bildschirm  2. hier Bereich waehlen  3. Editor mit Stift, Pfeil, Schwaerzen
function snipOverlay (img) {
  document.getElementById('snip')?.remove()
  const o = document.createElement('div'); o.id = 'snip'
  o.innerHTML = `<canvas></canvas><div class="snipbar"><span>${icon('scissors', 16)} Bereich mit der Maus aufziehen</span><button data-s="full">Ganzer Bildschirm</button><button data-s="3">In 3 s</button><button data-s="5">In 5 s</button><button data-s="x">Abbrechen <kbd>Esc</kbd></button></div>`
  document.body.appendChild(o)
  const c = o.querySelector('canvas'), x = c.getContext('2d'), im = new Image()
  let sel = null, start = null
  const fit = () => { c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; draw() }
  const draw = () => {
    if (!im.complete) return
    x.drawImage(im, 0, 0, c.width, c.height); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, c.width, c.height)
    if (!sel) return
    const k = devicePixelRatio, sx = im.naturalWidth / c.width, sy = im.naturalHeight / c.height
    x.drawImage(im, sel.x * k * sx, sel.y * k * sy, sel.w * k * sx, sel.h * k * sy, sel.x * k, sel.y * k, sel.w * k, sel.h * k)
    x.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent'); x.lineWidth = 2 * k; x.strokeRect(sel.x * k, sel.y * k, sel.w * k, sel.h * k)
    x.fillStyle = 'rgba(0,0,0,.7)'; x.font = `${12 * k}px sans-serif`
    const label = `${Math.round(sel.w * sx * k)} x ${Math.round(sel.h * sy * k)}`; x.fillRect(sel.x * k, (sel.y - 22) * k, x.measureText(label).width + 12 * k, 20 * k)
    x.fillStyle = '#fff'; x.fillText(label, (sel.x + 6) * k, (sel.y - 8) * k)
  }
  const crop = r => {
    const sx = im.naturalWidth / innerWidth, sy = im.naturalHeight / innerHeight, out = document.createElement('canvas')
    out.width = Math.max(1, Math.round(r.w * sx)); out.height = Math.max(1, Math.round(r.h * sy))
    out.getContext('2d').drawImage(im, r.x * sx, r.y * sy, r.w * sx, r.h * sy, 0, 0, out.width, out.height)
    return out.toDataURL('image/png')
  }
  const done = data => { close(); if (data) WM.open('snip', data) }
  const close = () => { o.remove(); removeEventListener('keydown', key, true); removeEventListener('resize', fit) }
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  c.onpointerdown = e => { start = { x: e.clientX, y: e.clientY }; sel = { x: start.x, y: start.y, w: 0, h: 0 }; c.setPointerCapture(e.pointerId) }
  c.onpointermove = e => { if (!start) return; sel = { x: Math.min(start.x, e.clientX), y: Math.min(start.y, e.clientY), w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) }; draw() }
  c.onpointerup = () => { if (!start) return; start = null; if (sel.w > 6 && sel.h > 6) done(crop(sel)); else { sel = null; draw() } }
  o.querySelector('.snipbar').onclick = e => {
    const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return
    if (s === 'x') close(); else if (s === 'full') done(crop({ x: 0, y: 0, w: innerWidth, h: innerHeight }))
    else { close(); toast('Ausschnitt in ' + s + ' Sekunden'); sys('sys:snipAgain', +s) }
  }
  addEventListener('keydown', key, true); addEventListener('resize', fit)
  im.onload = fit; im.src = img
}

APPS.snip = { title: 'Ausschneiden', icon: 'scissors', w: 980, h: 680, multi: true,
  mount (root, img) {
    if (!img) {
      root.innerHTML = `<div class="pane solo"><h2 class="ph2">Ausschneiden</h2><p class="muted small" style="margin-bottom:16px">Druck · Super+Shift+S · Strg+Alt+S</p>
        <div class="row" style="gap:8px"><button class="btn" data-d="0">${icon('scissors', 15)} Jetzt ausschneiden</button><button class="btn ghost" data-d="3">In 3 Sekunden</button><button class="btn ghost" data-d="5">In 5 Sekunden</button></div></div>`
      root.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const d = +b.dataset.d; toast(d ? 'Ausschnitt in ' + d + ' Sekunden' : 'Bereich wählen'); sys('sys:snipAgain', d) })
      return {}
    }
    const TOOLS = [['pen', 'Stift', 'pen'], ['mark', 'Marker', 'marker'], ['rect', 'Rahmen', 'square'], ['arrow', 'Pfeil', 'arrow'], ['text', 'Text', 'textT'], ['black', 'Schwärzen (sicher verdecken)', 'redact']]
    const COLORS = [getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d97757', '#d0524a', '#e8b72e', '#3d8a5a', '#2f6fd6', '#ffffff', '#141413']
    root.innerHTML = `<div class="snipEd"><div class="snipTools">${TOOLS.map(([k, n, ic], i) => `<button class="ico st2 ${i ? '' : 'on'}" data-t="${k}" title="${n}">${icon(ic, 18)}</button>`).join('')}<span class="sep"></span>
      ${COLORS.map((c, i) => `<button class="cdot ${i ? '' : 'on'}" data-c="${c}" style="background:${c}"></button>`).join('')}<span class="sep"></span>
      <button class="ico" data-a="undo" title="Rückgängig (Strg+Z)">${icon('undo', 18)}</button><span class="sp"></span>
      <button class="btn sm ghost" data-a="new">${icon('scissors', 14)} Neu</button><button class="btn sm ghost" data-a="copy">${icon('copy', 14)} Kopieren</button><button class="btn sm" data-a="save">${icon('save', 14)} Speichern</button></div>
      <div class="snipStage"><canvas></canvas></div></div>`
    const c = root.querySelector('canvas'), x = c.getContext('2d'), base = new Image(), ops = []
    let tool = 'pen', color = COLORS[0], cur = null
    const W0 = () => Math.max(2, base.naturalWidth / 350)
    const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height } }
    const paint = (op) => {
      x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = op.c
      if (op.t === 'pen' || op.t === 'mark') { x.lineWidth = op.t === 'mark' ? W0() * 7 : W0(); x.globalAlpha = op.t === 'mark' ? .38 : 1; x.beginPath(); op.p.forEach((q, i) => i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)); x.stroke() }
      else if (op.t === 'rect') { x.lineWidth = W0(); x.strokeRect(op.a.x, op.a.y, op.b.x - op.a.x, op.b.y - op.a.y) }
      else if (op.t === 'black') { x.fillStyle = '#000'; x.fillRect(op.a.x, op.a.y, op.b.x - op.a.x, op.b.y - op.a.y) }
      else if (op.t === 'arrow') {
        x.lineWidth = W0(); const { a, b } = op, ang = Math.atan2(b.y - a.y, b.x - a.x), h = Math.max(16, W0() * 7)
        x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke()
        x.beginPath(); x.moveTo(b.x, b.y); x.lineTo(b.x - h * Math.cos(ang - .45), b.y - h * Math.sin(ang - .45)); x.lineTo(b.x - h * Math.cos(ang + .45), b.y - h * Math.sin(ang + .45)); x.closePath(); x.fill()
      } else if (op.t === 'text') { x.font = `600 ${W0() * 9}px "Segoe UI",Inter,sans-serif`; x.textBaseline = 'top'; x.lineWidth = W0() * 1.6; x.strokeStyle = op.c === '#ffffff' ? '#000' : '#fff'; x.strokeText(op.s, op.a.x, op.a.y); x.fillText(op.s, op.a.x, op.a.y) }
      x.restore()
    }
    const redraw = () => { x.drawImage(base, 0, 0); ops.forEach(paint); if (cur) paint(cur) }
    const data = () => c.toDataURL('image/png')
    const copy = async (quiet) => { const ok = await sys('sys:clipImage', data()); if (!quiet) toast(ok ? 'In der Zwischenablage' : 'Kopieren ging nicht') }
    base.onload = () => { c.width = base.naturalWidth; c.height = base.naturalHeight; redraw(); copy(true).then(() => toast('Ausschnitt ist in der Zwischenablage')) }
    base.src = img
    c.onpointerdown = async e => {
      const p = pos(e)
      if (tool === 'text') { const s = await dialog({ title: 'Text einfügen', input: '', ok: 'Einfügen' }); if (s) { ops.push({ t: 'text', c: color, a: p, s: s.slice(0, 200) }); redraw() } return }
      cur = tool === 'pen' || tool === 'mark' ? { t: tool, c: color, p: [p] } : { t: tool, c: color, a: p, b: p }
      c.setPointerCapture(e.pointerId)
    }
    c.onpointermove = e => { if (!cur) return; const p = pos(e); if (cur.p) cur.p.push(p); else cur.b = p; redraw() }
    c.onpointerup = () => { if (!cur) return; ops.push(cur); cur = null; redraw() }
    root.querySelector('.snipTools').onclick = async e => {
      const t = e.target.closest('[data-t]'), cc = e.target.closest('[data-c]'), a = e.target.closest('[data-a]')?.dataset.a
      if (t) { tool = t.dataset.t; root.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b === t)) }
      if (cc) { color = cc.dataset.c; root.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b === cc)) }
      if (a === 'undo') { ops.pop(); redraw() }
      if (a === 'copy') copy()
      if (a === 'new') sys('sys:snipAgain', 0)
      if (a === 'save') { const r = await sys('sys:saveImage', data()); if (r.ok) notice('Gespeichert: ' + r.path); else toast('Speichern ging nicht') }
    }
    const k = e => { if (e.ctrlKey && e.key.toLowerCase() === 'z' && root.isConnected && root.closest('.win.front')) { ops.pop(); redraw() } }
    addEventListener('keydown', k)
    return { stop () { removeEventListener('keydown', k) } }
  } }

// =================== Bildschirm teilen ===================
const SH = { stream: null, pcs: new Map(), st: { on: false, viewers: [] }, views: new Set() }
async function shareStream () {
  if (SH.stream && SH.stream.active) return SH.stream
  SH.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false })
  return SH.stream
}
function shareUi (st) {
  SH.st = st
  document.body.classList.toggle('sharing', !!st.on)
  let b = document.getElementById('shareInd')
  if (st.on && !b) { b = document.createElement('button'); b.id = 'shareInd'; b.onclick = () => WM.open('share'); document.querySelector('#top .status').prepend(b) }
  if (b && !st.on) b.remove()
  if (b) b.innerHTML = `${icon('cast', 14)} Wird geteilt${st.viewers.length ? ' · ' + st.viewers.length : ''}`
  SH.views.forEach(f => f())
}
function shareStopLocal () { for (const pc of SH.pcs.values()) pc.close(); SH.pcs.clear(); if (SH.stream) SH.stream.getTracks().forEach(t => t.stop()); SH.stream = null }
window.os.onCtl(async m => {
  if (m.share) shareUi(m.share)
  if (m.shareNote) notice(m.shareNote)
  if (m.shareStop) shareStopLocal()
  if (m.shareKick) { const pc = SH.pcs.get(m.shareKick.id); if (pc) { pc.close(); SH.pcs.delete(m.shareKick.id) } }
  if (m.shareAsk) {
    const a = m.shareAsk
    const ok = await dialog({ title: 'Gerät möchte zusehen', text: `Ein Gerät aus deinem WLAN (${a.ip}) möchte deinen Bildschirm sehen. Es kann nur zusehen, nichts steuern. Nur erlauben, wenn du weißt, wer das ist.`, ok: 'Erlauben', cancel: 'Ablehnen' })
    sys('sys:shareDecide', { id: a.id, ok })
  }
  if (m.shareJoin) {
    try {
      const st = await shareStream(), pc = new RTCPeerConnection()
      SH.pcs.set(m.shareJoin.id, pc); st.getTracks().forEach(t => pc.addTrack(t, st))
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') notice('Ein Gerät sieht jetzt deinen Bildschirm.'); if (['failed', 'closed'].includes(pc.connectionState)) SH.pcs.delete(m.shareJoin.id) }
      await pc.setLocalDescription(await pc.createOffer())
      await new Promise(r => { if (pc.iceGatheringState === 'complete') r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 3000) })
      sys('sys:shareOffer', { id: m.shareJoin.id, offer: { type: 'offer', sdp: pc.localDescription.sdp } })
    } catch (e) { notice('Bildschirm teilen ging nicht: ' + e.message) }
  }
  if (m.shareAnswer) { const pc = SH.pcs.get(m.shareAnswer.id); if (pc) pc.setRemoteDescription(m.shareAnswer.answer).catch(() => {}) }
})
APPS.share = { title: 'Bildschirm teilen', icon: 'cast', w: 720, h: 600,
  mount (root) {
    const draw = async () => {
      const st = await sys('sys:shareStatus'); SH.st = st
      const hide = (cfg.privacy || {}).hide !== false
      root.innerHTML = `<div class="pane solo"><h2 class="ph2">Bildschirm teilen</h2>` + (st.on
        ? `<div class="card2 shareBox"><small class="muted">Im Browser öffnen</small><div class="shareUrl">${escH(st.url)}</div>
            <small class="muted">Code</small><div class="shareCode">${escH(st.code.replace(/(\d{3})/, '$1 '))}</div></div>
           <h4 class="h4">Schauen gerade zu</h4><div class="list">${st.viewers.map(v => `<div class="li" data-id="${v.id}"><span class="sig">${icon('monitor', 17)}</span><div><b>${escH(v.ip)}</b><small>${escH(v.name || 'Browser')}</small></div><button class="btn sm ghost" data-k="1">Trennen</button></div>`).join('') || '<div class="muted small">Noch niemand</div>'}</div>
           <button class="btn red" style="margin-top:18px" data-a="stop">Teilen beenden</button>`
        : `<div class="feat list"><div class="li"><span class="sig">${icon('lock', 17)}</span><div><b>Nur mit Code und Erlaubnis</b><small>Zuschauer können nichts steuern</small></div></div>
           <div class="li"><span class="sig">${icon('wifi', 17)}</span><div><b>Nur im eigenen WLAN</b><small>verschlüsselt, max. 2 Stunden</small></div></div></div>
           <div class="rowc"><span>${icon('shield2', 18)}<b>Geld und Kunden verbergen</b></span>${sw('ph', hide)}</div>
           <button class="btn" style="margin-top:16px" data-a="start">${icon('cast', 15)} Teilen starten</button>
           `) + '</div>'
      root.querySelector('[data-a=start]')?.addEventListener('click', async () => { const s = await sys('sys:shareStart'); shareUi(s); if (!s.on) toast('Teilen ging nicht'); draw() })
      root.querySelector('[data-a=stop]')?.addEventListener('click', async () => { shareUi(await sys('sys:shareStop')); draw() })
      root.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => { await sys('sys:shareKick', +b.closest('.li').dataset.id); draw() })
      const t = root.querySelector('[data-sw=ph]'); if (t) t.onclick = async () => { cfg = await window.os.setCfg({ privacy: { ...(cfg.privacy || {}), hide: !hide } }); applyLook(); draw() }
    }
    draw(); SH.views.add(draw)
    return { stop () { SH.views.delete(draw) } }
  } }

// =================== Aussehen anwenden ===================
let WALL = null
async function loadWall () { WALL = await sys('sys:wallGet'); applyLook() }
function applyLook () {
  if (!cfg) return
  const L = cfg.look || {}, b = document.body, r = document.documentElement
  // Groesse ueber den echten Zoom des Fensters (CSS-zoom liess unten und rechts Streifen frei)
  r.style.zoom = ''; const zf = (L.zoom || 100) / 100; if (applyLook.zf !== zf) { applyLook.zf = zf; sys('sys:zoom', zf).catch(() => {}) }
  b.dataset.ecken = L.ecken || 'normal'; b.dataset.schrift = L.schrift || 'standard'
  b.classList.toggle('glas', L.glas === 'an'); b.classList.toggle('noanim', L.animationen === 'aus')
  b.classList.toggle('nodate', L.datum !== 'an'); b.classList.toggle('noclaude', L.claudeleiste === 'aus')
  b.classList.toggle('gruss', !!L.gruss); b.classList.toggle('phide', (cfg.privacy || {}).hide !== false)
  const R = { kompakt: [168, 86], normal: [196, 100], gross: [232, 118] }[L.raster] || [196, 100]
  r.style.setProperty('--gc', R[0] + 'px'); r.style.setProperty('--gr', R[1] + 'px')
  r.style.setProperty('--wall', WALL ? `url("${WALL}")` : 'none'); r.style.setProperty('--walldim', ((L.abdunkeln ?? 35) / 100).toFixed(2))
  let st = document.getElementById('userCss'); if (!st) { st = document.createElement('style'); st.id = 'userCss'; document.head.appendChild(st) }
  st.textContent = L.css || ''
  tick()
}
const _applyTheme = applyTheme
applyTheme = function () { _applyTheme(); if (cfg && cfg.theme && cfg.theme.bg === 'bild') document.body.dataset.bg = 'bild'; applyLook() }
const _tick = tick
tick = function () {
  _tick(); const L = (cfg && cfg.look) || {}
  if (L.sekunden === 'an') $('#clock').textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  if (L.gruss) $$('.w[data-id=uhr] [data-k=g]').forEach(e => e.textContent = L.gruss)
}
window.os.onCtl(async m => {
  if (m.look) { cfg = await window.os.cfg(); applyLook(); drawDesk(false) }
  if (m.snip) snipOverlay(m.snip.img)
})
setTimeout(loadWall, 200)

// =================== Einstellungen: Datenschutz und Anpassen ===================
function EXTRA_PANES ({ pane, H, go }) {
  const setLook = async p => { const look = { ...(cfg.look || {}), ...p }; for (const k in p) if (p[k] === '' || p[k] == null) delete look[k]; cfg = await window.os.setCfg({ look }); applyLook() }
  const pick = (k, opts, cur) => `<div class="seg segs">${opts.map(([v, n]) => `<button class="${cur === v ? 'on' : ''}" data-lk="${k}" data-v="${v}">${n}</button>`).join('')}</div>`
  return {
    async privacy () {
      const s = await sys('sys:security'), hide = (cfg.privacy || {}).hide !== false
      const st = (v, yes, no) => v == null ? '<span class="muted">unbekannt</span>' : v ? `<span class="ok2">${yes}</span>` : `<span class="warn2">${no}</span>`
      pane.innerHTML = H('Datenschutz und Sicherheit', 'Was dich und deine Daten schützt. Alles bleibt auf deinem Rechner, außer was du selbst an Claude schickst.') + (s.test ? testNote : '') +
        `<h4 class="h4">Schutz</h4>
        <div class="rowc"><span>${icon('lock', 18)}<b>Festplatte verschlüsselt</b></span>${s.test ? '<span class="muted">nur im echten D.I.R.K.</span>' : st(s.crypt, 'Ja', 'Nein')}</div>
        ${!s.test && !s.crypt ? '<p class="muted small">Geht nur beim Installieren („verschlüsseltes LVM“).</p>' : ''}
        <div class="rowc"><span>${icon('shield2', 18)}<b>Firewall</b></span>${s.test ? '<span class="muted">nur im echten D.I.R.K.</span>' : `${st(s.firewall, 'An', 'Aus')}<button class="btn sm ghost" data-fw="${s.firewall ? 0 : 1}">${s.firewall ? 'Ausschalten' : 'Einschalten'}</button>`}</div>
        <div class="rowc"><span>${icon('refresh', 18)}<b>Sicherheitsupdates automatisch</b></span>${s.test ? '<span class="muted">nur im echten D.I.R.K.</span>' : `${st(s.autoUpd, 'An', 'Aus')}<button class="btn sm ghost" data-au="${s.autoUpd ? 0 : 1}">${s.autoUpd ? 'Ausschalten' : 'Einschalten'}</button>`}</div>
        <div class="rowc"><span>${icon('clockS', 18)}<b>Bildschirm sperren nach</b></span><select class="field" style="width:auto" data-lock>${[[0, 'Nie'], [1, '1 Minute'], [5, '5 Minuten'], [10, '10 Minuten'], [15, '15 Minuten'], [30, '30 Minuten']].map(([v, n]) => `<option value="${v}" ${s.lockMin === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="rowc"><span>${icon('lock', 18)}<b>Jetzt sperren</b><small class="muted">&nbsp;Super+L</small></span><button class="btn sm ghost" data-a="lock">Sperren</button></div>
        <h4 class="h4">Teilen</h4>
        <div class="rowc"><span>${icon('cast', 18)}<b>Geld und Kunden beim Teilen verbergen</b></span>${sw('ph', hide)}</div>
        <h4 class="h4">Claude und deine Daten</h4>
        
        <div class="rowc"><span>${icon('spark', 18)}<b>Gespräch mit Claude vergessen</b></span><button class="btn sm ghost" data-a="forget">Vergessen</button></div>
        <div class="rowc"><span>${icon('copy', 18)}<b>Zwischenablage leeren</b></span><button class="btn sm ghost" data-a="clip">Leeren</button></div>
        <div class="rowc"><span>${icon('grid', 18)}<b>Eigene Widgets</b><small class="muted">&nbsp;${Object.keys(cfg.custom || {}).length}</small></span><button class="btn sm ghost" data-a="cw" ${Object.keys(cfg.custom || {}).length ? '' : 'disabled'}>Alle entfernen</button></div>`
      pane.querySelectorAll('[data-fw]').forEach(b => b.onclick = async () => { await sys('sys:secSet', { firewall: b.dataset.fw === '1' }); toast('Im Terminal dein Passwort eingeben') })
      pane.querySelectorAll('[data-au]').forEach(b => b.onclick = async () => { await sys('sys:secSet', { autoUpd: b.dataset.au === '1' }); toast('Im Terminal dein Passwort eingeben') })
      pane.querySelector('[data-lock]').onchange = async e => { await sys('sys:lockSet', +e.target.value); toast('Gespeichert') }
      pane.querySelector('[data-sw=ph]').onclick = async () => { cfg = await window.os.setCfg({ privacy: { ...(cfg.privacy || {}), hide: !hide } }); applyLook(); go('privacy') }
      pane.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return
        if (a === 'lock') window.os.power('lock')
        if (a === 'clip') { await sys('sys:clipClear'); toast('Zwischenablage ist leer') }
        if (a === 'forget' && await dialog({ title: 'Gespräch vergessen?', text: 'Claude fängt danach ein neues Gespräch an. Deine Notizen im Vault bleiben.', ok: 'Vergessen', danger: true })) { await sys('sys:forget'); toast('Vergessen') }
        if (a === 'cw' && await dialog({ title: 'Alle eigenen Widgets entfernen?', text: 'Claude kann sie jederzeit neu bauen.', ok: 'Entfernen', danger: true })) { cfg = await window.os.setCfg({ custom: {} }); drawDesk(false); wMenu(); go('privacy') }
      }
    },
    async custom () {
      const L = cfg.look || {}, bild = (cfg.theme || {}).bg === 'bild'
      const pins = L.pins || ['files', 'settings', 'storage', 'apps', 'downloads', 'claude']
      pane.innerHTML = H('Anpassen') +
        `<h4 class="sgt">Aussehen</h4><div class="sg">
          <div class="rowc"><span>Größe</span><span class="row" style="gap:12px;width:280px"><input type="range" min="80" max="130" step="5" value="${L.zoom || 100}" data-zoom style="flex:1"><b data-zv class="small" style="width:40px;text-align:right">${L.zoom || 100} %</b></span></div>
          <div class="rowc"><span>Ecken</span>${pick('ecken', [['eckig', 'Eckig'], ['normal', 'Normal'], ['rund', 'Rund']], L.ecken || 'normal')}</div>
          <div class="rowc"><span>Schrift</span>${pick('schrift', [['standard', 'Standard'], ['serif', 'Serif'], ['mono', 'Code']], L.schrift || 'standard')}</div>
          <div class="rowc"><span>Widget-Plätze</span>${pick('raster', [['kompakt', 'Kompakt'], ['normal', 'Normal'], ['gross', 'Groß']], L.raster || 'normal')}</div>
          <div class="rowc sgl" data-go="design"><span>Farben und Hell/Dunkel</span><span class="muted">›</span></div></div>
        <h4 class="sgt">Oberfläche</h4><div class="sg">
          <div class="rowc"><span>Glas-Effekt</span>${sw('glas', L.glas === 'an')}</div>
          <div class="rowc"><span>Animationen</span>${sw('animationen', L.animationen !== 'aus')}</div>
          <div class="rowc"><span>Uhr mit Sekunden</span>${sw('sekunden', L.sekunden === 'an')}</div>
          <div class="rowc"><span>Datum in der Leiste</span>${sw('datum', L.datum === 'an')}</div>
          <div class="rowc"><span>Claude-Eingabe unten</span>${sw('claudeleiste', L.claudeleiste !== 'aus')}</div>
          <div class="rowc"><span>Gruß</span><input class="field" style="width:240px" maxlength="60" data-gruss value="${escH(L.gruss || '')}" placeholder="Los geht's, Jakob."></div></div>
        <h4 class="sgt">Hintergrund</h4><div class="sg">
          <div class="rowc"><span>Eigenes Bild</span><span class="row" style="gap:8px">${bild ? '<button class="btn sm ghost" data-a="nowall">Entfernen</button>' : ''}<label class="btn sm ghost">Wählen<input type="file" accept="image/png,image/jpeg,image/webp" data-wall hidden></label></span></div>
          <div class="rowc"><span>Abdunkeln</span><span class="row" style="gap:12px;width:280px"><input type="range" min="0" max="80" step="5" value="${L.abdunkeln ?? 35}" data-dim style="flex:1"><b data-dv class="small" style="width:40px;text-align:right">${L.abdunkeln ?? 35} %</b></span></div></div>
        <h4 class="sgt">Im Startmenü</h4><div class="sg sgp"><div class="pins">${[...Object.entries(APPS).map(([k, A]) => [k, A.title]), ['claude', 'Claude']].map(([k, n]) => `<label class="pinc"><input type="checkbox" value="${k}" ${pins.includes(k) ? 'checked' : ''}> ${escH(n)}</label>`).join('')}</div></div>
        <details class="sgd"><summary class="sgt">Für Profis</summary><div class="sg sgp">
          <textarea class="field mono" rows="5" data-css spellcheck="false" placeholder="#top { background: #000 }">${escH(L.css || '')}</textarea>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-a="css">CSS übernehmen</button><span style="flex:1"></span><button class="btn sm ghost" data-a="exp">Sichern</button><label class="btn sm ghost">Laden<input type="file" accept="application/json,.json" data-imp hidden></label><button class="btn sm ghost red2" data-a="reset">Zurücksetzen</button></div></div></details>
        `
      pane.querySelector('[data-go]').onclick = () => go('design')
      const z = pane.querySelector('[data-zoom]'); z.oninput = () => pane.querySelector('[data-zv]').textContent = z.value + ' %'; z.onchange = () => setLook({ zoom: +z.value === 100 ? '' : +z.value })
      pane.querySelectorAll('[data-lk]').forEach(b => b.onclick = async () => { await setLook({ [b.dataset.lk]: b.dataset.v === 'normal' || b.dataset.v === 'standard' ? '' : b.dataset.v }); if (b.dataset.lk === 'raster') drawDesk(false); go('custom') })
      const SW = { glas: ['an', ''], animationen: ['', 'aus'], sekunden: ['an', ''], datum: ['an', ''], claudeleiste: ['', 'aus'] }
      pane.querySelectorAll('[data-sw]').forEach(b => b.onclick = async () => { const k = b.dataset.sw, on = b.classList.contains('on'); await setLook({ [k]: on ? SW[k][1] : SW[k][0] }); go('custom') })
      pane.querySelector('[data-gruss]').onchange = e => setLook({ gruss: e.target.value.trim() })
      const d = pane.querySelector('[data-dim]'); if (d) { d.oninput = () => pane.querySelector('[data-dv]').textContent = d.value + ' %'; d.onchange = () => setLook({ abdunkeln: +d.value }) }
      pane.querySelector('[data-wall]').onchange = e => {
        const f = e.target.files[0]; if (!f) return; if (f.size > 80e6) return toast('Bild ist größer als 80 MB')
        const r = new FileReader(); r.onload = async () => { if (await sys('sys:wallSet', r.result)) { WALL = await sys('sys:wallGet'); await setTheme({ bg: 'bild' }); go('custom') } else toast('Dieses Bild geht nicht') }; r.readAsDataURL(f)
      }
      pane.querySelectorAll('.pinc input').forEach(i => i.onchange = () => setLook({ pins: [...pane.querySelectorAll('.pinc input:checked')].map(x => x.value).concat(pins.filter(k => k.startsWith('app:'))) }))
      pane.querySelector('[data-imp]').onchange = e => {
        const f = e.target.files[0]; if (!f) return
        const r = new FileReader(); r.onload = async () => { let o; try { o = JSON.parse(r.result) } catch {} const c = await sys('sys:cfgImport', o); if (!c) return toast('Das ist keine D.I.R.K.-Einstellungsdatei'); cfg = await window.os.cfg(); applyTheme(); drawDesk(false); wMenu(); toast('Einstellungen geladen'); go('custom') }; r.readAsText(f)
      }
      pane.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return
        if (a === 'css') { await setLook({ css: pane.querySelector('[data-css]').value.slice(0, 20000) }); toast('CSS übernommen') }
        if (a === 'nowall') { await sys('sys:wallSet', null); WALL = null; await setTheme({ bg: 'login' }); go('custom') }
        if (a === 'exp') { const p = await sys('sys:cfgExport'); notice('Gesichert: ' + p) }
        if (a === 'reset' && await dialog({ title: 'Aussehen zurücksetzen?', text: 'Größe, Ecken, Schrift, Gruß, eigenes CSS und angeheftete Apps gehen auf Standard. Widgets und Farben bleiben.', ok: 'Zurücksetzen', danger: true })) { cfg = await window.os.setCfg({ look: {} }); applyLook(); drawDesk(false); go('custom') }
      }
    }
  }
}
