// D.I.R.K. 1.6: Downloads-Fenster. Link einfuegen, Fortschritt sehen, fertige Dateien oeffnen.
const DL = { live: new Map(), views: new Set() }
const dlRate = b => b > 0 ? fmtB(b) + '/s' : ''
function dlRow (d) {
  const pct = d.total ? Math.min(100, d.got / d.total * 100) : 0, run = d.state === 'laeuft' || d.state === 'stockt'
  const info = run ? `${fmtB(d.got)}${d.total ? ' von ' + fmtB(d.total) : ''}${d.state === 'stockt' ? ' · stockt' : d.speed ? ' · ' + dlRate(d.speed) : ''}`
    : d.state === 'fertig' ? 'Fertig · ' + fmtB(d.got) : d.state === 'abgebrochen' ? 'Abgebrochen' : 'Fehlgeschlagen, Link nochmal versuchen'
  return `<div class="li dl" data-id="${d.id}" data-p="${escH(d.path)}" data-risky="${d.risky ? 1 : ''}"><span class="sig">${icon(run ? 'download' : d.state === 'fertig' ? 'check' : 'x', 18)}</span>
    <div><b>${escH(d.name)}</b><small>${info}</small>${run ? `<div class="bar dlbar ${d.total ? '' : 'unk'}"><i style="width:${d.total ? pct : 35}%"></i></div>` : ''}</div>
    ${run ? '<button class="btn sm ghost" data-a="cancel">Abbrechen</button>' : d.state === 'fertig' ? '<button class="btn sm" data-a="open">Öffnen</button><button class="btn sm ghost" data-a="show">Ordner</button>' : `<button class="btn sm ghost" data-a="retry" data-u="${escH(d.url)}">Nochmal</button>`}</div>`
}
async function dlOpen (p, risky) {
  const name = p.split(/[\\/]/).pop()
  if (risky && !await dialog({ title: `„${name}“ ist ein Programm`, text: 'Programme aus dem Internet können deinem Rechner schaden. Öffne es nur, wenn du der Seite vertraust. Apps installierst du sicherer über Apps → App-Laden.', ok: 'Trotzdem öffnen', danger: true })) return
  const r = await sys('fs:op', { op: 'open', path: p }); if (r && r.ok === false) toast('Ließ sich nicht öffnen')
}
async function dlStart (url, from) {
  url = (url || '').trim(); if (!url) return
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  toast('Download startet …')
  const r = await sys('sys:dlStart', url)
  if (!r.ok) { toast(r.err || 'Hat nicht geklappt'); return false }
  return true
}
APPS.downloads = { title: 'Downloads', icon: 'download', w: 760, h: 600,
  mount (root) {
    root.innerHTML = `<div class="pane solo"><h2 class="ph2">Downloads</h2>
      <div class="dlin"><input class="field" placeholder="Link einfügen, z. B. https://example.com/datei.zip" spellcheck="false"><button class="btn">${icon('download', 15)}Herunterladen</button></div>
      <p class="muted small dlhint"></p>
      <div class="dlact"></div>
      <h4 class="h4">Im Ordner Downloads</h4><div class="list dlfiles"><div class="muted small">Lädt …</div></div></div>`
    const inp = root.querySelector('.dlin input'), go = async () => { if (await dlStart(inp.value)) inp.value = '' }
    root.querySelector('.dlin button').onclick = go
    inp.onkeydown = e => { if (e.key === 'Enter') go() }
    const draw = async () => {
      const st = await sys('sys:dlState'); for (const d of st.items) DL.live.set(d.id, d)
      root.querySelector('.dlhint').textContent = `Alles landet in ${st.dir}. Auch was du in Firefox oder Chromium herunterlädst, siehst du hier.`
      drawLive()
      const L = root.querySelector('.dlfiles')
      L.innerHTML = st.files.length ? st.files.map(f => `<div class="li" data-p="${escH(f.path)}" data-risky="${f.risky ? 1 : ''}"><span class="sig">${icon(fileIcon({ ext: f.name.split('.').pop().toLowerCase() }), 18)}</span><div><b>${escH(f.name)}</b><small>${fmtB(f.size)} · ${when(f.mtime)}${f.risky ? ' · Programm' : ''}</small></div><button class="btn sm ghost" data-a="open">Öffnen</button><button class="btn sm ghost" data-a="show">Ordner</button><button class="ico" data-a="trash" title="In den Papierkorb">${icon('trash', 16)}</button></div>`).join('')
        : '<div class="muted small">Noch nichts heruntergeladen.</div>'
      root.dataset.dir = st.dir
    }
    const drawLive = () => {
      const list = [...DL.live.values()].sort((a, b) => b.id - a.id).slice(0, 8)
      root.querySelector('.dlact').innerHTML = list.length ? `<h4 class="h4">Diese Sitzung</h4><div class="list">${list.map(dlRow).join('')}</div>` : ''
    }
    root.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) return
      const li = b.closest('.li'), p = li && li.dataset.p
      if (b.dataset.a === 'open') dlOpen(p, !!li.dataset.risky)
      else if (b.dataset.a === 'show') WM.open('files', root.dataset.dir)
      else if (b.dataset.a === 'cancel') sys('sys:dlCancel', +li.dataset.id)
      else if (b.dataset.a === 'retry') dlStart(b.dataset.u)
      else if (b.dataset.a === 'trash') {
        const name = p.split(/[\\/]/).pop()
        if (await dialog({ title: `„${name}“ in den Papierkorb?`, text: 'Du kannst sie aus dem Papierkorb zurückholen.', ok: 'In den Papierkorb', danger: true })) { await sys('fs:op', { op: 'trash', paths: [p] }); draw() }
      }
    }
    const v = { drawLive, draw }; DL.views.add(v)
    draw(); const t = setInterval(draw, 5000)
    setTimeout(() => inp.focus(), 60)
    return { stop () { clearInterval(t); DL.views.delete(v) } }
  } }

window.os.onCtl(m => {
  if (!m.dl) return
  const old = DL.live.get(m.dl.id); DL.live.set(m.dl.id, m.dl)
  if (!old) toast('Lädt: ' + m.dl.name)
  if (m.dlDone) notice('Download fertig: ' + m.dl.name)
  for (const v of DL.views) { v.drawLive(); if (m.dlDone || !old) v.draw() }
})
