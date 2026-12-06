const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const eur = n => Math.round(n).toLocaleString('de-DE') + ' €'
let cfg, busy = false, cur = null

function toast (t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 2200) }

// ---- Uhr und Gruss ----
function tick () {
  const d = new Date(), h = d.getHours()
  $('#clock').textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  const days = Math.max(0, Math.ceil((new Date(2030, 0, 1) - d) / 864e5)).toLocaleString('de-DE')
  $('#days').textContent = days + ' Tage bis D.I.R.K.'; $('#days2').textContent = days
  $('#hello').textContent = h < 11 ? 'Guten Morgen.' : h < 18 ? 'Was machen wir?' : 'Guten Abend.'
}

// ---- Gespraech mit Claude ----
const CHIPS = [
  ['Was steht heute an?', 'Was steht heute an? Schau in meine offenen Punkte und meinen Plan und sag mir die 3 wichtigsten Dinge.'],
  ['Training', 'Ich will trainieren. Welcher Tag ist heute dran laut meinem Fitness-Plan? Oeffne die Glow Up Trainingsseite.'],
  ['Antworten von Firmen?', 'Haben Firmen auf meine Anfrage-Mails geantwortet? Schau in Spark nach und fass zusammen.'],
  ['Prototyp weiterbauen', 'Wo stehe ich beim Prototyp und was ist der naechste Schritt?'],
  ['Notiz anlegen', 'Ich will eine neue Notiz im Vault anlegen. Frag mich, worum es geht.']
]
function chips () {
  $('#chips').innerHTML = CHIPS.map((c, i) => `<button class="chip" data-i="${i}">${esc(c[0])}</button>`).join('')
  $$('.chip').forEach(b => b.onclick = () => send(CHIPS[+b.dataset.i][1], CHIPS[+b.dataset.i][0]))
}

function add (cls, html) { $('#empty').hidden = true; const el = document.createElement('div'); el.className = 'm ' + cls; el.innerHTML = html; $('#msgs').appendChild(el); scroll(); return el }
const scroll = () => { const c = $('#chat'); c.scrollTop = c.scrollHeight }
function setBusy (b, label) {
  busy = b; $('#send').classList.toggle('busy', b); $('#send').innerHTML = icon(b ? 'stop' : 'up', 18)
  $('#status').hidden = !b; if (label) $('#status span').textContent = label
}
function send (text, shown) {
  text = text.trim(); if (!text || busy) return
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
    const what = (TOOLNAMES[m.name] || m.name) + (m.info ? ': ' + String(m.info).split(/[\\/]/).pop().slice(0, 60) : '')
    setBusy(true, what.charAt(0).toUpperCase() + what.slice(1) + ' …')
    if (!cur.tools) { cur.tools = document.createElement('div'); cur.tools.className = 'tools'; $('#msgs').appendChild(cur.tools); cur.el = null; cur.text = '' }
    cur.tools.insertAdjacentHTML('beforeend', `<span>${esc(TOOLNAMES[m.name] || m.name)}</span>`); scroll()
  }
  if (m.t === 'done' && m.error) {
    if (m.login) {
      const el = add('ai', '<p>Ich bin auf diesem Rechner noch nicht angemeldet. Klick auf Anmelden, dann öffnet sich ein Fenster. Dort tippst du <code>/login</code> und wählst <b>Claude-Konto mit Abo</b>, nicht „Anthropic Console“. Dann läuft alles über dein Abo und kostet kein Guthaben. Danach schreibst du mir einfach nochmal.</p><button class="loginBtn">Anmelden</button>')
      el.querySelector('button').onclick = () => window.os.login()
    } else add('ai', `<p class="err">${esc(m.text || 'Da ist etwas schiefgelaufen.')}</p>`)
  }
  if (m.t === 'error') add('ai', `<p class="err">${esc(m.text)}</p>`)
  if (m.t === 'end') { setBusy(false); cur = null; refresh() }
})
function links (el) {
  el.querySelectorAll('a').forEach(a => {
    a.onclick = e => {
      e.preventDefault()
      if (a.dataset.note) window.os.note(a.dataset.note)
      else if (/^(obsidian:|https?:)/.test(a.getAttribute('href') || '')) window.os.open(a.getAttribute('href'))
    }
  })
}

$('#form').onsubmit = e => { e.preventDefault(); if (busy) { window.os.stop(); return } const v = $('#in').value; $('#in').value = ''; grow(); send(v) }
const grow = () => { const t = $('#in'); t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight) + 'px' }
$('#in').oninput = grow
$('#in').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#form').requestSubmit() } }
$('#fresh').onclick = async () => { if (busy) return; await window.os.fresh(); $('#msgs').innerHTML = ''; $('#empty').hidden = false; toast('Neues Gespräch') }

// ---- Seitenleiste ----
function show (p) {
  $$('.r[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === p))
  $('#today').hidden = p !== 'today'; $('#vault').hidden = p !== 'vault'
  if (p === 'vault') setTimeout(() => $('#q').focus(), 50)
  if (!p) $('#in').focus()
}
$$('.r[data-p]').forEach(b => b.onclick = () => show(b.classList.contains('on') && b.dataset.p ? '' : b.dataset.p))

function phases () {
  const y = new Date().getFullYear()
  const P = [[2026, 2027, '2026/27', 'Beweisen'], [2028, 2028, '2028', 'Pilot'], [2029, 2029, '2029', 'Vorbereiten'], [2030, 2030, '2030', 'Gründen']]
  $('#phases').innerHTML = P.map(([a, b, t, s]) => `<div class="ph ${y > b ? 'done' : y >= a ? 'now' : ''}"><b>${t}</b>${s}</div>`).join('')
}
function kapital () {
  const now = +cfg.kapital || 0, goal = +cfg.kapitalZiel || 15000
  $('#kNow').textContent = eur(now) + ' / ' + eur(goal)
  $('#kBar').style.width = Math.min(100, now / goal * 100) + '%'
  const months = Math.max(1, (2029 - new Date().getFullYear()) * 12 + 12 - new Date().getMonth())
  $('#kNote').textContent = now >= goal ? 'Ziel erreicht.' : `Noch ca. ${eur((goal - now) / months)} pro Monat bis Ende 2029.`
}
$('#kEdit').onclick = () => {
  const blk = $('#kEdit').closest('.block'); if (blk.querySelector('input')) return
  const inp = document.createElement('input'); inp.type = 'number'; inp.className = 'field'; inp.value = cfg.kapital || 0
  blk.insertBefore(inp, blk.querySelector('.bar')); inp.focus(); inp.select()
  let saved = false
  const save = async () => { if (saved) return; saved = true; cfg = await window.os.setCfg({ kapital: +inp.value || 0 }); inp.remove(); kapital(); toast('Gespeichert') }
  inp.onkeydown = e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { saved = true; inp.remove() } }
  inp.onblur = save
}
async function tasks () {
  const list = await window.os.tasks()
  $('#tCount').textContent = list.length ? '· ' + list.length : ''
  $('#tasks').innerHTML = list.length ? list.slice(0, 10).map((t, i) => `<div class="task" data-i="${i}"><button class="box" title="Erledigt">${icon('check', 12)}</button><div>${esc(t.text)}<small>${esc(t.group)}</small></div><button class="ask">fragen</button></div>`).join('') : '<div class="dim small">Nichts offen.</div>'
  $$('.task').forEach(el => {
    const t = list[+el.dataset.i]
    el.querySelector('.box').onclick = async () => { if (await window.os.done(t)) { el.classList.add('ok'); toast('Im Vault abgehakt'); setTimeout(tasks, 900) } }
    el.querySelector('.ask').onclick = () => { show(''); send('Hilf mir bei diesem offenen Punkt: ' + t.text, t.text) }
  })
}
let timer
$('#q').oninput = () => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const hits = await window.os.search($('#q').value)
    $('#results').innerHTML = hits.map(h => `<div class="res" data-n="${esc(h.name)}"><b>${esc(h.name)}</b><span>${esc(h.snip || h.folder)}</span></div>`).join('')
    $$('.res').forEach(r => r.onclick = () => window.os.note(r.dataset.n))
  }, 140)
}
async function refresh () {
  const s = await window.os.stats()
  $('#vInfo').textContent = s.vaultOk ? s.notes + ' Notizen' + (s.latest ? ' · zuletzt: ' + s.latest.name : '') : 'Vault-Ordner nicht gefunden.'
  tasks()
}

// ---- Ein/Aus und Tasten ----
$('#powerBtn').onclick = e => { e.stopPropagation(); $('#powerMenu').hidden = !$('#powerMenu').hidden }
document.addEventListener('click', () => $('#powerMenu').hidden = true)
$$('#powerMenu button').forEach(b => b.onclick = () => window.os.power(b.dataset.p))
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); show('vault') }
  if (e.key === 'Escape') show('')
})

;(async () => {
  ['#bootMark', '#railMark', '#heroMark'].forEach(s => $(s).innerHTML = MARK)
  const ic = ['chat', 'sun', 'vault']; $$('.r[data-p]').forEach((b, i) => b.innerHTML = icon(ic[i], 21))
  $('#powerBtn').innerHTML = icon('power', 20); $('#send').innerHTML = icon('up', 18)
  cfg = await window.os.cfg()
  tick(); setInterval(tick, 1000); chips(); phases(); kapital(); refresh(); setInterval(refresh, 60000)
  setTimeout(() => { $('#boot').classList.add('gone'); $('#in').focus() }, 1400)
})()
