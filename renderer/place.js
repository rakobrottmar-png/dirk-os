// D.I.R.K. 1.8: Widgets frei auf jeden Platz im Raster ziehen, auch auf leere Stellen.
// Gespeichert wird pro Widget Spalte und Reihe (cfg.pos). Ohne gespeicherten Platz oder wenn er
// besetzt ist, kommt das Widget auf den ersten freien Platz. Ueberlappen geht nie.
function gridCols () {
  const cs = getComputedStyle(document.documentElement), gc = parseFloat(cs.getPropertyValue('--gc')) || 196
  return Math.max(2, Math.floor(($('#desk').clientWidth - 36 + 18) / (gc + 18)))
}
function layoutGrid () {
  const g = $('#grid'); if (!g) return {}
  const cols = gridCols(), pos = cfg.pos || {}, occ = new Set(), at = {}
  g.style.gridTemplateColumns = `repeat(${cols}, var(--gc,196px))`
  const sp = id => { const [w, h] = span(id); return [Math.min(w, cols), h] }
  const fits = (c, r, w, h) => { if (c < 1 || r < 1 || c + w - 1 > cols) return false; for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (occ.has(x + ',' + y)) return false; return true }
  const take = (c, r, w, h) => { for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) occ.add(x + ',' + y) }
  const ws = [...g.querySelectorAll('.w')], rest = []
  for (const el of ws) {
    const id = el.dataset.id, p = pos[id], [w, h] = sp(id)
    // passt der Platz nicht (schmalerer Bildschirm), erst in derselben Reihe nach links ruecken
    const c = p ? Math.min(p.c, cols - w + 1) : 0
    if (p && fits(c, p.r, w, h)) { take(c, p.r, w, h); at[id] = { c, r: p.r } } else rest.push(el)
  }
  for (const el of rest) {
    const id = el.dataset.id, [w, h] = sp(id)
    find: for (let r = 1; r < 200; r++) for (let c = 1; c <= cols - w + 1; c++) if (fits(c, r, w, h)) { take(c, r, w, h); at[id] = { c, r }; break find }
  }
  let maxR = 1
  for (const el of ws) { const id = el.dataset.id, [w, h] = sp(id), p = at[id]; el.style.gridColumn = `${p.c} / span ${w}`; el.style.gridRow = `${p.r} / span ${h}`; maxR = Math.max(maxR, p.r + h - 1) }
  g.style.gridTemplateRows = `repeat(${maxR + 3}, var(--gr,100px))` // Platz darunter zum Hinziehen
  return at
}
const _drawDesk18 = drawDesk
drawDesk = function (a) { _drawDesk18(a); layoutGrid() }
relayout = function () { flip(() => layoutGrid()) }
nextSize = async function (id) {
  const list = W[id].custom ? Object.keys(SIZES) : ['', 'mittel', 'hoch', 'gross', 'breit', 'riesig']
  const now = (cfg.sizes || {})[id] || (W[id].custom ? W[id].size || 'mittel' : '')
  const next = list[(list.indexOf(now) + 1) % list.length]
  const sizes = { ...(cfg.sizes || {}) }; if (next) sizes[id] = next; else delete sizes[id]
  cfg = await window.os.setCfg({ sizes })
  flip(() => layoutGrid())
  const el = $(`.w[data-id="${id}"]`); if (el) el.querySelector('.wsize').textContent = sizeName(id)
}
// Ziehen: am Kopf immer, im Bearbeiten-Modus am ganzen Widget. Ein Rahmen zeigt den Zielplatz.
dragify = function (el) {
  el.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button, input, textarea, select, a, iframe, [contenteditable]')) return
    if (!editing && !e.target.closest('.wh')) return
    e.preventDefault()
    const g = $('#grid'), r0 = el.getBoundingClientRect(), gx = e.clientX - r0.left, gy = e.clientY - r0.top
    const cs = getComputedStyle(document.documentElement), gc = (parseFloat(cs.getPropertyValue('--gc')) || 196) + 18, gr = (parseFloat(cs.getPropertyValue('--gr')) || 100) + 18
    const id = el.dataset.id, cols = gridCols(), [w, h] = span(id).map((v, i) => i ? v : Math.min(v, cols))
    let moved = false, target = null, slot = null
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return
      if (!moved) { moved = true; el.classList.add('drag'); el.style.animation = 'none'; slot = document.createElement('div'); slot.className = 'slot'; g.appendChild(slot) }
      el.style.transform = 'none'
      const n = el.getBoundingClientRect(), gb = g.getBoundingClientRect(), pad = parseFloat(getComputedStyle(g).paddingLeft) || 0
      el.style.transform = `translate(${ev.clientX - gx - n.left}px,${ev.clientY - gy - n.top}px) scale(1.03)`
      // Zielplatz: obere linke Ecke des gezogenen Widgets, auf das Raster gerundet
      const left = ev.clientX - gx - gb.left - pad - (gb.width - 2 * pad - (cols * gc - 18)) / 2, top = ev.clientY - gy - gb.top - (parseFloat(getComputedStyle(g).paddingTop) || 0)
      const c = Math.max(1, Math.min(cols - w + 1, Math.round(left / gc) + 1)), r = Math.max(1, Math.round(top / gr) + 1)
      target = { c, r }; slot.style.gridColumn = `${c} / span ${w}`; slot.style.gridRow = `${r} / span ${h}`
    }
    const up = async () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      if (!moved) return
      slot && slot.remove()
      const before = el.getBoundingClientRect()
      el.classList.remove('drag'); el.style.transform = ''
      // neuer Platz fuer dieses Widget; was dort liegt, sucht sich einen freien Platz
      const cur = layoutGrid(), pos = { ...cur, [id]: target }
      const hit = (a, b) => { const [aw, ah] = span(a), [bw, bh] = span(b); return pos[a].c < pos[b].c + bw && pos[b].c < pos[a].c + aw && pos[a].r < pos[b].r + bh && pos[b].r < pos[a].r + ah }
      for (const o of Object.keys(pos)) if (o !== id && hit(o, id)) delete pos[o]
      cfg.pos = pos
      flip(() => { cfg.pos = layoutGrid() })
      const after = el.getBoundingClientRect()
      el.animate([{ transform: `translate(${before.left - after.left}px,${before.top - after.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' })
      cfg = await window.os.setCfg({ pos: cfg.pos })
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  })
}
