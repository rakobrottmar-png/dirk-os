const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const esc = escH
let cfg, busy = false, cur = null
const ORDER = ['uhr', 'briefing', 'geld', 'gruendung', 'habits', 'pipeline', 'apps', 'wetter', 'schritte', 'fokus', 'notiz', 'training', 'vault']
const DEF = ['uhr', 'briefing', 'geld', 'habits', 'pipeline', 'gruendung', 'apps', 'wetter', 'schritte', 'fokus']

function toast (t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 2400) }

// ---------- Widgets ----------
function shelfLayout (ids) {
  const desk = $('#desk'), Wd = desk.clientWidth, gap = 18, out = {}, rows = [[]]
  let x = 0
  for (const id of ids) { const w = W[id].w; if (x && x + w > Wd - gap * 2) { rows.push([]); x = 0 } rows[rows.length - 1].push(id); x += w + gap }
  let y = 22
  for (const r of rows) {
    const width = r.reduce((s, id) => s + W[id].w, 0) + gap * (r.length - 1)
    let cx = Math.max(gap, (Wd - width) / 2)
    for (const id of r) { out[id] = { x: Math.round(cx), y }; cx += W[id].w + gap }
    y += Math.max(...r.map(id => W[id].h)) + gap
  }
  return out
}
const visible = () => (cfg.widgets || DEF).filter(id => W[id])
function drawDesk (animate) {
  const desk = $('#desk'); desk.innerHTML = ''
  const lay = { ...shelfLayout(visible()), ...(cfg.layout || {}) }
  visible().forEach((id, i) => {
    const d = W[id]; if (!d) return
    const el = document.createElement('section'); el.className = 'w'; el.dataset.id = id
    el.style.cssText = `width:${d.w}px;height:${d.h}px;left:${lay[id].x}px;top:${lay[id].y}px;animation-delay:${animate ? i * 45 : 0}ms`
    el.innerHTML = `<div class="wh">${icon(d.icon, 15)}<span>${d.title}</span><span class="sp"></span><button class="hide" title="Ausblenden">${icon('x', 13)}</button></div><div class="wb">${d.html()}</div>`
    desk.appendChild(el)
    if (d.init) d.init(el); if (d.tick) d.tick(el)
    el.querySelector('.hide').onclick = () => toggleWidget(id)
    dragify(el)
  })
  setTimeout(spacer, 50)
}
function dragify (el) {
  const h = el.querySelector('.wh')
  h.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return
    const desk = $('#desk'), sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop
    el.classList.add('drag'); h.setPointerCapture(e.pointerId)
    const move = ev => {
      const x = Math.min(Math.max(0, ox + ev.clientX - sx), desk.clientWidth - el.offsetWidth)
      const y = Math.min(Math.max(0, oy + ev.clientY - sy), desk.clientHeight - 40)
      el.style.left = x + 'px'; el.style.top = y + 'px'
    }
    const up = async () => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up)
      el.classList.remove('drag')
      const x = Math.round(el.offsetLeft / 6) * 6, y = Math.round(el.offsetTop / 6) * 6
      el.style.left = x + 'px'; el.style.top = y + 'px'
      spacer()
      cfg = await window.os.setCfg({ layout: { ...(cfg.layout || {}), [el.dataset.id]: { x, y } } })
    }
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up)
  })
}
async function toggleWidget (id) {
  const v = visible().includes(id) ? visible().filter(x => x !== id) : ORDER.filter(x => x === id || visible().includes(x))
  cfg = await window.os.setCfg({ widgets: v }); drawDesk(false); wMenu()
}
function wMenu () {
  $('#wMenu').innerHTML = ORDER.map(id => `<button data-id="${id}" class="${visible().includes(id) ? 'on' : ''}">${icon(W[id].icon, 16)} ${W[id].title}<span class="chk">${icon('check', 11)}</span></button>`).join('')
  $$('#wMenu button').forEach(b => b.onclick = e => { e.stopPropagation(); toggleWidget(b.dataset.id) })
}
$('#wBtn').onclick = e => { e.stopPropagation(); $('#powerMenu').hidden = true; $('#wMenu').hidden = !$('#wMenu').hidden }
$('#arrange').onclick = async () => {
  cfg = await window.os.setCfg({ layout: {} })
  relayout(); toast('Aufgeräumt')
}

// ---------- Claude ----------
const CHIPS = [
  ['Was steht heute an?', 'Was steht heute an? Schau in meine offenen Punkte und meinen Plan und sag mir die 3 wichtigsten Dinge.'],
  ['Antworten von Firmen?', 'Haben Firmen auf meine Anfrage-Mails geantwortet? Schau nach und fass zusammen.'],
  ['Prototyp weiterbauen', 'Wo stehe ich beim Prototyp und was ist der naechste Schritt?'],
  ['Neue Notiz anlegen', 'Ich will eine neue Notiz im Vault anlegen. Frag mich, worum es geht.'],
  ['Musik an', 'Spiel Musik: Wenn Spotify nicht offen ist, starte es, sonst druecke Play. Nutze dirkctl musik.']
]
function chips () {
  $('#chips').innerHTML = CHIPS.map((c, i) => `<button class="chip" data-i="${i}">${esc(c[0])}</button>`).join('')
  $$('.chip').forEach(b => b.onclick = () => send(CHIPS[+b.dataset.i][1], CHIPS[+b.dataset.i][0]))
}
function relayout () {
  const lay = shelfLayout(visible())
  $$('.w').forEach(el => {
    const p = (cfg.layout || {})[el.dataset.id] || lay[el.dataset.id], max = $('#desk').clientWidth - el.offsetWidth
    el.style.left = Math.max(0, Math.min(p.x, max)) + 'px'; el.style.top = p.y + 'px'
  })
  spacer()
}
// Platzhalter, damit man nach unten scrollen kann, wenn Widgets unter der Eingabe liegen
function spacer () {
  let s = $('#spacer'); if (!s) { s = document.createElement('div'); s.id = 'spacer'; s.style.cssText = 'position:absolute;left:0;width:1px;height:1px'; $('#desk').appendChild(s) }
  s.style.top = Math.max(0, ...$$('.w').map(w => parseInt(w.style.top) + w.offsetHeight)) + 110 + 'px'
}
function openChat (on) { document.body.classList.toggle('chat', on); $('#chat').classList.toggle('closed', !on); setTimeout(relayout, 380) }
$('#closeChat').onclick = () => openChat(false)
function add (cls, html) { $('#empty').hidden = true; const el = document.createElement('div'); el.className = 'm ' + cls; el.innerHTML = html; $('#msgs').appendChild(el); scroll(); return el }
const scroll = () => { const c = $('#msgs'); c.scrollTop = c.scrollHeight }
function setBusy (b, label) {
  busy = b; document.body.classList.toggle('busy', b); $('#send').classList.toggle('busy', b); $('#send').innerHTML = icon(b ? 'stop' : 'up', 17)
  $('#status').hidden = !b; if (label) $('#status span').textContent = label
}
function send (text, shown) {
  text = text.trim(); if (!text || busy) return
  openChat(true)
  add('me', `<div>${esc(shown || text)}</div>`)
  cur = { el: null, text: '', tools: null }
  setBusy(true, 'Denke nach …'); window.os.ask(text)
}
const TOOLNAMES = { Read: 'liest', Write: 'schreibt', Edit: 'ändert', Bash: 'führt aus', PowerShell: 'führt aus', Grep: 'sucht', Glob: 'sucht Dateien', WebSearch: 'sucht im Netz', WebFetch: 'liest Webseite', Task: 'Helfer', Agent: 'Helfer' }
window.os.onClaude(m => {
  if (!cur) cur = { el: null, text: '', tools: null }
  if (m.t === 'text') {
    if (!cur.el) cur.el = add('ai', '')
    cur.text += (cur.text ? '\n\n' : '') + m.text; cur.el.innerHTML = md(cur.text); cur.tools = null; links(cur.el); scroll()
  }
  if (m.t === 'tool') {
    const what = (TOOLNAMES[m.name] || m.name) + (m.info ? ': ' + String(m.info).split(/[\\/]/).pop().slice(0, 50) : '')
    setBusy(true, what.charAt(0).toUpperCase() + what.slice(1) + ' …')
    if (!cur.tools) { cur.tools = document.createElement('div'); cur.tools.className = 'tools'; $('#msgs').appendChild(cur.tools); cur.el = null; cur.text = '' }
    cur.tools.insertAdjacentHTML('beforeend', `<span>${esc(TOOLNAMES[m.name] || m.name)}</span>`); scroll()
  }
  if (m.t === 'done' && m.error) {
    if (m.login) {
      const el = add('ai', '<p>Ich bin auf diesem Rechner noch nicht angemeldet. Klick auf <b>Anmelden</b>. Im Fenster tippst du <code>/login</code> und wählst <b>Claude-Konto mit Abo</b>, nicht „Anthropic Console“. Dann läuft alles über dein Abo und kostet kein Guthaben.</p><button class="btn sm">Anmelden</button>')
      el.querySelector('button').onclick = () => window.os.login()
    } else add('ai', `<p class="err">${esc(m.text || 'Da ist etwas schiefgelaufen.')}</p>`)
  }
  if (m.t === 'error') add('ai', `<p class="err">${esc(m.text)}</p>`)
  if (m.t === 'end') { setBusy(false); cur = null; const s = $('.w[data-id=schritte]'); if (s) W.schritte.init(s) }
})
function links (el) {
  el.querySelectorAll('a').forEach(a => a.onclick = e => {
    e.preventDefault()
    if (a.dataset.note) window.os.note(a.dataset.note)
    else if (/^(obsidian:|https?:)/.test(a.getAttribute('href') || '')) window.os.open(a.getAttribute('href'))
  })
}
$('#bar').onsubmit = e => { e.preventDefault(); if (busy) { window.os.stop(); return } const v = $('#in').value; $('#in').value = ''; grow(); if (v.trim()) send(v); else openChat(true) }
const grow = () => { const t = $('#in'); t.style.height = 'auto'; t.style.height = Math.min(180, t.scrollHeight) + 'px' }
$('#in').oninput = grow
$('#in').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#bar').requestSubmit() } }
$('#fresh').onclick = async () => { if (busy) return; await window.os.fresh(); $$('#msgs > :not(#empty)').forEach(x => x.remove()); $('#empty').hidden = false; toast('Neues Gespräch') }

// ---------- Leiste oben ----------
function tick () {
  const d = new Date()
  $('#clock').textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  $('#date').textContent = d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
  $$('.w').forEach(el => { const t = W[el.dataset.id].tick; if (t) t(el) })
}
function net () { $('#net').innerHTML = icon(navigator.onLine ? 'wifi' : 'wifioff', 15) + (navigator.onLine ? '' : ' Offline') }
async function bat () {
  try { const b = await navigator.getBattery(); const d = () => { $('#bat').innerHTML = b.level < 1 || !b.charging ? icon('battery', 16) + Math.round(b.level * 100) + ' %' : '' }; d(); b.onlevelchange = d; b.onchargingchange = d } catch {}
}
$('#powerBtn').onclick = e => { e.stopPropagation(); $('#wMenu').hidden = true; $('#powerMenu').hidden = !$('#powerMenu').hidden }
document.addEventListener('click', () => { $('#powerMenu').hidden = true; $('#wMenu').hidden = true })
$('#powerBtn').addEventListener('click', () => { $('#startMenu').hidden = true; $('#qs').hidden = true })
$$('#powerMenu button').forEach(b => b.onclick = () => window.os.power(b.dataset.p))
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); $('#in').focus() }
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); palette('') }
  if (e.key === 'Escape') { if (!$('#pal').hidden) { $('#pal').hidden = true; return } openChat(false); document.activeElement.blur() }
})

// ---------- Befehlszeile (Strg+K): Apps, Notizen, Befehle, sonst Claude ----------
let palItems = [], palSel = 0, palTimer, appList = null
function palette (q) {
  $('#pal').hidden = false; const i = $('#palIn'); i.value = q; i.focus(); palRun()
}
function commands (q) {
  const out = [], m = q.match(/^\+?(-?\d+)\s*€?\s*(.*)$/)
  if (m && +m[1]) out.push({ t: 'Befehl', name: `${+m[1] > 0 ? '+' : ''}${eur(+m[1])} verbuchen`, sub: m[2] || 'Sonstiges', run: async () => { await setC({ income: [...(cfg.income || []), { id: uid(), d: today(), amt: +m[1], src: m[2] || 'Sonstiges' }] }); refreshW('geld'); toast('Verbucht') } })
  const tm = q.match(/^timer\s*(\d+)/i)
  if (tm) out.push({ t: 'Befehl', name: `Fokus-Timer ${tm[1]} Minuten`, run: () => startTimer(+tm[1]) })
  const nt = q.match(/^notiz\s+(.+)/i)
  if (nt) out.push({ t: 'Befehl', name: 'Auf den Notizzettel', sub: nt[1], run: async () => { await setC({ note: (cfg.note ? cfg.note + '\n' : '') + nt[1] }); refreshW('notiz'); toast('Notiert') } })
  const kd = q.match(/^kunde\s+(.+?)(\s+(\d+))?$/i)
  if (kd) out.push({ t: 'Befehl', name: 'Neuer Kunde in der Pipeline', sub: kd[1] + (kd[3] ? ' · ' + eur(+kd[3]) : ''), run: async () => { await setC({ deals: [...(cfg.deals || []), { id: uid(), name: kd[1], amt: +kd[3] || 0, col: 'lead' }] }); refreshW('pipeline'); toast('Kunde angelegt') } })
  if (!q) [['Mein Tag (KI-Briefing)', () => document.querySelector('.w[data-id=briefing] [data-q=day]')?.click()], ['Fokus 25 Minuten', () => startTimer(25)], ['Aufräumen', () => $('#arrange').click()], ['Neues Gespräch mit Claude', () => $('#fresh').click()]]
    .forEach(([n, r]) => out.push({ t: 'Befehl', name: n, run: r }))
  return out
}
function startTimer (min) {
  if (!visible().includes('fokus')) toggleWidget('fokus')
  setTimeout(() => { const el = $('.w[data-id=fokus]'); if (!el) return; el.__set && el.__set(min); toast('Fokus ' + min + ' Minuten läuft') }, 80)
}
async function palRun () {
  const q = $('#palIn').value.trim(), ql = q.toLowerCase()
  if (!appList) appList = await window.os.apps()
  const apps = appList.filter(a => !ql || a.name.toLowerCase().includes(ql)).slice(0, ql ? 6 : 8).map(a => ({ t: 'App', name: a.name, id: a.id, run: () => { window.os.openApp(a.id); toast(a.name + ' startet') } }))
  const notes = ql.length > 1 ? (await window.os.search(q)).slice(0, 5).map(h => ({ t: 'Notiz', name: h.name, sub: h.folder, run: () => window.os.note(h.name) })) : []
  const sysA = Object.entries(APPS).filter(([, A]) => !ql || A.title.toLowerCase().includes(ql)).map(([k, A]) => ({ t: 'System', name: A.title, run: () => WM.open(k) }))
  palItems = [...commands(q), ...sysA, ...apps, ...notes]
  if (q) palItems.push({ t: 'Claude', name: 'Claude fragen: ' + q, run: () => send(q) })
  palSel = 0; palDraw()
}
function palDraw () {
  $('#palList').innerHTML = palItems.map((it, i) => `<div class="pi ${i === palSel ? 'sel' : ''}" data-i="${i}"><span class="pt">${it.t}</span><b>${esc(it.name)}</b>${it.sub ? `<span class="muted">${esc(it.sub)}</span>` : ''}</div>`).join('') || '<div class="muted" style="padding:14px">Nichts gefunden.</div>'
  $$('.pi').forEach(el => { el.onclick = () => palGo(+el.dataset.i); el.onmousemove = () => { if (palSel !== +el.dataset.i) { palSel = +el.dataset.i; palDraw() } } })
  const s = $('.pi.sel'); if (s) s.scrollIntoView({ block: 'nearest' })
}
function palGo (i) { const it = palItems[i]; if (!it) return; $('#pal').hidden = true; it.run() }
$('#palIn').oninput = () => { clearTimeout(palTimer); palTimer = setTimeout(palRun, 110) }
$('#palIn').onkeydown = e => {
  if (e.key === 'ArrowDown') { palSel = Math.min(palItems.length - 1, palSel + 1); palDraw(); e.preventDefault() }
  if (e.key === 'ArrowUp') { palSel = Math.max(0, palSel - 1); palDraw(); e.preventDefault() }
  if (e.key === 'Enter') { e.preventDefault(); palGo(palSel) }
}
$('#pal').onclick = e => { if (e.target.id === 'pal') $('#pal').hidden = true }
$('#palBtn').onclick = e => { e.stopPropagation(); palette('') }
addEventListener('online', net); addEventListener('offline', net)
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 200) })

;(async () => {
  ['#bootMark', '#barMark'].forEach(s => $(s).innerHTML = MARK)
  $('#wBtn').innerHTML = icon('grid', 15) + 'Widgets'; $('#arrange').innerHTML = icon('layout', 15) + 'Ordnen'
  $('#palBtn').innerHTML = icon('search', 15) + 'Suchen <kbd>Strg K</kbd>'; $('#palIcon').innerHTML = icon('search', 18)
  $('#powerBtn').innerHTML = icon('power', 17); $('#send').innerHTML = icon('up', 17)
  $('#fresh').innerHTML = icon('plus', 17); $('#closeChat').innerHTML = icon('x', 16)
  cfg = await window.os.cfg()
  // warten, bis wm.js und sysapps.js auch geladen sind
  if (document.readyState === 'loading') await new Promise(r => addEventListener('DOMContentLoaded', r, { once: true }))
  applyTheme()
  $$('#smPower button').forEach(b => b.innerHTML = icon({ lock: 'lock', restart: 'refresh', off: 'power' }[b.dataset.p], 17))
  chips(); wMenu(); net(); bat()
  setTimeout(() => { $('#boot').classList.add('gone'); drawDesk(true); tick(); setInterval(tick, 1000); $('#in').focus() }, 1300)
  setInterval(() => { const s = $('.w[data-id=schritte]'); if (s) W.schritte.init(s) }, 60000)
})()
