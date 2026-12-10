// D.I.R.K. 1.10: Dual-Boot (Neustart in Windows) und Wallpaper-Engine-Videos als Hintergrund

// ---------- Neustart in Windows (nur wenn Windows im Startmenue steht) ----------
;(async () => {
  if (!await sys('sys:hasWindows').catch(() => false)) return
  const m = $('#powerMenu'), hr = m && m.querySelector('hr'); if (!hr) return
  const b = document.createElement('button'); b.textContent = 'Neustart in Windows'; b.dataset.p = 'windows'
  hr.before(b)
  b.onclick = async e => {
    e.stopPropagation(); m.hidden = true
    if (!await dialog({ title: 'Windows starten?', text: 'Der PC startet einmal mit Windows. Danach wieder D.I.R.K.', ok: 'Neu starten' })) return
    const r = await window.os.power('windows'); if (r && r.test) toast('Geht nur im echten D.I.R.K.')
  }
})()

// ---------- Wallpaper Engine: Video-Hintergrund ----------
const WEV = document.createElement('video')
WEV.id = 'wevid'; WEV.muted = true; WEV.loop = true; WEV.playsInline = true; WEV.setAttribute('aria-hidden', 'true')
const WEI = document.createElement('img'); WEI.id = 'weimg'; WEI.alt = ''; WEI.setAttribute('aria-hidden', 'true')
document.body.prepend(WEV, WEI)
let weBat = false
function weApply () {
  const w = cfg && cfg.theme && cfg.theme.bg === 'we' && cfg.weWall, vid = !!(w && w.file)
  const sc = !!(w && !w.file && w.type === 'scene'), live = sc && weScene.ok && weScene.key === w.id + '@' + weFps()
  const img = !!(w && !w.file && w.still && !live)
  document.body.classList.toggle('wevideo', vid || img)
  document.body.classList.toggle('wescene', live)
  const dim = `brightness(${(1 - ((cfg && cfg.look || {}).abdunkeln ?? 35) / 100).toFixed(2)})`
  if (vid || img || live) document.body.dataset.bg = 'bild'
  // Szene: laeuft echt hinter D.I.R.K. (Linux, linux-wallpaperengine). Sonst und bis sie laeuft: ihr Vorschaubild
  if (sc) weSceneRun(w.id); else if (weScene.on) { weScene = { on: false }; sys('sys:weSceneStop').catch(() => {}) }
  WEI.style.display = img ? 'block' : 'none'; WEI.style.filter = dim
  if (img) { const s = `dirkwe://w/${w.id}/${encodeURIComponent(w.still)}`; if (WEI.getAttribute('src') !== s) WEI.src = s }
  else if (WEI.getAttribute('src')) WEI.removeAttribute('src')
  WEV.style.display = vid ? 'block' : 'none'
  if (vid) {
    const src = `dirkwe://w/${w.id}/${encodeURIComponent(w.file)}`
    if (WEV.getAttribute('src') !== src) WEV.src = src
    WEV.style.filter = dim
    // Akku sparen: im Akkubetrieb und wenn D.I.R.K. verdeckt ist, steht das Video still
    if (document.hidden || weBat) WEV.pause(); else WEV.play().catch(() => {})
  } else if (WEV.getAttribute('src')) { WEV.pause(); WEV.removeAttribute('src'); WEV.load() }
}
// Szenen: 30 Bilder pro Sekunde am Strom, 10 im Akkubetrieb
let weScene = { on: false }
const weFps = () => weBat ? 10 : 30
async function weSceneRun (id) {
  const key = id + '@' + weFps(); if (weScene.key === key) return
  weScene = { on: true, key, ok: false }
  const r = await sys('sys:weScene', { id, fps: weFps() }).catch(() => ({ ok: false }))
  if (weScene.key !== key) return
  weScene.ok = !!r.ok; weScene.err = r.err || ''; weApply()
}
// Der App Wallpaper Engine folgen: wechselt man dort den Hintergrund, zeigt D.I.R.K. ihn (abschaltbar)
async function weFollow (s) {
  if (!s || !cfg || cfg.weFollow === false || cfg.weLast === s.id) return
  if (!s.ok && !s.still && s.type !== 'scene') return
  cfg = await window.os.setCfg({ weLast: s.id, weWall: { id: s.id, file: s.file || '', still: s.ok ? '' : s.still, title: s.title, type: s.type } })
  await setTheme({ bg: 'we' })
}
window.os.onCtl(m => { if (m.weSel) weFollow(m.weSel) })
const _applyTheme22 = applyTheme
applyTheme = function () { _applyTheme22(); weApply() }
document.addEventListener('visibilitychange', weApply)
async function weBattery () { const b = await sys('sys:battery').catch(() => null); weBat = !!(b && !b.none && !b.unsupported && b.status === 'Discharging'); weApply() }
weBattery(); setInterval(weBattery, 60e3)
weApply()
sys('sys:weSelected').then(weFollow, () => {})

// Auswahl in Einstellungen → Anpassen
const _extra22 = EXTRA_PANES
EXTRA_PANES = function (ctx) {
  const P = _extra22(ctx), { pane } = ctx, custom = P.custom
  if (!custom) return P
  return { ...P, async custom () {
    await custom()
    const all = await sys('sys:weList').catch(() => []), vids = all.filter(x => x.ok || x.type === 'scene')
    const cur = cfg.theme && cfg.theme.bg === 'we' && cfg.weWall ? cfg.weWall.id : ''
    const box = document.createElement('div'); box.className = 'wesec'
    const follow = cfg.weFollow !== false, curT = cur && cfg.weWall.title
    box.innerHTML = `<h4 class="sgt">Wallpaper Engine</h4><div class="sg">
      <div class="rowc"><span>Auswahl aus der App${curT ? `<small class="muted">${escH(curT)}${weScene.on && !weScene.ok && weScene.err ? ' · Vorschau' : ''}</small>` : ''}</span>${sw('wefol', follow)}</div>
      <div class="rowc"><span>Wallpaper Engine</span><span class="row" style="gap:8px">${cur ? '<button class="btn sm ghost" data-weoff="1">Aus</button>' : ''}<button class="btn sm ghost" data-weapp="1">Öffnen</button></span></div>` +
      (vids.length ? `<div class="wegrid">${vids.map(v => `<button data-we="${escH(v.id)}" class="${v.id === cur ? 'on' : ''}" style="background-image:url('${escH(v.preview)}')"><span>${escH(v.title)}</span></button>`).join('')}</div>` : '') +
      (all.length ? '' : '<div class="rowc"><span class="muted small">Wallpaper Engine in Steam installieren.</span></div>') + '</div>'
    const pro = pane.querySelector('.sgd'); if (pro) pro.before(box); else pane.appendChild(box)
    box.querySelectorAll('[data-we]').forEach(b => b.onclick = async () => {
      const v = vids.find(x => x.id === b.dataset.we); if (!v) return
      cfg = await window.os.setCfg({ weWall: { id: v.id, file: v.file, still: v.ok ? '' : v.still, title: v.title, type: v.type } }); await setTheme({ bg: 'we' }); ctx.go('custom')
    })
    box.querySelector('[data-weapp]').onclick = async () => { if (!await sys('sys:weOpen')) toast('Steam fehlt. Spiele → Steam installieren') }
    box.querySelector('[data-sw=wefol]').onclick = async () => { cfg = await window.os.setCfg({ weFollow: !follow, weLast: '' }); if (!follow) weFollow(await sys('sys:weSelected')); ctx.go('custom') }
    const off = box.querySelector('[data-weoff]'); if (off) off.onclick = async () => { await setTheme({ bg: 'system' }); ctx.go('custom') }
  } }
}
