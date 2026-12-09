// D.I.R.K. 1.8: einfacher als Windows. Alles mit wenigen Klicks:
// eine Suche fuer Apps, Einstellungen und Aktionen (sonst fragt sie Claude), Sofort-Befehle im Claude-Feld,
// Rechtsklick auf den Schreibtisch.
const SET_HITS = [
  ['wlan wifi internet netz netzwerk', 'WLAN', 'wifi'], ['bluetooth kopfhörer kopfhoerer box maus', 'Bluetooth', 'bt'],
  ['ton laut lautstärke lautstaerke sound mikrofon', 'Ton', 'sound'], ['bildschirm helligkeit display monitor', 'Bildschirm', 'display'],
  ['design farbe hell dunkel', 'Design', 'design'], ['anpassen größe groesse schrift ecken hintergrund leiste', 'Anpassen', 'custom'],
  ['uhr datum zeit', 'Datum und Uhrzeit', 'clock'], ['konto passwort benutzer', 'Konto', 'account'], ['sicherung backup sichern', 'Sicherung', 'backup'],
  ['datenschutz sicherheit firewall sperre', 'Datenschutz', 'privacy'], ['update updates aktualisieren', 'Updates', 'update'], ['system info pc rechner', 'System', 'info']
]
const ACT_HITS = [
  ['ausschneiden screenshot bildschirmfoto snip', 'Ausschneiden', () => sys('sys:snipAgain', 0)],
  ['teilen freigabe bildschirm teilen', 'Bildschirm teilen', () => WM.open('share')],
  ['sperren lock', 'Sperren', () => window.os.power('lock')],
  ['dunkel nacht', 'Dunkel', () => setTheme({ dark: true })], ['hell tag', 'Hell', () => setTheme({ dark: false })],
  ['widgets bearbeiten ordnen', 'Widgets bearbeiten', () => editMode(true)],
  ['herunterladen download downloads', 'Downloads', () => WM.open('downloads')],
  ['dateien ordner explorer', 'Dateien', () => WM.open('files')], ['einstellungen settings', 'Einstellungen', () => WM.open('settings')],
  ['claude chat', 'Claude', () => openChat(true)]
]
const hitMatch = (kw, label, q) => label.toLowerCase().startsWith(q) || kw.split(' ').some(w => w.startsWith(q))
function quickHits (q) {
  q = (q || '').toLowerCase().trim(); if (!q) return []
  return [
    ...ACT_HITS.filter(([kw, n]) => hitMatch(kw, n, q)).map(([, n, run]) => ({ t: 'Aktion', name: n, run })),
    ...SET_HITS.filter(([kw, n]) => hitMatch(kw, n, q)).map(([, n, k]) => ({ t: 'Einstellung', name: n, run: () => WM.open('settings', k) }))
  ].slice(0, 5)
}
// Suche (Strg+K): Aktionen und Einstellungen zuerst
const _commands18 = commands
commands = function (q) { return [...quickHits(q), ..._commands18(q)] }

// Startmenue-Suche: dieselben Treffer oben, Claude als letzter Eintrag (Enter nimmt den ersten Treffer)
const _smDraw18 = smDraw
smDraw = async function () {
  await _smDraw18()
  const q = $('#smIn').value.trim(); if (!q) return
  const hits = quickHits(q), all = $('#smAll')
  all.insertAdjacentHTML('afterbegin', hits.map((h, i) => `<button class="sl qh" data-q="${i}">${appTile(h.t === 'Einstellung' ? (SET_HITS.find(x => x[1] === h.name) || [])[2] : 'apps', 26)}${escH(h.name)}<span class="muted small" style="margin-left:auto">${h.t}</span></button>`).join(''))
  all.insertAdjacentHTML('beforeend', `<button class="sl qh" data-c="1">${appTile('claude', 26)}Claude fragen: ${escH(q)}</button>`)
  all.querySelectorAll('.qh').forEach(b => b.onclick = () => { startMenu(false); if (b.dataset.c) send(q); else hits[+b.dataset.q].run() })
}

// Claude-Feld: kurze Namen oeffnen sofort, ohne auf Claude zu warten ("wlan", "spotify", "dateien")
async function instant (v) {
  const q = v.toLowerCase().trim(); if (!q || q.length > 30 || /\s.*\s/.test(q)) return false
  const act = ACT_HITS.find(([kw, n]) => n.toLowerCase() === q || kw.split(' ').includes(q)); if (act) { act[2](); return true }
  const st = SET_HITS.find(([kw, n]) => n.toLowerCase() === q || kw.split(' ').includes(q)); if (st) { WM.open('settings', st[2]); return true }
  const apps = await window.os.apps(), a = apps.find(x => x.name.toLowerCase() === q)
  if (a) { window.os.openApp(a.id); toast(a.name + ' startet'); return true }
  return false
}
$('#bar').onsubmit = async e => {
  e.preventDefault(); if (busy) { window.os.stop(); return }
  const v = $('#in').value; $('#in').value = ''; grow()
  if (!v.trim()) return openChat(true)
  if (await instant(v)) return
  send(v)
}

// Rechtsklick auf den freien Schreibtisch
$('#desk').addEventListener('contextmenu', ev => {
  if (ev.target.closest('.w')) return
  ev.preventDefault()
  ctxMenu(ev, [
    ['Widgets bearbeiten', () => editMode(true)], ['Widget hinzufügen', () => { $('#wMenu').hidden = false }],
    ['Hintergrund ändern', () => WM.open('settings', 'custom')], ['Ausschneiden', () => sys('sys:snipAgain', 0)], ['Einstellungen', () => WM.open('settings')]
  ])
})
// dirkctl suche (Super+Leertaste unter Linux): Suche oeffnen
window.os.onCtl(m => { if (m.palette) palette('') })
