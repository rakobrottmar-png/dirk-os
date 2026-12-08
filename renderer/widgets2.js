// D.I.R.K. 1.2: KI, Geld, Kunden, Gewohnheiten, Apps, Wetter
const today = () => new Date().toISOString().slice(0, 10)
const setC = async p => { cfg = await window.os.setCfg(p); return cfg }
const uid = () => Math.random().toString(36).slice(2, 9)
const total = () => (+cfg.kapital || 0) + (cfg.income || []).reduce((s, x) => s + x.amt, 0)
const GOAL = () => +cfg.goal || 25000
function refreshW (id) { const el = document.querySelector(`.w[data-id=${id}]`); if (el && W[id].init) W[id].init(el) }
const orb = '<span class="orb"></span>'

// ---------- KI-Briefing ----------
W.briefing = { title: 'KI-Briefing', icon: 'spark', w: 420, h: 300,
  html: () => `<div class="brief" data-k="t"></div><div class="row" style="margin-top:auto;gap:6px;flex-wrap:wrap">
    <button class="btn sm" data-q="day">${icon('spark', 13)} Mein Tag</button><button class="btn sm ghost" data-q="money">Geld-Idee</button><button class="btn sm ghost" data-q="week">Wochenziel</button></div>`,
  init (el) {
    const box = el.querySelector('[data-k=t]'), b = cfg.briefing
    box.innerHTML = b && b.text ? md(b.text) + `<div class="muted small">${escH(b.label)} · ${new Date(b.at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</div>`
      : '<p class="muted">Ich lese deinen Vault und sage dir, was heute wirklich zählt. Klick auf „Mein Tag“.</p>'
    const Q = {
      day: ['Mein Tag', 'Lies im Vault "07 Entscheidungen & Aufgaben/Offene Punkte & Nächste Schritte.md" und "02 Geschäft & Finanzen/Start 2030 – Fahrplan.md". Nenne die 3 wichtigsten Dinge für heute als Liste (je eine Zeile, konkret) und einen kurzen motivierenden Satz.'],
      money: ['Geld-Idee', 'Lies "02 Geschäft & Finanzen/IT-Aufträge – So geht\'s.md" und "02 Geschäft & Finanzen/25.000 € bis 2029 verdienen.md". Gib mir EINE konkrete Sache, die ich heute oder diese Woche tun kann, um Geld zu verdienen (wen ansprechen, was anbieten, welcher Preis). Max 4 Zeilen.'],
      week: ['Wochenziel', 'Lies "07 Entscheidungen & Aufgaben/Offene Punkte & Nächste Schritte.md". Formuliere EIN messbares Ziel für diese Woche und 3 Schritte dorthin.']
    }
    el.querySelectorAll('[data-q]').forEach(btn => btn.onclick = async () => {
      const [label, prompt] = Q[btn.dataset.q]
      box.innerHTML = `<div class="think">${orb}<span>Ich lese deinen Vault …</span></div>`
      const r = await window.os.quick(prompt)
      if (r.text) { await setC({ briefing: { text: r.text, label, at: Date.now() } }); W.briefing.init(el) }
      else box.innerHTML = r.login ? '<p>Erst anmelden: unten etwas an Claude schreiben, dann erscheint der Anmelde-Knopf.</p>' : `<p class="err">${escH(r.error)}</p>`
    })
  } }

// ---------- Geld & Ziel ----------
const SRC = ['IT-Auftrag', 'Ferienjob', 'Minijob', 'Geschenk', 'Sonstiges', 'Ausgabe']
W.geld = { title: 'Geld & Ziel 2029', icon: 'money', w: 420, h: 330,
  html: () => `<div class="row" style="align-items:baseline;justify-content:space-between"><span class="big" data-k="n"></span><span class="muted" data-k="p"></span></div>
    <div class="bar"><i data-k="b"></i></div><div class="muted small" data-k="t"></div>
    <svg class="chart" data-k="c" viewBox="0 0 380 90" preserveAspectRatio="none"></svg>
    <form class="row add" data-k="f"><input class="field" type="number" step="1" placeholder="Betrag €" required style="width:110px"><select class="field" style="width:auto">${SRC.map(s => `<option>${s}</option>`).join('')}</select><button class="btn sm">${icon('plus', 13)}</button></form>`,
  init (el) {
    const sum = total(), g = GOAL(), inc = cfg.income || []
    el.querySelector('[data-k=n]').textContent = eur(sum)
    el.querySelector('[data-k=p]').textContent = Math.floor(sum / g * 100) + ' % von ' + eur(g)
    el.querySelector('[data-k=b]').style.width = Math.min(100, Math.max(0, sum / g * 100)) + '%'
    const m = Math.max(1, (2029 - new Date().getFullYear()) * 12 + 12 - new Date().getMonth())
    el.querySelector('[data-k=t]').textContent = sum >= g ? 'Ziel erreicht. Stark.' : `Noch ${eur(g - sum)}: ca. ${eur((g - sum) / m)} pro Monat bis Ende 2029.`
    // letzte 6 Monate als Balken
    const months = [...Array(6)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return d.toISOString().slice(0, 7) })
    const vals = months.map(k => inc.filter(x => x.d.startsWith(k)).reduce((s, x) => s + x.amt, 0)), mx = Math.max(100, ...vals.map(Math.abs))
    el.querySelector('[data-k=c]').innerHTML = vals.map((v, i) => { const h = Math.abs(v) / mx * 62, x = i * 64 + 6
      return `<rect x="${x}" y="${70 - h}" width="50" height="${Math.max(2, h)}" rx="6" fill="${v < 0 ? '#c9a227' : i === 5 ? '#d97757' : '#ecd2c6'}"><title>${eur(v)}</title></rect>
        <text x="${x + 25}" y="86" text-anchor="middle" font-size="10" fill="#73726c">${new Date(months[i] + '-01').toLocaleDateString('de-DE', { month: 'short' })}</text>` }).join('')
    el.querySelector('[data-k=f]').onsubmit = async e => {
      e.preventDefault()
      const [a, s] = e.target.querySelectorAll('input,select'); let amt = Math.round(+a.value); if (!amt) return
      if (s.value === 'Ausgabe') amt = -Math.abs(amt)
      await setC({ income: [...inc, { id: uid(), d: today(), amt, src: s.value }] })
      toast((amt > 0 ? '+' : '') + eur(amt) + ' verbucht'); W.geld.init(el)
    }
  } }

// ---------- Kunden & Aufträge (Kanban) ----------
const COLS = [['lead', 'Kontakt'], ['offer', 'Angebot'], ['job', 'Auftrag'], ['paid', 'Bezahlt']]
W.pipeline = { title: 'Kunden & Aufträge', icon: 'users', w: 640, h: 330,
  html: () => `<div class="kan" data-k="k"></div><form class="row add" data-k="f"><input class="field" placeholder="Neuer Kunde, z. B. Sportverein Leutkirch – Website" required><input class="field" type="number" placeholder="€" style="width:90px"><button class="btn sm">${icon('plus', 13)}</button></form>`,
  init (el) {
    const deals = cfg.deals || [], k = el.querySelector('[data-k=k]')
    k.innerHTML = COLS.map(([c, t]) => { const ds = deals.filter(d => d.col === c), s = ds.reduce((a, d) => a + (+d.amt || 0), 0)
      return `<div class="col" data-c="${c}"><div class="ct">${t}<span>${ds.length ? eur(s) : ''}</span></div>${ds.map(d => `<div class="card" draggable="true" data-id="${d.id}"><b>${escH(d.name)}</b><span>${d.amt ? eur(d.amt) : ''}</span><button class="ai" title="Claude hilft">${icon('spark', 12)}</button></div>`).join('')}</div>` }).join('')
    k.querySelectorAll('.card').forEach(c => {
      c.ondragstart = e => { e.dataTransfer.setData('text', c.dataset.id); c.classList.add('lift') }
      c.ondragend = () => c.classList.remove('lift')
      c.querySelector('.ai').onclick = () => { const d = deals.find(x => x.id === c.dataset.id)
        const step = { lead: 'Schreib mir eine kurze, freundliche Erstnachricht', offer: 'Schreib mir ein kurzes schriftliches Angebot (Leistung, Preis, Termin, 2 Änderungsrunden)', job: 'Mach mir eine Checkliste, um den Auftrag sauber abzuschließen', paid: 'Schreib mir eine kurze Bitte um eine Empfehlung' }[d.col]
        send(`${step} für den Kunden "${d.name}"${d.amt ? ' (Preis ' + d.amt + ' €)' : ''}. Nutze meine Notiz "IT-Aufträge – So geht's". Nichts senden, nur entwerfen.`, `${d.name}: Hilfe beim nächsten Schritt`) }
      c.ondblclick = async () => { if (confirm('Karte entfernen?')) { await setC({ deals: deals.filter(x => x.id !== c.dataset.id) }); W.pipeline.init(el) } }
    })
    k.querySelectorAll('.col').forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add('over') }
      col.ondragleave = () => col.classList.remove('over')
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('over')
        const id = e.dataTransfer.getData('text'), d = deals.find(x => x.id === id); if (!d || d.col === col.dataset.c) return
        const patch = { deals: deals.map(x => x.id === id ? { ...x, col: col.dataset.c } : x) }
        if (col.dataset.c === 'paid' && +d.amt > 0 && !d.booked) { patch.income = [...(cfg.income || []), { id: uid(), d: today(), amt: +d.amt, src: 'IT-Auftrag: ' + d.name }]; patch.deals = patch.deals.map(x => x.id === id ? { ...x, booked: true } : x); toast('+' + eur(d.amt) + ' aufs Startkapital') }
        await setC(patch); W.pipeline.init(el); refreshW('geld')
      }
    })
    el.querySelector('[data-k=f]').onsubmit = async e => {
      e.preventDefault(); const [n, a] = e.target.querySelectorAll('input')
      await setC({ deals: [...deals, { id: uid(), name: n.value.trim(), amt: +a.value || 0, col: 'lead' }] }); W.pipeline.init(el)
    }
  } }

// ---------- Gewohnheiten ----------
const HABITS = ['Training', '1 Firma oder Kunde kontaktiert', '30 Min. D.I.R.K.', '10 Min. lernen']
W.habits = { title: 'Gewohnheiten', icon: 'check', w: 360, h: 300,
  html: () => `<div data-k="l"></div><div class="muted small" style="margin-top:auto" data-k="s"></div>`,
  init (el) {
    const log = cfg.habitLog || {}, hs = cfg.habits || HABITS
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d.toISOString().slice(0, 10) })
    const streak = h => { let n = 0; const d = new Date(); if (!(log[today()] || []).includes(h)) d.setDate(d.getDate() - 1); while ((log[d.toISOString().slice(0, 10)] || []).includes(h)) { n++; d.setDate(d.getDate() - 1) } return n }
    el.querySelector('[data-k=l]').innerHTML = hs.map(h => { const on = (log[today()] || []).includes(h)
      return `<div class="habit ${on ? 'on' : ''}" data-h="${escH(h)}"><button class="box">${icon('check', 12)}</button><span class="hn">${escH(h)}</span><span class="dots">${days.map(d => `<i class="${(log[d] || []).includes(h) ? 'y' : ''}"></i>`).join('')}</span><b>${streak(h) || ''}</b></div>` }).join('')
    const done = (log[today()] || []).length
    el.querySelector('[data-k=s]').textContent = done === hs.length ? 'Alles geschafft heute. So wird man erfolgreich.' : `${done} von ${hs.length} heute · Zahl = Tage am Stück`
    el.querySelectorAll('.habit').forEach(r => r.querySelector('.box').onclick = async () => {
      const t = log[today()] || [], h = r.dataset.h
      await setC({ habitLog: { ...log, [today()]: t.includes(h) ? t.filter(x => x !== h) : [...t, h] } }); W.habits.init(el)
    })
  } }

// ---------- Apps ----------
const FAV = ['obsidian', 'spark', 'blick', 'chrome', 'firefox', 'visual studio code', 'qualitätskontrolle', 'capcut', 'blender', 'thunderbird', 'terminal']
W.apps = { title: 'Apps', icon: 'grid', w: 360, h: 250,
  html: () => `<div class="appgrid" data-k="g"></div><button class="btn sm ghost" data-k="all" style="margin-top:auto;align-self:flex-start">${icon('search', 13)} Alle Apps (Strg+K)</button>`,
  async init (el) {
    const all = await window.os.apps()
    let fav = (cfg.favApps || []).map(id => all.find(a => a.id === id)).filter(Boolean)
    if (!fav.length) fav = FAV.map(f => all.find(a => a.name.toLowerCase().includes(f))).filter((a, i, s) => a && s.indexOf(a) === i).slice(0, 8)
    const g = el.querySelector('[data-k=g]')
    g.innerHTML = fav.map(a => `<button class="app" data-id="${escH(a.id)}" title="${escH(a.name)}">${appLogo(a.name)}<span class="an">${escH(a.name)}</span></button>`).join('') || '<div class="muted">Keine Apps gefunden.</div>'
    g.querySelectorAll('.app').forEach(async b => {
      b.onclick = () => { window.os.openApp(b.dataset.id); toast(b.title + ' startet') }
      if (!isWinApp(b.title, b.dataset.id)) { const ic = await window.os.appIcon(b.dataset.id); if (ic) { const s = b.querySelector('.lg'); s.innerHTML = `<img src="${ic}">`; s.classList.add('orig') } }
    })
    el.querySelector('[data-k=all]').onclick = () => palette('')
  } }

// ---------- Wetter ----------
const WMO = c => c === 0 ? 'Klar' : c <= 3 ? 'Bewölkt' : c <= 48 ? 'Nebel' : c <= 67 ? 'Regen' : c <= 77 ? 'Schnee' : c <= 82 ? 'Schauer' : 'Gewitter'
W.wetter = { title: 'Leutkirch', icon: 'sun', w: 300, h: 190,
  html: () => `<div data-k="w"><div class="muted">Lade Wetter …</div></div>`,
  async init (el) {
    const w = await window.os.weather(), b = el.querySelector('[data-k=w]')
    if (!w || !w.current) { b.innerHTML = '<div class="muted">Kein Internet, kein Wetter.</div>'; return }
    b.innerHTML = `<div class="row" style="align-items:baseline;gap:12px"><span class="big">${Math.round(w.current.temperature_2m)}°</span><span>${WMO(w.current.weather_code)} · Wind ${Math.round(w.current.wind_speed_10m)} km/h</span></div>
      <div class="days">${w.daily.time.slice(1).map((d, i) => `<div><b>${new Date(d).toLocaleDateString('de-DE', { weekday: 'short' })}</b>${Math.round(w.daily.temperature_2m_max[i + 1])}° / ${Math.round(w.daily.temperature_2m_min[i + 1])}°<span>${WMO(w.daily.weather_code[i + 1])}</span></div>`).join('')}</div>`
  } }

// Alte Startkapital-Karte bleibt im Geld-Widget aufgegangen
delete W.kapital
