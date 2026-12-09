// D.I.R.K. 1.8: Leiste oben zum Anheften (wie die Taskleiste). Gespeichert in cfg.look.dock.
// Eintrag: { t: 'sys', k: 'files' } | { t: 'app', id, name } | { t: 'claude' } | { t: 'dir', path, name } | { t: 'web', url, name }
const DOCK_DEF = [{ t: 'sys', k: 'files' }, { t: 'sys', k: 'downloads' }, { t: 'sys', k: 'snip' }, { t: 'claude' }]
const dockList = () => (cfg && cfg.look && cfg.look.dock) || DOCK_DEF
const dockKey = e => e.t === 'app' ? 'app:' + e.id : e.t === 'sys' ? 'sys:' + e.k : e.t === 'dir' ? 'dir:' + e.path : e.t === 'web' ? 'web:' + e.url : 'claude'
const dockName = e => e.t === 'sys' ? (APPS[e.k] || {}).title : e.t === 'claude' ? 'Claude' : e.name
async function dockSave (list) { cfg = await window.os.setCfg({ look: { ...(cfg.look || {}), dock: list.slice(0, 14) } }); drawDock() }
function isDocked (e) { return dockList().some(x => dockKey(x) === dockKey(e)) }
async function dockToggle (e) {
  const l = dockList()
  if (isDocked(e)) { await dockSave(l.filter(x => dockKey(x) !== dockKey(e))); toast('Von der Leiste gelöst') } else { await dockSave([...l, e]); toast('Oben angeheftet') }
}
function dockOpen (e) {
  if (e.t === 'sys') WM.open(e.k); else if (e.t === 'claude') openChat(true)
  else if (e.t === 'dir') WM.open('files', e.path)
  else if (e.t === 'web') window.os.open(e.url)
  else { window.os.openApp(e.id); toast(e.name + ' startet') }
}
function drawDock () {
  let d = document.getElementById('dock')
  if (!d) { d = document.createElement('div'); d.id = 'dock'; $('#startBtn').after(d) }
  const l = dockList().filter(e => e.t !== 'sys' || APPS[e.k])
  d.innerHTML = l.map((e, i) => `<button class="dk" data-i="${i}" title="${escH(dockName(e))}">${e.t === 'app' ? `<span class="dka" data-ic="${escH(e.id)}">${appLogo(e.name, 'sm')}</span>` : appTile(e.t === 'claude' ? 'claude' : e.t === 'dir' ? 'folder' : e.t === 'web' ? 'globe' : e.k, 22)}</button>`).join('')
  d.querySelectorAll('[data-ic]').forEach(el => { if (!isWinApp(el.closest('.dk').title, el.dataset.ic)) iconFor(el.dataset.ic).then(src => { if (src) el.innerHTML = `<span class="lg sm orig"><img src="${src}"></span>` }) })
  d.querySelectorAll('.dk').forEach(b => {
    const e = l[+b.dataset.i]
    b.onclick = () => { if (!b.dataset.moved) dockOpen(e); delete b.dataset.moved }
    b.oncontextmenu = ev => { ev.preventDefault(); ctxMenu(ev, [['Öffnen', () => dockOpen(e)], ...pinItems(e)]) }
    // Ziehen zum Umsortieren
    b.onpointerdown = ev => {
      if (ev.button) return
      const sx = ev.clientX; let moved = false
      const mv = m => {
        if (!moved && Math.hypot(m.clientX - sx, m.clientY - ev.clientY) < 6) return
        b.classList.toggle('away', m.clientY > d.getBoundingClientRect().bottom + 40)
        moved = true; b.classList.add('drag')
        const over = document.elementFromPoint(m.clientX, m.clientY)?.closest('.dk')
        if (over && over !== b) { const all = [...d.children], a = all.indexOf(b), o = all.indexOf(over); d.insertBefore(b, a < o ? over.nextSibling : over) }
      }
      const up = u => {
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up); b.classList.remove('drag')
        if (moved && u.clientY > d.getBoundingClientRect().bottom + 40) { b.dataset.moved = '1'; dockToggle(e); return }
        if (moved) { b.dataset.moved = '1'; dockSave([...d.querySelectorAll('.dk')].map(x => l[+x.dataset.i])) }
      }
      addEventListener('pointermove', mv); addEventListener('pointerup', up)
    }
  })
}
// Anheften und Loesen: Leiste oben und Startmenue
const PIN_DEF = ['files', 'settings', 'apps', 'downloads', 'snip', 'share', 'storage', 'claude']
const pinKey = e => e.t === 'app' ? 'app:' + e.id : e.t === 'claude' ? 'claude' : e.t === 'sys' ? e.k : null
const pinList = () => (cfg.look && cfg.look.pins) || PIN_DEF
async function pinToggle (e) {
  const k = pinKey(e), names = { ...((cfg.look || {}).pinNames || {}) }; let l = pinList()
  if (l.includes(k)) { l = l.filter(x => x !== k); toast('Aus dem Startmenü gelöst') } else { l = [...l, k]; if (e.t === 'app') names[e.id] = e.name; toast('Im Startmenü angeheftet') }
  cfg = await window.os.setCfg({ look: { ...(cfg.look || {}), pins: l, pinNames: names } })
  if (!$('#startMenu').hidden) smDraw()
}
function pinItems (e) {
  const out = [[isDocked(e) ? 'Von Leiste lösen' : 'An Leiste anheften', () => dockToggle(e)]]
  if (pinKey(e)) out.push([pinList().includes(pinKey(e)) ? 'Aus Startmenü lösen' : 'Im Startmenü anheften', () => pinToggle(e)])
  return out
}
// kleines Rechtsklick-Menue
function ctxMenu (ev, items) {
  document.getElementById('ctx')?.remove()
  const m = document.createElement('div'); m.id = 'ctx'; m.className = 'menu'
  m.innerHTML = items.map(([n], i) => `<button data-i="${i}">${escH(n)}</button>`).join('')
  document.body.appendChild(m)
  m.style.left = Math.min(ev.clientX, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = Math.min(ev.clientY, innerHeight - m.offsetHeight - 8) + 'px'
  m.onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-i]'); if (b) { m.remove(); items[+b.dataset.i][1]() } }
  setTimeout(() => addEventListener('pointerdown', function off (e) { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true) } }, true), 0)
}
// Rechtsklick auf eine App (Startmenue, Apps-Widget, Apps-Fenster, Taskleiste): an die Leiste anheften
function appEntryAt (t) {
  const sm = t.closest('#startMenu [data-sys], #startMenu [data-app]')
  if (sm) return sm.dataset.sys ? (sm.dataset.sys === 'claude' ? { t: 'claude' } : { t: 'sys', k: sm.dataset.sys }) : { t: 'app', id: sm.dataset.app, name: sm.textContent.trim() }
  const wa = t.closest('.w[data-id=apps] .app[data-id]'); if (wa) return { t: 'app', id: wa.dataset.id, name: wa.title }
  const ac = t.closest('.ac[data-id]'); if (ac) return { t: 'app', id: ac.dataset.id, name: ac.querySelector('.an2').textContent }
  const tk = t.closest('#task .tk'); if (tk) { const k = Object.keys(APPS).find(k => APPS[k].title === tk.title); if (k) return { t: 'sys', k } }
  return null
}
document.addEventListener('contextmenu', ev => {
  const e = appEntryAt(ev.target); if (!e) return
  ev.preventDefault()
  ctxMenu(ev, pinItems(e))
})
// neu zeichnen, wenn sich das Aussehen aendert (auch ueber dirkctl leiste)
const _applyLook18 = applyLook
applyLook = function () { _applyLook18(); if (cfg) drawDock() }
