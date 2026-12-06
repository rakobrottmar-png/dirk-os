const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const esc = escH
let cfg, busy = false, cur = null
const ORDER = ['uhr', 'gruendung', 'kapital', 'training', 'schritte', 'fokus', 'notiz', 'vault']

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
const visible = () => cfg.widgets || ORDER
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
  ['Neue Notiz anlegen', 'Ich will eine neue Notiz im Vault anlegen. Frag mich, worum es geht.']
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
  busy = b; $('#send').classList.toggle('busy', b); $('#send').innerHTML = icon(b ? 'stop' : 'up', 17)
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
$$('#powerMenu button').forEach(b => b.onclick = () => window.os.power(b.dataset.p))
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); $('#in').focus() }
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); const q = $('.w[data-id=vault] input'); if (q) q.focus() }
  if (e.key === 'Escape') { openChat(false); document.activeElement.blur() }
})
addEventListener('online', net); addEventListener('offline', net)
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 200) })

;(async () => {
  ['#bootMark', '#topMark', '#barMark'].forEach(s => $(s).innerHTML = MARK)
  $('#wBtn').innerHTML = icon('grid', 15) + 'Widgets'; $('#arrange').innerHTML = icon('layout', 15) + 'Ordnen'
  $('#powerBtn').innerHTML = icon('power', 17); $('#send').innerHTML = icon('up', 17)
  $('#fresh').innerHTML = icon('plus', 17); $('#closeChat').innerHTML = icon('x', 16)
  cfg = await window.os.cfg()
  chips(); wMenu(); net(); bat()
  setTimeout(() => { $('#boot').classList.add('gone'); drawDesk(true); tick(); setInterval(tick, 1000); $('#in').focus() }, 1300)
  setInterval(() => { const s = $('.w[data-id=schritte]'); if (s) W.schritte.init(s) }, 60000)
})()
