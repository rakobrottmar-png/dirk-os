// D.I.R.K. 1.5: eigene Widgets, die Claude mit "dirkctl widget neu" baut.
// Der Inhalt laeuft abgeschottet in einem Rahmen (iframe mit sandbox, eigene Herkunft dirkw://).
// Er kommt nicht an D.I.R.K. heran und darf nur diese Nachrichten schicken:
// App oeffnen, Webseite oeffnen, Musik/Akku/Wetter lesen, Musik steuern.
function themeQuery () {
  const cs = getComputedStyle(document.body), v = n => cs.getPropertyValue(n).trim()
  const t = { acc: v('--accent'), txt: v('--text'), mut: v('--muted'), card: v('--card'), c2: v('--card2'), ln: v('--line'), dark: document.body.classList.contains('dark') ? '1' : '0' }
  return new URLSearchParams(t).toString()
}
function syncCustom () {
  const c = cfg.custom || {}
  for (const k of Object.keys(W)) if (W[k].custom && !c[k]) delete W[k]
  for (const [id, d] of Object.entries(c)) {
    W[id] = { custom: true, title: d.title, icon: P[d.icon] ? d.icon : 'grid', size: d.size || 'mittel', w: 300, h: 190, span: SIZES[d.size] || SIZES.mittel,
      html: () => `<iframe class="cw" sandbox="allow-scripts" src="dirkw://w/${id}?r=${d.rev || 0}&${themeQuery()}" title="${esc(d.title)}"></iframe>` }
  }
}
// nach einem Farb- oder Hell/Dunkel-Wechsel die eigenen Widgets neu laden
function refreshCustomTheme () {
  $$('iframe.cw').forEach(f => { const u = new URL(f.src), r = u.searchParams.get('r'); f.src = `${u.origin}${u.pathname}?r=${r}&${themeQuery()}` })
}
new MutationObserver(() => { clearTimeout(refreshCustomTheme.h); refreshCustomTheme.h = setTimeout(refreshCustomTheme, 150) })
  .observe(document.body, { attributes: true, attributeFilter: ['class'] })
new MutationObserver(() => { clearTimeout(refreshCustomTheme.h); refreshCustomTheme.h = setTimeout(refreshCustomTheme, 150) })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })

addEventListener('message', async e => {
  const f = $$('iframe.cw').find(x => x.contentWindow === e.source), m = e.data
  if (!f || !m || typeof m !== 'object' || typeof m.dirk !== 'string') return
  const reply = data => e.source.postMessage({ dirk: 'antwort', id: m.id, data }, '*')
  if (m.dirk === 'open' && typeof m.app === 'string') {
    const q = m.app.toLowerCase().trim(), list = await window.os.apps()
    const hit = list.find(a => a.name.toLowerCase() === q) || list.find(a => a.name.toLowerCase().includes(q))
    if (hit) { window.os.openApp(hit.id); toast(hit.name + ' startet') } else toast('App „' + m.app.slice(0, 40) + '“ nicht gefunden')
  } else if (m.dirk === 'link' && typeof m.url === 'string' && /^https:\/\//.test(m.url)) window.os.open(m.url)
  else if (m.dirk === 'lies') {
    const k = m.was
    if (k === 'musik') reply(await window.os.sys('sys:music').catch(() => null))
    else if (k === 'akku') reply(await window.os.sys('sys:battery').catch(() => null))
    else if (k === 'wetter') reply(await window.os.weather().catch(() => null))
    else reply(null)
  } else if (m.dirk === 'musik' && ['play', 'pause', 'weiter', 'zurueck', 'stop'].includes(m.tun)) window.os.sys('sys:musicCtl', { do: m.tun })
})

// dirkctl meldet: Widgets wurden geaendert
window.os.onCtl(async m => {
  if (!m.widgets) return
  cfg = await window.os.cfg()
  if (m.widgets.add && !visible().includes(m.widgets.add)) cfg = await window.os.setCfg({ widgets: [...visible(), m.widgets.add] })
  drawDesk(false); wMenu()
  if (m.widgets.add) setTimeout(() => $(`.w[data-id="${m.widgets.add}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100)
})
