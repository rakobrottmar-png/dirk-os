// D.I.R.K. 1.9: Akku wie beim Handy, echtes WLAN-Symbol, Updates fuer D.I.R.K. selbst

// ---------- Akku: Zahl im Symbol, sonst nichts ----------
batIcon = function (level, charging) {
  const w = Math.max(2, Math.round(level / 100 * 21.4 * 10) / 10), low = level <= 15 && !charging
  return `<svg class="batsvg ${low ? 'low' : ''} ${charging ? 'chg' : ''}" width="30" height="15" viewBox="0 0 30 15"><rect x=".6" y=".6" width="25.6" height="13.8" rx="4" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".45"/><rect x="27.2" y="5" width="2.1" height="5" rx="1" fill="currentColor" opacity=".45"/><rect x="2.4" y="2.4" width="${w}" height="10.2" rx="2.4" class="batfill"/><text x="13.4" y="10.9" text-anchor="middle" class="battxt">${level}</text></svg>`
}
const _batDraw21 = batDraw
batDraw = async function () { await _batDraw21(); const s = $('#bat span'); if (s) s.remove() }

// ---------- WLAN-Symbol: echte Signalstaerke, Klick oeffnet die WLAN-Liste ----------
function wifiSvg (bars) {
  const a = n => bars >= n ? 1 : .25
  return `<svg width="17" height="14" viewBox="0 0 24 20" fill="currentColor"><path opacity="${a(1)}" d="M12 19.5l-3-3.4a4.4 4.4 0 016 0z"/><path opacity="${a(2)}" d="M5.7 12.8a9 9 0 0112.6 0l-1.9 2.1a6.2 6.2 0 00-8.8 0z"/><path opacity="${a(3)}" d="M2.3 9a13.8 13.8 0 0119.4 0l-1.9 2.1a11 11 0 00-15.6 0z"/></svg>`
}
async function netDraw () {
  const n = await sys('sys:netNow').catch(() => null), el = $('#net'); if (!el) return
  if (n && n.type === 'wifi') { el.innerHTML = wifiSvg(n.signal >= 70 ? 3 : n.signal >= 40 ? 2 : 1); el.title = n.ssid + ' · ' + n.signal + ' %' }
  else if (n && n.type === 'lan') { el.innerHTML = icon('monitor', 15); el.title = 'Kabel verbunden' }
  else if (navigator.onLine && (!n || n.unsupported || n.type === 'none')) { el.innerHTML = wifiSvg(3); el.title = 'Online' }
  else { el.innerHTML = wifiSvg(0) + '<span class="off">Offline</span>'; el.title = 'Keine Verbindung' }
}
net = function () { netDraw(); clearInterval(net.t); net.t = setInterval(netDraw, 15000) }
$('#net').addEventListener('click', e => { e.stopPropagation(); WM.open('settings', 'wifi') })

// ---------- Updates fuer D.I.R.K. ----------
async function drawDirkUpd (box) {
  if (!box) return
  const s = await sys('sys:updState')
  box.innerHTML = `<h4 class="h4">D.I.R.K.</h4><div class="card2 row" style="gap:14px"><span class="tl" style="width:40px;height:40px;--gc2:#2f7cf6"><svg viewBox="0 0 24 24" fill="var(--accent)"><rect width="24" height="24" mask="url(#dmk2)"/></svg></span><div style="flex:1"><b>Version ${escH(s.version)}</b><div class="muted small" data-st>${s.fromUpdate ? 'Aktualisiert' : 'Installierte Version'}</div><div class="bar" data-bar hidden><i></i></div></div><button class="btn sm" data-a="check">Nach Updates suchen</button></div>` +
    (s.canUndo ? '<button class="btn sm ghost" data-a="undo" style="margin-top:4px">Vorherige Version</button>' : '')
  const st = box.querySelector('[data-st]'), bt = box.querySelector('[data-a=check]')
  bt.onclick = async () => {
    if (bt.dataset.go) {
      bt.disabled = true; box.querySelector('[data-bar]').hidden = false; st.textContent = 'Lädt …'
      const r = await sys('sys:updInstall')
      if (!r.ok) { st.textContent = r.err; bt.disabled = false; return }
      st.textContent = 'Version ' + r.version + ' ist bereit'; bt.disabled = false; bt.textContent = 'Neu starten'; bt.dataset.go = ''; bt.dataset.re = '1'
      return
    }
    if (bt.dataset.re) { sys('sys:updRestart'); return }
    st.textContent = 'Suche …'
    const c = await sys('sys:updCheck')
    if (!c.ok) { st.textContent = c.err; return }
    if (!c.available) { st.textContent = 'Aktuell'; return }
    st.textContent = 'Version ' + c.latest + ' ist da' + (c.notes ? ': ' + c.notes : ''); bt.textContent = s.test ? 'Nur im echten D.I.R.K.' : 'Aktualisieren'; bt.disabled = !!s.test; bt.dataset.go = '1'
  }
  // Systemteile, die mit einem Update neu dazugekommen sind
  const miss = (await sys('sys:pkgMissing') || []).filter(p => !(cfg.pkgSkip || []).includes(p))
  if (miss.length) {
    box.insertAdjacentHTML('beforeend', `<div class="card2 row" data-pk style="gap:14px;margin-top:10px"><div style="flex:1"><b>Neue Systemteile</b><div class="muted small">${miss.length > 3 ? miss.length + ' Pakete' : miss.map(escH).join(', ')}</div></div><button class="btn sm ghost" data-a="pkno">Nicht jetzt</button><button class="btn sm" data-a="pkgo">Installieren</button></div>`)
    const card = box.querySelector('[data-pk]')
    card.querySelector('[data-a=pkgo]').onclick = async () => { const r = await sys('sys:pkgInstall'); card.querySelector('.small').textContent = r.ok ? 'Läuft im Terminal. Danach neu starten.' : r.err }
    card.querySelector('[data-a=pkno]').onclick = async () => { cfg = await window.os.setCfg({ pkgSkip: [...new Set([...(cfg.pkgSkip || []), ...miss])] }); card.remove() }
  }
  const u = box.querySelector('[data-a=undo]'); if (u) u.onclick = async () => {
    if (!await dialog({ title: 'Zur vorherigen Version?', text: 'D.I.R.K. startet danach neu.', ok: 'Zurück' })) return
    await sys('sys:updUndo'); sys('sys:updRestart')
  }
}
window.os.onCtl(m => {
  if (m.upd) { const b = document.querySelector('#dupd [data-bar] i'), st = document.querySelector('#dupd [data-st]'); if (b && m.upd.total) b.style.width = Math.round(m.upd.got / m.upd.total * 100) + '%'; if (st && m.upd.phase === 'einspielen') st.textContent = 'Wird eingespielt …' }
  if (m.pkgAvail) { const n = m.pkgAvail.pkgs.filter(p => !(cfg.pkgSkip || []).includes(p)); const k = n.join(' '); if (n.length && cfg.pkgSeen !== k) { notice('Neue Systemteile für D.I.R.K. Einstellungen → Updates.'); window.os.setCfg({ pkgSeen: k }).then(c => cfg = c) } }
  if (m.updAvail && cfg.updSeen !== m.updAvail.version) { notice('Update auf D.I.R.K. ' + m.updAvail.version + ' ist da. Einstellungen → Updates.'); window.os.setCfg({ updSeen: m.updAvail.version }).then(c => cfg = c) }
})
