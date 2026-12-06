// Widgets auf dem Schreibtisch. Jedes kann verschoben, ausgeblendet und wieder eingeblendet werden.
const eur = n => Math.round(n).toLocaleString('de-DE') + ' €'
const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

const W = {
  uhr: { title: 'Jetzt', icon: 'clock', w: 330, h: 190,
    html: () => `<div class="huge" data-k="t"></div><div class="serif accent" style="font-size:20px;margin-top:8px" data-k="g"></div><div class="muted" data-k="d"></div>`,
    tick (el) {
      const d = new Date(), h = d.getHours()
      el.querySelector('[data-k=t]').textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
      el.querySelector('[data-k=g]').textContent = h < 11 ? 'Guten Morgen.' : h < 18 ? 'Schön, dass du da bist.' : 'Guten Abend.'
      el.querySelector('[data-k=d]').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    } },
  gruendung: { title: 'Bis zur Gründung', icon: 'flag', w: 380, h: 190,
    html: () => `<div class="row" style="align-items:baseline"><span class="huge" data-k="n"></span><span class="muted">Tage bis 1. Januar 2030</span></div><div class="phases" data-k="p"></div>`,
    tick (el) {
      const d = new Date(), y = d.getFullYear()
      el.querySelector('[data-k=n]').textContent = Math.max(0, Math.ceil((new Date(2030, 0, 1) - d) / 864e5)).toLocaleString('de-DE')
      const P = [[2026, 2027, '2026/27', 'Beweisen'], [2028, 2028, '2028', 'Pilot'], [2029, 2029, '2029', 'Vorbereiten'], [2030, 2030, '2030', 'Gründen']]
      el.querySelector('[data-k=p]').innerHTML = P.map(([a, b, t, s]) => `<div class="ph ${y > b ? 'done' : y >= a ? 'now' : ''}"><b>${t}</b>${s}</div>`).join('')
    } },
  kapital: { title: 'Startkapital', icon: 'money', w: 300, h: 190,
    html: () => `<div class="big" data-k="n"></div><div class="bar"><i data-k="b"></i></div><div class="muted" style="font-size:12.5px" data-k="t"></div><div class="row" style="margin-top:auto"><button class="btn sm ghost" data-k="e">${icon('plus', 14)} Betrag ändern</button></div>`,
    init (el) {
      const draw = () => {
        const now = +cfg.kapital || 0, goal = +cfg.kapitalZiel || 15000
        el.querySelector('[data-k=n]').innerHTML = `${eur(now)} <span class="muted" style="font-size:16px">von ${eur(goal)}</span>`
        el.querySelector('[data-k=b]').style.width = Math.min(100, now / goal * 100) + '%'
        const m = Math.max(1, (2029 - new Date().getFullYear()) * 12 + 12 - new Date().getMonth())
        el.querySelector('[data-k=t]').textContent = now >= goal ? 'Ziel erreicht.' : `Noch ca. ${eur((goal - now) / m)} pro Monat bis Ende 2029.`
      }
      draw()
      el.querySelector('[data-k=e]').onclick = () => {
        const row = el.querySelector('[data-k=e]').parentNode
        row.innerHTML = `<input class="field" type="number" value="${+cfg.kapital || 0}" style="width:130px"><button class="btn sm">OK</button>`
        const inp = row.querySelector('input'); inp.focus(); inp.select()
        const save = async () => { cfg = await window.os.setCfg({ kapital: +inp.value || 0 }); draw(); row.innerHTML = `<button class="btn sm ghost" data-k="e">${icon('plus', 14)} Betrag ändern</button>`; W.kapital.init(el); toast('Gespeichert') }
        row.querySelector('button').onclick = save; inp.onkeydown = e => { if (e.key === 'Enter') save() }
      }
    } },
  schritte: { title: 'Nächste Schritte', icon: 'list', w: 420, h: 380,
    html: () => `<div class="tasks" data-k="l"></div>`,
    async init (el) {
      const list = await window.os.tasks(), box = el.querySelector('[data-k=l]')
      box.innerHTML = list.length ? list.slice(0, 14).map((t, i) => `<div class="task" data-i="${i}"><button class="box">${icon('check', 12)}</button><div>${escH(t.text)}<small>${escH(t.group)}</small></div><button class="ask">fragen</button></div>`).join('') : '<div class="muted">Nichts offen.</div>'
      box.querySelectorAll('.task').forEach(r => {
        const t = list[+r.dataset.i]
        r.querySelector('.box').onclick = async () => { if (await window.os.done(t)) { r.classList.add('ok'); toast('Im Vault abgehakt'); setTimeout(() => W.schritte.init(el), 900) } }
        r.querySelector('.ask').onclick = () => send('Hilf mir bei diesem offenen Punkt: ' + t.text, t.text)
      })
    } },
  notiz: { title: 'Notizzettel', icon: 'note', w: 300, h: 260,
    html: () => `<textarea class="note" placeholder="Schnell was aufschreiben …"></textarea>`,
    init (el) {
      const ta = el.querySelector('textarea'); ta.value = cfg.note || ''
      let t; ta.oninput = () => { clearTimeout(t); t = setTimeout(() => window.os.setCfg({ note: ta.value }).then(c => cfg = c), 500) }
    } },
  fokus: { title: 'Fokus', icon: 'timer', w: 260, h: 330,
    html: () => `<div class="seg"><button data-m="25" class="on">25</button><button data-m="50">50</button><button data-m="5">Pause</button></div>
      <div class="ring"><svg width="150" height="150"><circle cx="75" cy="75" r="66" fill="none" stroke="#f0eee6" stroke-width="8"/><circle data-k="c" cx="75" cy="75" r="66" fill="none" stroke="#d97757" stroke-width="8" stroke-linecap="round" stroke-dasharray="414.7" stroke-dashoffset="0" style="transition:stroke-dashoffset 1s linear"/></svg><div class="t" data-k="t">25:00</div></div>
      <div class="row" style="justify-content:center"><button class="btn sm" data-k="go">${icon('play', 14)} Start</button><button class="ico" data-k="r" title="Zurücksetzen">${icon('reset', 16)}</button></div>`,
    init (el) {
      let total = 1500, left = 1500, run = null
      const draw = () => {
        el.querySelector('[data-k=t]').textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0')
        el.querySelector('[data-k=c]').style.strokeDashoffset = 414.7 * (1 - left / total)
        el.querySelector('[data-k=go]').innerHTML = run ? icon('pause', 14) + ' Pause' : icon('play', 14) + ' Start'
      }
      const stop = () => { clearInterval(run); run = null; draw() }
      el.querySelectorAll('.seg button').forEach(b => b.onclick = () => { stop(); el.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); total = left = +b.dataset.m * 60; draw() })
      el.querySelector('[data-k=go]').onclick = () => {
        if (run) return stop()
        run = setInterval(() => { left--; if (left <= 0) { stop(); left = total; beep(); toast('Zeit um. Kurz bewegen, dann weiter.') } draw() }, 1000); draw()
      }
      el.querySelector('[data-k=r]').onclick = () => { stop(); left = total; draw() }
      el.__set = m => { stop(); total = left = m * 60; el.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', +x.dataset.m === m)); el.querySelector('[data-k=go]').click() }
      draw()
    } },
  vault: { title: 'Vault', icon: 'vault', w: 330, h: 300,
    html: () => `<input class="field" placeholder="Notiz suchen …" data-k="q"><div data-k="r" style="overflow:auto;margin:8px -4px 0;flex:1"></div><div class="muted" style="font-size:12px" data-k="i"></div>`,
    async init (el) {
      const q = el.querySelector('[data-k=q]'), r = el.querySelector('[data-k=r]'); let t
      const s = await window.os.stats()
      el.querySelector('[data-k=i]').textContent = s.vaultOk ? s.notes + ' Notizen' + (s.latest ? ' · zuletzt ' + s.latest.name : '') : 'Vault-Ordner nicht gefunden.'
      q.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
        const hits = await window.os.search(q.value)
        r.innerHTML = hits.map(h => `<div class="res" data-n="${escH(h.name)}"><b>${escH(h.name)}</b><span>${escH(h.snip || h.folder)}</span></div>`).join('')
        r.querySelectorAll('.res').forEach(x => x.onclick = () => window.os.note(x.dataset.n))
      }, 140) }
    } },
  training: { title: 'Training', icon: 'bolt', w: 300, h: 190,
    html: () => `<div class="serif" style="font-size:22px">Heute schon trainiert?</div><div class="muted" style="margin:4px 0 12px">Plan bis Weihnachten, Glow Up</div>
      <div class="row" style="margin-top:auto"><button class="btn sm" data-k="o">${icon('play', 13)} Training öffnen</button><button class="btn sm ghost" data-k="a">Was ist dran?</button></div>`,
    init (el) {
      el.querySelector('[data-k=o]').onclick = () => window.os.open('https://rakobrottmar-png.github.io/GLow-FIt/training.html')
      el.querySelector('[data-k=a]').onclick = () => send('Welcher Trainingstag ist heute dran laut meinem Fitness-Plan? Kurz und knapp.', 'Was ist heute beim Training dran?')
    } }
}

function beep () {
  try { const a = new AudioContext(); [0, .25, .5].forEach(s => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.15, a.currentTime + s); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + s + .2); o.start(a.currentTime + s); o.stop(a.currentTime + s + .22) }) } catch {}
}

// Standard-Anordnung in Spalten, passend zur Bildschirmbreite
function defaultLayout (ids) {
  const desk = document.getElementById('desk'), Wd = desk.clientWidth, gap = 18, out = {}
  const cols = Math.max(1, Math.floor((Wd - gap) / (330 + gap)))
  const colW = (Wd - gap * (cols + 1)) / cols, hgt = new Array(cols).fill(gap)
  for (const id of ids) {
    let c = hgt.indexOf(Math.min(...hgt))
    out[id] = { x: Math.round(gap + c * (colW + gap) + (colW - W[id].w) / 2), y: hgt[c] }
    hgt[c] += W[id].h + gap
  }
  return out
}
