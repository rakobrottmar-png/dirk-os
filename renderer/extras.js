// D.I.R.K. 1.4: Musik, Lautstaerke-Anzeige, Fenster anderer Programme, Meldungen von dirkctl
Object.assign(P, {
  next: '<path d="M6 5l9 7-9 7z"/><path d="M18 5v14"/>',
  prev: '<path d="M18 5l-9 7 9 7z"/><path d="M6 5v14"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  shield2: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'
})

// ---------- Musik-Widget: zeigt und steuert, was gerade laeuft ----------
const fmtT = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
W.musik = { title: 'Musik', icon: 'music', w: 360, h: 190,
  html: () => `<div class="mus"><div class="mart"></div><div class="minfo"><b class="mt">Lädt …</b><span class="ma muted"></span><div class="mbar2"><i></i></div><div class="mtime muted small"><span class="mp"></span><span class="ml"></span></div></div></div>
    <div class="mctl"><button class="ico" data-m="zurueck" title="Zurück">${icon('prev', 17)}</button><button class="mplay" data-m="play" title="Abspielen / Pause">${icon('play', 18)}</button><button class="ico" data-m="weiter" title="Weiter">${icon('next', 17)}</button><span class="sp"></span><button class="btn sm ghost" data-open="1">Spotify</button></div>`,
  init (el) {
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { await sys('sys:musicCtl', { do: b.dataset.m }); setTimeout(() => W.musik.load(el), 300) })
    el.querySelector('[data-open]').onclick = async () => {
      const all = await window.os.apps(), hit = all.find(a => /spotify/i.test(a.name))
      if (hit) { window.os.openApp(hit.id); toast('Spotify startet') } else WM.open('apps', 'recommended')
    }
    el.__n = 0; W.musik.load(el)
  },
  tick (el) { if (++el.__n % 2 === 0) W.musik.load(el) },
  async load (el) {
    const m = await sys('sys:music').catch(() => ({ none: true }))
    const set = (s, v) => { const x = el.querySelector(s); if (x) x.textContent = v }
    if (m.unsupported) { set('.mt', 'Musik'); set('.ma', 'Im echten D.I.R.K. siehst du hier, was in Spotify, Firefox oder VLC läuft.'); el.querySelector('.mart').innerHTML = icon('music', 26); return }
    if (m.none) { set('.mt', 'Gerade läuft nichts'); set('.ma', m.missing ? 'Medien-Steuerung fehlt.' : 'Starte Spotify oder ein Video.'); el.querySelector('.mart').innerHTML = icon('music', 26); el.querySelector('.mbar2 i').style.width = '0'; set('.mp', ''); set('.ml', ''); return }
    set('.mt', m.title || 'Unbekannter Titel'); set('.ma', (m.artist || '') + (m.player ? ' · ' + m.player : ''))
    const art = el.querySelector('.mart'); if (m.art) { if (art.dataset.src !== m.art) { art.innerHTML = `<img src="${m.art}" alt="">`; art.dataset.src = m.art } } else { art.innerHTML = icon('music', 26); art.dataset.src = '' }
    el.querySelector('.mplay').innerHTML = icon(m.playing ? 'pause' : 'play', 18)
    el.querySelector('.mbar2 i').style.width = (m.len ? Math.min(100, m.pos / m.len * 100) : 0) + '%'
    set('.mp', m.len ? fmtT(m.pos) : ''); set('.ml', m.len ? fmtT(m.len) : '')
  }
}
if (!ORDER.includes('musik')) ORDER.splice(2, 0, 'musik')
if (!DEF.includes('musik')) DEF.splice(DEF.indexOf('geld') + 1, 0, 'musik')

// ---------- Lautstaerke-/Helligkeits-Anzeige (bei den Tasten auf der Tastatur) ----------
function osd (o) {
  let el = $('#osd'); if (!el) { el = document.createElement('div'); el.id = 'osd'; document.body.appendChild(el) }
  const ic = o.kind === 'hell' ? 'sun' : o.muted || o.val === 0 ? 'mute' : 'vol'
  el.innerHTML = `${icon(ic, 20)}<div class="obar"><i style="width:${o.muted ? 0 : Math.min(100, o.val)}%"></i></div><b>${o.muted ? 'Stumm' : Math.round(o.val) + ' %'}</b>`
  el.classList.add('on'); clearTimeout(osd.t); osd.t = setTimeout(() => el.classList.remove('on'), 1500)
}

// ---------- Meldung oben rechts (z. B. Erinnerungen von Claude) ----------
function notice (text) {
  let box = $('#notes'); if (!box) { box = document.createElement('div'); box.id = 'notes'; document.body.appendChild(box) }
  const n = document.createElement('div'); n.className = 'note3'
  n.innerHTML = `<span class="mark xs">${MARK}</span><div><b>D.I.R.K.</b><p>${escH(text)}</p></div><button class="ico" title="Schließen">${icon('x', 13)}</button>`
  box.appendChild(n); n.querySelector('button').onclick = () => n.remove()
  setTimeout(() => n.classList.add('bye'), 9000); setTimeout(() => n.remove(), 9400)
}

// ---------- Fenster anderer Programme in der Taskleiste (nur im echten D.I.R.K.) ----------
const XW = (() => {
  let list = [], off = false
  async function poll () {
    if (off) return
    const r = await sys('sys:windows').catch(() => null)
    if (!r || r.unsupported || r.missing) { off = true; draw(); return }
    const sig = JSON.stringify(r.list.map(w => [w.id, w.title, w.active]))
    if (sig !== poll.sig) { poll.sig = sig; list = r.list; draw() }
  }
  function draw () {
    let box = $('#xtask'); if (!box) { box = document.createElement('div'); box.id = 'xtask'; $('#task').after(box) }
    box.innerHTML = list.map(w => `<button class="tk x" data-x="${escH(w.id)}" title="${escH(w.title)}">${appLogo(w.cls, 'sm')}<span>${escH(w.title)}</span></button>`).join('')
    box.querySelectorAll('[data-x]').forEach(b => {
      b.onclick = () => sys('sys:windowAct', { id: b.dataset.x, do: 'focus' })
      b.onauxclick = e => { if (e.button === 1) sys('sys:windowAct', { id: b.dataset.x, do: 'close' }) }
    })
  }
  setTimeout(() => { poll(); setInterval(poll, 2000) }, 2500)
  return { list: () => list }
})()

// ---------- Befehle von dirkctl, die etwas zeigen ----------
window.os.onCtl && window.os.onCtl(async m => {
  if (m.osd) osd(m.osd)
  if (m.start) startMenu(true)
  if (m.notify) notice(m.notify)
  if (m.ask && m.ask.do === 'close') {
    if (await dialog({ title: '„' + m.ask.title + '“ schließen?', text: 'Claude möchte dieses Fenster schließen. Nicht gespeicherte Sachen gehen verloren.', ok: 'Schließen', danger: true })) sys('sys:windowAct', { id: m.ask.id, do: 'close' })
  }
})

// Einmalig: das neue Musik-Widget auch bei schon eingerichteten Schreibtischen einblenden
;(async () => {
  const c = await window.os.cfg()
  if (c.widgets && !c.widgets.includes('musik') && !c.musikAdded) { const w = [...c.widgets], i = w.indexOf('geld'); w.splice(i < 0 ? w.length : i + 1, 0, 'musik'); cfg = await window.os.setCfg({ widgets: w, musikAdded: true }) }
})()
