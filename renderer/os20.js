// D.I.R.K. 1.9: echter Akku, Seite Grafik, WLAN-Hilfe, Apps klein auf dem Schreibtisch

// ---------- Akku: echter Ladestand, Symbol fuellt sich, Blitz beim Laden ----------
function batIcon (level, charging) {
  const w = Math.max(1.5, Math.round(level / 100 * 15 * 10) / 10), low = level <= 15 && !charging
  return `<svg class="batsvg ${low ? 'low' : ''}" width="24" height="14" viewBox="0 0 24 14"><rect x=".75" y=".75" width="19.5" height="12.5" rx="3.2" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".55"/><rect x="21.3" y="4.6" width="1.9" height="4.8" rx="1" fill="currentColor" opacity=".55"/><rect x="2.6" y="2.6" width="${w}" height="8.8" rx="1.8" fill="currentColor"/>${charging ? '<path d="M11.3 2.2L7.6 7.6h2.9L9.6 11.8l3.9-5.6h-2.9z" fill="var(--card)" stroke="var(--card)" stroke-width=".6"/>' : ''}</svg>`
}
async function batDraw () {
  let b = await sys('sys:battery').catch(() => null)
  if (!b || b.unsupported) { try { const n = await navigator.getBattery(); b = { level: Math.round(n.level * 100), status: n.charging ? 'Charging' : 'Discharging' } } catch { b = { none: true } } }
  const el = $('#bat'); if (!el) return
  if (b.none) { el.innerHTML = ''; return }
  const ch = b.status === 'Charging' || b.status === 'Full'
  const zeit = b.minutes ? (b.minutes >= 60 ? Math.floor(b.minutes / 60) + ' Std. ' : '') + (b.minutes % 60) + ' Min.' : ''
  el.innerHTML = batIcon(b.level, ch) + `<span>${b.level} %</span>`
  el.title = b.status === 'Full' ? 'Voll geladen' : ch ? 'Lädt' + (zeit ? ' · voll in ' + zeit : '') : (zeit ? 'Noch ' + zeit : 'Akku')
}
bat = function () { batDraw(); clearInterval(bat.t); bat.t = setInterval(batDraw, 30000) }

// ---------- Einstellungen: Grafik + WLAN-Hilfe ----------
const _extra20 = EXTRA_PANES
EXTRA_PANES = function (ctx) {
  const P0 = _extra20(ctx), { pane, H, go } = ctx
  return { ...P0,
    async gpu () {
      const g = await sys('sys:gpuInfo'), on = cfg.gpuGames !== false
      pane.innerHTML = H('Grafik') + (g.test ? testNote : '') +
        `<div class="list">${g.gpus.map(x => `<div class="li"><span class="sig">${appTile('display', 30)}</span><div><b>${escH(x.name)}</b><small>Treiber: ${escH(x.driver || 'keiner')}</small></div></div>`).join('') || '<div class="muted small">Keine Grafikkarte erkannt.</div>'}</div>` +
        (g.nvidia && !g.nvOk ? `<div class="rowc" style="margin-top:10px"><span><b>NVIDIA-Treiber</b><small class="muted">&nbsp;für Spiele</small></span><button class="btn sm" data-a="drv">Installieren</button></div>` : '') +
        (g.nvOk ? '<div class="rowc"><span><b>NVIDIA-Treiber</b></span><span class="ok2">Läuft</span></div>' : '') +
        `<div class="rowc"><span><b>Spiele auf der starken Grafikkarte</b></span>${sw('gg', on)}</div>`
      const d = pane.querySelector('[data-a=drv]'); if (d) d.onclick = async () => { await sys('sys:gpuDriver'); toast('Im Terminal dein Passwort eingeben') }
      pane.querySelector('[data-sw=gg]').onclick = async () => { cfg = await window.os.setCfg({ gpuGames: !on }); go('gpu') }
    }
  }
}
// Bereich "Grafik" in die Liste der Einstellungen (nach Bildschirm) und als Suchtreffer
if (typeof SET_HITS !== 'undefined') SET_HITS.push(['grafik grafikkarte gpu nvidia treiber', 'Grafik', 'gpu'])
TILE.gpu = ['#76b900', 'cpu']
// WLAN-Seite: verstecktes Netz und Reparieren
new MutationObserver(() => {
  document.querySelectorAll('.pane [data-r="1"]').forEach(r => {
    if (r.dataset.x || !r.closest('.pane').querySelector('[data-sw=wf]')) return
    r.dataset.x = '1'
    r.insertAdjacentHTML('afterend', `<button class="btn ghost sm" style="margin:10px 0 0 8px" data-wh="1">Verstecktes Netz</button><button class="btn ghost sm" style="margin:10px 0 0 8px" data-wfix="1">WLAN reparieren</button>`)
    const p = r.closest('.pane')
    p.querySelector('[data-wh]').onclick = async () => {
      const ssid = await dialog({ title: 'Verstecktes WLAN', input: '', ok: 'Weiter' }); if (!ssid) return
      const pw = await dialog({ title: 'Passwort für „' + ssid + '“', input: '', ok: 'Verbinden' }); if (pw == null) return
      const res = await sys('sys:wifiSet', { ssid, pw, hidden: true }); toast(res.ok ? 'Verbunden' : (res.err || 'Hat nicht geklappt'))
    }
    p.querySelector('[data-wfix]').onclick = async () => { const res = await sys('sys:wifiFix'); toast(res && res.ok ? 'Im Terminal dein Passwort eingeben' : 'Geht nur im echten D.I.R.K.') }
  })
}).observe(document.body, { childList: true, subtree: true })

// ---------- Apps klein auf dem Schreibtisch (ein Platz im Raster, Klick oeffnet) ----------
const deskId = e => 'a-' + [...dockKey(e)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)
const deskList = () => cfg.deskApps || []
const isOnDesk = e => deskList().some(x => dockKey(x) === dockKey(e))
async function deskToggle (e) {
  const id = deskId(e)
  if (isOnDesk(e)) { cfg = await window.os.setCfg({ deskApps: deskList().filter(x => dockKey(x) !== dockKey(e)), widgets: (cfg.widgets || DEF).filter(x => x !== id) }); toast('Vom Schreibtisch gelöst') }
  else { cfg = await window.os.setCfg({ deskApps: [...deskList(), e], widgets: [...(cfg.widgets || DEF), id] }); toast('Auf dem Schreibtisch') }
  drawDesk(false)
}
function syncDeskApps () {
  for (const k of Object.keys(W)) if (W[k].deskapp && !deskList().some(e => deskId(e) === k)) delete W[k]
  for (const e of deskList()) {
    const id = deskId(e), name = dockName(e) || 'App'
    W[id] = { deskapp: true, entry: e, title: name, icon: 'grid', span: [1, 1], w: 196, h: 100,
      html: () => `<button class="dapp" title="${escH(name)}">${e.t === 'app' ? `<span class="dka" data-ic="${escH(e.id)}">${appLogo(name)}</span>` : appTile(e.t === 'claude' ? 'claude' : e.k, 44)}<span class="dan">${escH(name)}</span></button>`,
      init (el) {
        el.classList.add('wapp')
        el.querySelector('.dapp').onclick = () => { if (!editing) dockOpen(e) }
        const ic = el.querySelector('[data-ic]'); if (ic && !isWinApp(name, e.id)) iconFor(e.id).then(src => { if (src) ic.innerHTML = `<span class="lg orig"><img src="${src}"></span>` })
      } }
  }
}
const _syncCustom20 = syncCustom
syncCustom = function () { _syncCustom20(); syncDeskApps() }
// Rechtsklick: zusaetzlich "Auf Schreibtisch" und auf Linux "Mit Grafikkarte starten"
const _pinItems20 = pinItems
pinItems = function (e) {
  const out = _pinItems20(e)
  out.push([isOnDesk(e) ? 'Vom Schreibtisch lösen' : 'Auf Schreibtisch anheften', () => deskToggle(e)])
  if (e.t === 'app' && cfg.platform !== 'win32') out.push(['Mit Grafikkarte starten', () => { sys('sys:openGpu', e.id); toast(e.name + ' startet') }])
  return out
}
const _appEntryAt20 = appEntryAt
appEntryAt = function (t) { const w = t.closest('.w.wapp'); if (w && W[w.dataset.id]) return W[w.dataset.id].entry; return _appEntryAt20(t) }
