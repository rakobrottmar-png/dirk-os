// D.I.R.K. 1.11: Energie (Netzschalter, Zuklappen) und Sicherungspunkte (zurueck zu einem frueheren Stand)

// Kacheln und Suchtreffer fuer die beiden neuen Bereiche
G.bolt = '<path d="M13.6 2.2L4.4 13.6h6.3l-1.3 8.2 9.2-11.4h-6.3z"/>'
G.rewind = '<path d="M12 3.5a8.5 8.5 0 11-8.1 11h2.8a5.9 5.9 0 105.3-8.4V9L7.2 5.3 12 1.5z"/><path d="M11 8.5h2v4l2.8 1.7-1 1.7-3.8-2.3z" fill="var(--tc)"/>'
TILE.power = ['#fbbf24', 'bolt']
TILE.restore = ['#34d399', 'rewind']
// Farbverlauf fuer spaeter dazugekommene Kachelfarben (z. B. Grafik #76b900), sonst bleibt die Kachel schwarz
{
  const defs = document.querySelector('svg[aria-hidden] defs')
  for (const c of new Set(Object.values(TILE).map(t => t[0]))) if (defs && !document.getElementById('tg' + c.slice(1)))
    defs.insertAdjacentHTML('beforeend', `<linearGradient id="tg${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighter(c, .45)}"/><stop offset="1" stop-color="${c}"/></linearGradient>`)
}
if (typeof SET_HITS !== 'undefined') SET_HITS.push(
  ['energie netzschalter zuklappen deckel ruhezustand energie sparen ausschalten', 'Energie', 'power'],
  ['sicherungspunkt wiederherstellung wiederherstellen zurück zurueck timeshift snapshot', 'Sicherungspunkte', 'restore'])

const _extra23 = EXTRA_PANES
EXTRA_PANES = function (ctx) {
  const P = _extra23(ctx), { pane, H, go } = ctx
  const seg = (k, cur) => `<div class="seg segs">${[['suspend', 'Sparen'], ['poweroff', 'Aus'], ['ignore', 'Nichts']].map(([v, n]) =>
    `<button class="${cur === v ? 'on' : ''}" data-pk="${k}" data-v="${v}">${n}</button>`).join('')}</div>`
  return { ...P,
    async power () {
      const p = await sys('sys:powerCfg')
      pane.innerHTML = H('Energie') + (p.test ? testNote : '') +
        `<h4 class="sgt">Was passiert, wenn …</h4><div class="sg">
          <div class="rowc"><span><b>Netzschalter gedrückt</b></span>${seg('key', p.key)}</div>
          <div class="rowc"><span><b>Zugeklappt im Akku</b></span>${seg('lid', p.lid)}</div>
          <div class="rowc"><span><b>Zugeklappt am Strom</b></span>${seg('lidAc', p.lidAc)}</div>
        </div><p class="muted small">Gilt ab dem nächsten Neustart. Leistungsmodus: oben rechts in den Schnelleinstellungen.</p>`
      pane.querySelectorAll('[data-pk]').forEach(b => b.onclick = async () => {
        const r = await sys('sys:powerCfgSet', { [b.dataset.pk]: b.dataset.v })
        toast(r.test ? 'Gespeichert (Probe)' : r.ok ? 'Im Terminal dein Passwort eingeben' : 'Geht nicht')
        go('power')
      })
    },
    async restore () {
      const r = await sys('sys:restorePts'), auto = cfg.restoreAuto !== false
      const when = n => { const [d, t] = n.split('_'); const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}, ${t.slice(0, 5).replace('-', ':')}` }
      let h = H('Sicherungspunkte') + (r.test ? testNote : '')
      if (!r.installed) {
        pane.innerHTML = h + `<div class="sg"><div class="rowc"><span><b>Sicherungspunkte einrichten</b><small class="muted">Timeshift, einmal installieren</small></span><button class="btn sm" data-ra="install">Einrichten</button></div></div>`
      } else {
        h += `<div class="sg">
          <div class="rowc"><span><b>Vor jedem System-Update</b><small class="muted">automatisch einen Punkt anlegen</small></span>${sw('rauto', auto)}</div>
          <div class="rowc"><span><b>Jetzt einen Punkt anlegen</b></span><button class="btn sm" data-ra="create">Anlegen</button></div></div>`
        h += r.list == null ? '<p class="muted small">Liste nur mit Passwort lesbar. Punkte anlegen und zurückspringen geht trotzdem.</p>'
          : r.list.length ? `<h4 class="sgt">Gespeicherte Stände</h4><div class="list">${r.list.map(x => `<div class="li" data-n="${escH(x.name)}"><span class="sig">${appTile('restore', 30)}</span><div><b>${when(x.name)}</b><small>${escH(x.note || 'Sicherungspunkt')}</small></div><button class="btn sm ghost" data-ra="restore">Zurück zu diesem Stand</button><button class="ico" data-ra="delete" title="Löschen">${icon('trash', 15)}</button></div>`).join('')}</div>`
            : '<p class="muted small">Noch kein Sicherungspunkt.</p>'
        pane.innerHTML = h + '<p class="muted small">Gesichert wird das System, nicht deine Dateien. Für Dateien: Einstellungen → Sicherung.</p>'
        pane.querySelector('[data-sw=rauto]').onclick = async () => { cfg = await window.os.setCfg({ restoreAuto: !auto }); go('restore') }
      }
      pane.querySelectorAll('[data-ra]').forEach(b => b.onclick = async () => {
        const act = b.dataset.ra, li = b.closest('.li'), name = li && li.dataset.n
        if (act === 'restore' && !await dialog({ title: 'Zurück zum Stand vom ' + when(name) + '?', text: 'Programme und Einstellungen von D.I.R.K. werden auf diesen Stand gesetzt. Deine Dateien bleiben. Danach startet der PC neu.', ok: 'Zurücksetzen', danger: true })) return
        if (act === 'delete' && !await dialog({ title: 'Sicherungspunkt löschen?', text: 'Stand vom ' + when(name) + '. Das kann man nicht rückgängig machen.', ok: 'Löschen', danger: true })) return
        const res = await sys('sys:restoreAct', { act, name })
        toast(res.test ? 'Erledigt (Probe)' : res.ok ? 'Im Terminal dein Passwort eingeben' : 'Geht nicht')
        go('restore')
      })
    }
  }
}
