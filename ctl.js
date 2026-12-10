// dirkctl: Steuer-Kanal, ueber den Claude (und du im Terminal) das System bedient.
// Laeuft im D.I.R.K.-Hauptprozess und lauscht nur lokal: unter Linux an einer Datei im privaten
// Laufzeit-Ordner des Nutzers (nur er darf sie oeffnen), unter Windows an einer benannten Pipe.
// Jeder Befehl hat feste Woerter und gepruefte Zahlen. Nichts davon wird als Shell-Befehl ausgefuehrt.
// Was ein Passwort braucht (sudo, WLAN-Passwort), tippt der Nutzer selbst in ein sichtbares Fenster.
const net = require('net'), fs = require('fs'), os = require('os'), path = require('path')

const WIN = process.platform === 'win32'
const { SOCK } = require('./ctl-path')

const SECTIONS = { system: 'info', wlan: 'wifi', bluetooth: 'bt', ton: 'sound', bildschirm: 'display', design: 'design',
  uhrzeit: 'clock', datum: 'clock', konto: 'account', updates: 'update', update: 'update', info: 'about', ueber: 'about' }
const WINDOWS = { einstellungen: 'settings', dateien: 'files', speicher: 'storage', apps: 'apps' }
const ACCENTS = ['system', 'ton', 'rot', 'pink', 'gelb', 'gruen', 'tuerkis', 'himmel', 'blau', 'lila', 'grau']
const ONLY_LINUX = 'Geht nur im echten D.I.R.K. (Linux), nicht in der Testversion.'

const HELP = `dirkctl – D.I.R.K. steuern
  dirkctl status                      Ueberblick: Rechner, WLAN, Ton, Helligkeit
  dirkctl wlan liste|an|aus|trennen   WLAN-Netze zeigen, ein- oder ausschalten
  dirkctl wlan verbinden <Name>       mit gespeichertem oder offenem Netz verbinden
  dirkctl wlan einrichten             WLAN-Einstellungen oeffnen (Passwort tippt der Nutzer)
  dirkctl bluetooth liste|an|aus|suchen
  dirkctl bluetooth verbinden|trennen <MAC>
  dirkctl ton <0-100>|lauter|leiser|stumm
  dirkctl hell <5-100>|heller|dunkler Bildschirm-Helligkeit
  dirkctl musik                       was gerade laeuft (Spotify, Firefox, VLC ...)
  dirkctl musik play|pause|weiter|zurueck|stop|spotify
  dirkctl bildschirmfoto [bereich|fenster]   landet in Bilder/Bildschirmfotos
  dirkctl fenster [liste]             offene Programmfenster
  dirkctl fenster wechseln|minimieren|schliessen <Name>
  dirkctl start                       D.I.R.K. nach vorne und Startmenue oeffnen
  dirkctl suche                       Suche fuer Apps, Einstellungen und Claude oeffnen
  dirkctl akku                        Akkustand
  dirkctl leistung [leise|ausgewogen|leistung]  Leistungsmodus zeigen oder wechseln
  dirkctl benachrichtigung <Text>     kurze Meldung oben rechts
  dirkctl app liste [Suchwort]        installierte Programme
  dirkctl app oeffnen <Name>          Programm starten
  dirkctl app suchen <Wort>           im App-Laden (Flathub) suchen
  dirkctl app installieren <ID>       Installation im Terminal starten (Nutzer bestaetigt dort)
  dirkctl zeige einstellungen [wlan|bluetooth|ton|bildschirm|design|uhrzeit|konto|updates]
  dirkctl zeige dateien|speicher|apps
  dirkctl design hell|dunkel
  dirkctl farbe <Name>|#rrggbb       ton, rot, pink, gelb, gruen, tuerkis, himmel, blau, lila, grau
  dirkctl spiele                      Spiele-Launcher und Grafiktreiber-Status
  dirkctl spiele installieren <steam|minecraft|bedrock|prism|heroic|lutris>
  dirkctl spiele xbox                 Xbox Cloud Gaming im Browser oeffnen
  dirkctl speicher                    belegter und freier Platz
  dirkctl programme                   laufende Programme (groesste zuerst)
  dirkctl sperren                     Bildschirm sperren
  dirkctl ausschalten|neustart        zeigt das Ein/Aus-Menue, der Nutzer klickt selbst
  dirkctl download <Link>             Datei in den Ordner Downloads laden (zeigt Fortschritt in D.I.R.K.)
  dirkctl download liste              was laeuft und die neuesten Dateien in Downloads
  dirkctl download abbrechen <Nr>     laufenden Download stoppen
  dirkctl ausschneiden [3|5|10]       Bildschirmausschnitt waehlen (Zahl = Sekunden warten)
  dirkctl teilen                      Fenster Bildschirm teilen oeffnen (starten tut der Nutzer)
  dirkctl teilen stopp                Bildschirm teilen sofort beenden
  dirkctl leiste                      was oben angeheftet ist
  dirkctl leiste anheften|loesen <Name>   App oben anheften oder loesen
  dirkctl anpassen liste              alles, was man am Aussehen einstellen kann
  dirkctl anpassen <Einstellung> <Wert>   z. B. dirkctl anpassen ecken rund
  dirkctl anpassen zuruecksetzen      Aussehen auf Standard
  dirkctl widget liste                eigene Widgets auf dem Schreibtisch
  dirkctl widget neu <Titel> --html '<...>' [--groesse mittel] [--symbol grid]
  dirkctl widget neu <Titel> --datei <pfad.html> ...   HTML aus einer Datei
  dirkctl widget aendern <Titel|ID> [--html|--datei|--titel|--groesse|--symbol ...]
  dirkctl widget weg <Titel|ID>       Widget entfernen
  dirkctl widget anleitung            wie man ein Widget baut (zuerst lesen)`

const WIDGET_HELP = `So baust du ein D.I.R.K.-Widget
- Inhalt ist normales HTML (mit <style> und <script>), max. 100 000 Zeichen. Es laeuft abgeschottet im Widget-Rahmen.
- Groessen (Plaetze im Raster, 1 Platz = 196 x 100 px): klein 1x2 (196x218), mittel 2x2 (410x218), hoch 2x3 (410x336),
  gross 2x4 (410x454), breit 3x2 (624x218), riesig 3x4 (624x454). Der Kopf mit Titel braucht oben ca. 34 px.
- Farben passen sich an: var(--accent), var(--text), var(--muted), var(--card2), var(--line). Hell und Dunkel gehen automatisch.
- Fertige Klassen: .big .huge .serif .muted .accent .small .row .col .grow .card, button / .btn / .btn.ghost
- Knopf, der eine App oeffnet: <button data-open="Spotify">Spotify</button>   (Name wie in dirkctl app liste)
- Knopf, der eine Webseite oeffnet: <button data-link="https://...">Seite</button>
- In <script>: dirk.open('Name'), dirk.link('https://...'), await dirk.musik() (laeuft gerade), dirk.musik('play'|'pause'|'weiter'|'zurueck'),
  await dirk.akku(), await dirk.wetter(). fetch() geht nur zu https-Adressen. Keine Emojis, eigene Symbole als SVG.
- Beispiel: dirkctl widget neu "Obsidian" --groesse klein --symbol note --html '<div class="col"><div class="big">Vault</div><button data-open="Obsidian">Oeffnen</button></div>'`

// Was man am Aussehen anpassen kann (dieselben Namen nutzt renderer/os17.js)
const LOOK = {
  zoom: { hilfe: 'Groesse von allem in Prozent, 80 bis 130', zahl: [80, 130] },
  ecken: { hilfe: 'eckig, normal oder rund', werte: ['eckig', 'normal', 'rund'] },
  schrift: { hilfe: 'standard, serif oder mono', werte: ['standard', 'serif', 'mono'] },
  glas: { hilfe: 'an oder aus: Karten leicht durchsichtig', werte: ['an', 'aus'] },
  animationen: { hilfe: 'an oder aus', werte: ['an', 'aus'] },
  sekunden: { hilfe: 'an oder aus: Uhr oben mit Sekunden', werte: ['an', 'aus'] },
  datum: { hilfe: 'an oder aus: Datum oben in der Leiste (Standard aus)', werte: ['an', 'aus'] },
  claudeleiste: { hilfe: 'an oder aus: Eingabefeld fuer Claude unten', werte: ['an', 'aus'] },
  raster: { hilfe: 'kompakt, normal oder gross: Groesse der Widget-Plaetze', werte: ['kompakt', 'normal', 'gross'] },
  abdunkeln: { hilfe: 'eigenes Hintergrundbild abdunkeln, 0 bis 80 Prozent', zahl: [0, 80] },
  gruss: { hilfe: 'eigener Gruss im Widget Jetzt (leer = Standard)', text: 60 },
  css: { hilfe: 'eigenes CSS fuer Profis (leer = aus)', text: 20000 }
}
const WIDGET_SIZES = ['klein', 'mittel', 'hoch', 'gross', 'breit', 'riesig']
const slug = t => 'w-' + t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)
// Woerter und --schalter trennen: --html, --datei, --titel, --groesse, --symbol nehmen den naechsten Wert
function flags (list) {
  const out = { words: [] }
  for (let i = 0; i < list.length; i++) {
    const m = /^--(html|datei|titel|groesse|größe|symbol)$/.exec(list[i])
    if (m) { out[m[1] === 'größe' ? 'groesse' : m[1]] = list[++i] ?? '' } else out.words.push(list[i])
  }
  return out
}

const pct = n => Math.round(n) + ' %'
const gb = b => (b / 1e9).toFixed(1).replace('.', ',') + ' GB'
const yes = r => r && (r.ok || r === true)
const res = (r, ok) => r && r.unsupported ? ONLY_LINUX : yes(r) ? ok : 'Hat nicht geklappt' + (r && r.err ? ': ' + r.err.split(String.fromCharCode(10))[0].trim() : '.')

module.exports = function startCtl ({ api, listApps, openApp, getWin, getCfg, setCfg, dl, snip, share, power }) {
  const ui = m => { const w = getWin(); if (w && !w.isDestroyed()) { w.webContents.send('ctl', m); return true } return false }

  async function run (a) {
    const [cmd = 'hilfe', sub = '', ...rest] = a.map(x => String(x))
    const arg = rest.join(' ').trim(), c = cmd.toLowerCase(), s = sub.toLowerCase()
    switch (c) {
      case 'hilfe': case 'help': case '--help': return HELP

      case 'status': {
        const [i, w, so, d] = await Promise.all([api.info(), api.wifi(), api.sound(), api.display()])
        const net = w.unsupported || w.error ? (w.error || 'Testversion') : !w.on ? 'aus' : ((w.nets || []).find(n => n.active) || {}).ssid || 'an, nicht verbunden'
        return [`System: D.I.R.K. ${i.version} (${i.base})`, `Rechner: ${i.host}, ${i.cpu}`,
          `Arbeitsspeicher: ${gb(i.ram - i.ramFree)} von ${gb(i.ram)} belegt`,
          `WLAN: ${net}`, `Ton: ${so.unsupported ? 'Testversion' : so.error ? so.error : so.muted ? 'stumm' : pct(so.vol)}`,
          `Helligkeit: ${d && d.brightness != null ? pct(d.brightness) : 'unbekannt'}`].join('\n')
      }

      case 'wlan': case 'wifi': {
        if (s === 'liste' || s === '') { const w = await api.wifi(); if (w.unsupported) return ONLY_LINUX; if (w.error) return w.error
          if (!w.on) return 'WLAN ist aus.'
          return (w.nets || []).slice(0, 15).map(n => `${n.active ? '* ' : '  '}${n.ssid}  (${n.signal} %${n.secure ? ', Passwort' : ', offen'})`).join('\n') || 'Keine Netze gefunden.' }
        if (s === 'an' || s === 'aus') return res(await api.wifiSet({ on: s === 'an' }), 'WLAN ist ' + s + '.')
        if (s === 'trennen') return res(await api.wifiSet({ disconnect: true }), 'WLAN getrennt.')
        if (s === 'einrichten') { ui({ open: 'settings', arg: 'wifi' }); return 'WLAN-Einstellungen sind offen. Das Passwort tippt der Nutzer dort selbst.' }
        if (s === 'verbinden') { if (!arg) return 'Welches Netz? dirkctl wlan verbinden <Name>'
          // Ohne Passwort: klappt bei gespeicherten oder offenen Netzen. Fuer neue Netze mit Passwort: "wlan einrichten".
          const r = await api.wifiSet({ ssid: arg }); if (r.unsupported) return ONLY_LINUX
          if (yes(r)) return 'Verbunden mit ' + arg + '.'
          ui({ open: 'settings', arg: 'wifi' }); return 'Ging nicht ohne Passwort. Die WLAN-Einstellungen sind offen, dort das Passwort selbst eintippen.' }
        break
      }

      case 'bluetooth': case 'bt': {
        if (s === 'liste' || s === '') { const b = await api.bt(); if (b.unsupported) return ONLY_LINUX; if (b.error) return b.error
          if (!b.on) return 'Bluetooth ist aus.'
          return (b.devices || []).map(d => `${d.connected ? '* ' : '  '}${d.name}  ${d.mac}${d.paired ? ' (gekoppelt)' : ''}`).join('\n') || 'Keine Geraete gekoppelt.' }
        if (s === 'an' || s === 'aus') return res(await api.btSet({ on: s === 'an' }), 'Bluetooth ist ' + s + '.')
        if (s === 'suchen') { const r = await api.btSet({ scan: true }); if (r.unsupported) return ONLY_LINUX
          return (r.found || []).map(d => `  ${d.name}  ${d.mac}`).join('\n') || 'Nichts gefunden.' }
        if (s === 'verbinden' || s === 'trennen' || s === 'koppeln') {
          const mac = arg.toUpperCase(); if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return 'Bitte die MAC-Adresse angeben, z. B. AA:BB:CC:DD:EE:FF (siehe dirkctl bluetooth liste).'
          return res(await api.btSet({ mac, do: s === 'trennen' ? 'disconnect' : s === 'koppeln' ? 'pair' : 'connect' }), s === 'trennen' ? 'Getrennt.' : 'Verbunden.') }
        break
      }

      case 'ton': case 'lautstaerke': {
        const osd = a.includes('--osd')
        if (s === 'stumm-umschalten') { const r = await api.soundSet({ mute: true }); if (r && r.unsupported) return ONLY_LINUX
          const so = await api.sound(); if (osd) ui({ osd: { kind: 'ton', val: so.vol, muted: so.muted } }); return so.muted ? 'Ton ist stumm.' : 'Ton ist an.' }
        if (s === 'stumm' || s === 'laut') { const so = await api.sound(); if (so.unsupported) return ONLY_LINUX; if (so.error) return so.error
          if ((s === 'stumm') === !!so.muted) return s === 'stumm' ? 'Ist schon stumm.' : 'Ton ist schon an.'
          return res(await api.soundSet({ mute: true }), s === 'stumm' ? 'Ton ist stumm.' : 'Ton ist wieder an.') }
        let v = parseInt(s, 10)
        if (s === 'lauter' || s === 'leiser') { const so = await api.sound(); if (so.unsupported) return ONLY_LINUX; if (so.error) return so.error; v = so.vol + (s === 'lauter' ? 10 : -10) }
        if (!Number.isFinite(v)) return 'Zahl von 0 bis 100 angeben, z. B. dirkctl ton 40'
        v = Math.max(0, Math.min(100, v)); const r = await api.soundSet({ vol: v })
        if (osd && yes(r)) ui({ osd: { kind: 'ton', val: v } })
        return res(r, 'Lautstaerke: ' + pct(v))
      }

      case 'hell': case 'helligkeit': {
        let v = parseInt(s, 10)
        if (s === 'heller' || s === 'dunkler') { const d = await api.display(); if (!d || d.brightness == null) return 'Helligkeit laesst sich hier nicht aendern.'; v = d.brightness + (s === 'heller' ? 10 : -10) }
        if (!Number.isFinite(v)) return 'Zahl von 5 bis 100 angeben, z. B. dirkctl hell 70 (oder heller, dunkler)'
        v = Math.max(5, Math.min(100, v)); const r = await api.displaySet({ brightness: v })
        if (a.includes('--osd') && yes(r)) ui({ osd: { kind: 'hell', val: v } })
        return res(r, 'Helligkeit: ' + pct(v))
      }

      case 'musik': case 'music': {
        if (['play', 'pause', 'weiter', 'zurueck', 'stop'].includes(s)) { const r = await api.musicCtl({ do: s }); if (r && r.unsupported) return ONLY_LINUX; return yes(r) ? 'OK.' : 'Gerade spielt kein Programm Musik. Tipp: dirkctl app oeffnen Spotify' }
        if (s === 'spotify') { const hit = listApps().find(x => /spotify/i.test(x.name)); if (hit) { openApp(hit.id); return 'Spotify startet.' }
          return 'Spotify ist nicht installiert. In Apps > Empfohlen gibt es Spotify mit einem Klick (oder: dirkctl app installieren com.spotify.Client).' }
        const m = await api.music(); if (m.unsupported) return ONLY_LINUX
        if (m.missing) return 'Medien-Steuerung (playerctl) fehlt.'
        if (m.none) return 'Gerade laeuft keine Musik.'
        return `${m.playing ? 'Spielt' : 'Pausiert'}: ${m.artist ? m.artist + ' – ' : ''}${m.title} (${m.player})`
      }

      case 'bildschirmfoto': case 'screenshot': {
        const r = await api.screenshot({ area: s === 'bereich', window: s === 'fenster' }); if (r.unsupported) return ONLY_LINUX
        return r.ok ? 'Gespeichert: ' + r.file : 'Hat nicht geklappt: ' + (r.err || '')
      }

      case 'fenster': {
        const w = await api.windows(); if (w.unsupported) return ONLY_LINUX
        if (s === '' || s === 'liste') return (w.list || []).map(x => `${x.active ? '* ' : '  '}${x.title}  [${x.cls}]`).join('\n') || 'Keine anderen Programme offen.'
        if (s === 'wechseln' || s === 'zu' || s === 'schliessen' || s === 'minimieren') {
          const q = arg.toLowerCase(); if (!q) return 'Welches Fenster? z. B. dirkctl fenster wechseln firefox'
          const hit = (w.list || []).find(x => x.cls.toLowerCase().includes(q) || x.title.toLowerCase().includes(q))
          if (!hit) return 'Kein offenes Fenster passt zu "' + arg + '".'
          if (s === 'schliessen') { ui({ ask: { do: 'close', id: hit.id, title: hit.title } }); return 'Der Nutzer bestaetigt das Schliessen von "' + hit.title + '" selbst.' }
          return res(await api.windowAct({ id: hit.id, do: s === 'minimieren' ? 'min' : 'focus' }), s === 'minimieren' ? 'Minimiert.' : 'Gewechselt zu ' + hit.title + '.')
        }
        break
      }

      case 'suche': case 'suchen': { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus() } ui({ palette: true }); return 'Suche ist offen.' }
      case 'start': { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus() } ui({ start: true }); return 'Startmenue ist offen.' }
      case 'desktop': { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus() } return 'D.I.R.K. ist vorne.' }

      case 'leistung': {
        const M = { leise: 'power-saver', ausgewogen: 'balanced', leistung: 'performance' }, N = { 'power-saver': 'Leise', balanced: 'Ausgewogen', performance: 'Leistung' }
        const want = sub.toLowerCase()
        if (!want) { const p = await api.perf(); return p.error ? 'Leistungsmodus geht hier nicht.' : 'Leistungsmodus: ' + N[p.mode] + ' (moeglich: ' + p.modes.map(m => N[m].toLowerCase()).join(', ') + ')' }
        if (!M[want]) return 'Nutze: dirkctl leistung leise|ausgewogen|leistung'
        const r = await api.perfSet(M[want]); return r.ok ? 'Leistungsmodus: ' + N[M[want]] : (r.err || 'Geht nicht.')
      }
      case 'akku': {
        const b = await api.battery(); if (b.unsupported) return ONLY_LINUX
        if (b.none) return 'Kein Akku gefunden.'
        return 'Akku: ' + b.level + ' %' + ({ Charging: ', laedt', Full: ', voll', Discharging: '' }[b.status] || '')
      }

      case 'benachrichtigung': case 'erinnerung': {
        const text = [sub, ...rest].join(' ').trim(); if (!text) return 'Was soll drinstehen?'
        ui({ notify: text.slice(0, 200) }); return 'Gezeigt.'
      }

      case 'app': case 'apps': case 'programm': {
        const all = listApps(), q = arg.toLowerCase()
        if (s === 'liste' || s === '') return all.filter(x => !q || x.name.toLowerCase().includes(q)).slice(0, 80).map(x => '  ' + x.name).join('\n') || 'Nichts gefunden.'
        if (s === 'oeffnen' || s === 'öffnen' || s === 'start' || s === 'starten') {
          if (!q) return 'Welches Programm? dirkctl app oeffnen <Name>'
          const hit = all.find(x => x.name.toLowerCase() === q) || all.find(x => x.name.toLowerCase().startsWith(q)) || all.find(x => x.name.toLowerCase().includes(q))
          if (!hit) return 'Kein Programm namens "' + arg + '". Tipp: dirkctl app liste ' + arg.split(' ')[0]
          return openApp(hit.id) ? hit.name + ' startet.' : 'Konnte ' + hit.name + ' nicht starten.' }
        if (s === 'suchen') { if (!q) return 'Wonach suchen?'; const r = await api.store(arg); if (r.unsupported) return ONLY_LINUX
          return (r.apps || []).slice(0, 15).map(x => `  ${x.name}  [${x.id}]  ${x.desc || ''}`).join('\n') || 'Nichts im App-Laden gefunden.' }
        if (s === 'installieren') { if (!/^[\w.-]+$/.test(arg)) return 'Bitte die App-ID angeben (aus dirkctl app suchen), z. B. org.mozilla.firefox'
          const r = api.storeInstall(arg); return r ? 'Im Terminal laeuft die Installation von ' + arg + '. Dort bestaetigt der Nutzer selbst.' : ONLY_LINUX }
        break
      }

      case 'zeige': case 'oeffne': case 'öffne': {
        const app = WINDOWS[s]; if (!app) return 'Was soll ich zeigen? einstellungen, dateien, speicher oder apps'
        const sec = app === 'settings' && arg ? SECTIONS[arg.toLowerCase().replace('ü', 'ue')] : undefined
        if (arg && app === 'settings' && !sec) return 'Diesen Bereich gibt es nicht. Moeglich: ' + Object.keys(SECTIONS).join(', ')
        ui({ open: app, arg: sec }); return 'Ist offen.'
      }

      case 'design': {
        if (s !== 'hell' && s !== 'dunkel') return 'dirkctl design hell oder dirkctl design dunkel'
        ui({ theme: { dark: s === 'dunkel' } }); return 'Design: ' + s + '.'
      }
      case 'farbe': {
        const k = s.replace('ü', 'ue'); if (!ACCENTS.includes(k) && !/^#[0-9a-f]{6}$/.test(k)) return 'Farben: ' + ACCENTS.join(', ') + ' oder eigene wie #ff8800'
        ui({ theme: { accent: k } }); return 'Farbe: ' + k + '.'
      }

      case 'spiele': {
        const ids = { steam: 'com.valvesoftware.Steam', minecraft: 'com.mojang.Minecraft', bedrock: 'io.mrarm.mcpelauncher', prism: 'org.prismlauncher.PrismLauncher', heroic: 'com.heroicgameslauncher.hgl', lutris: 'net.lutris.Lutris' }
        if (s === 'xbox') { api.xcloud(); return 'Xbox Cloud Gaming ist offen (im Browser Chromium).' }
        if (s === 'installieren') { const id = ids[arg.toLowerCase()]; if (!id) return 'Moeglich: ' + Object.keys(ids).join(', ')
          return api.storeInstall(id) ? 'Im Terminal laeuft die Installation von ' + arg + '. Dort bestaetigt der Nutzer selbst.' : ONLY_LINUX }
        const r = await api.games(); if (r.unsupported) return ONLY_LINUX
        const have = new Set(r.installed)
        return Object.entries(ids).map(([k, id]) => (have.has(id) ? '* ' : '  ') + k + (have.has(id) ? ' (installiert)' : '')).join(String.fromCharCode(10)) +
          (r.nvidia && !r.nvidiaDriver ? String.fromCharCode(10) + 'NVIDIA-Grafikkarte ohne Treiber: in Apps > Spiele auf "Grafiktreiber installieren".' : '')
      }
      case 'speicher': {
        const d = await api.drives()
        return (d || []).map(x => `${x.name} – ${gb(x.free)} frei von ${gb(x.total)}`).join('\n') || 'Keine Laufwerke gefunden.'
      }
      case 'programme': {
        const p = await api.procs()
        return (p || []).slice(0, 15).map(x => `  ${x.name}  ${Math.round(x.mem / 1e6)} MB`).join('\n') || 'Keine Daten.'
      }

      case 'widget': case 'widgets': {
        const custom = { ...(getCfg().custom || {}) }, f = flags(a.slice(2).map(String))
        const find = q => { q = (q || '').trim().toLowerCase(); return Object.keys(custom).find(id => id === q || custom[id].title.toLowerCase() === q) }
        if (!s || s === 'liste') { const l = Object.entries(custom); return l.length ? l.map(([id, w]) => `${id}  ${w.title}  (${w.size})`).join(String.fromCharCode(10)) : 'Noch keine eigenen Widgets.' }
        if (s === 'anleitung' || s === 'hilfe') return WIDGET_HELP
        let html
        if (f.datei !== undefined) {
          const p = path.resolve(f.datei)
          if (!/\.html?$/i.test(p)) return 'Die Datei muss auf .html enden.'
          let st; try { st = fs.statSync(p) } catch { return 'Datei nicht gefunden: ' + p }
          if (st.size > 100000) return 'Datei ist zu gross (max. 100 000 Zeichen).'
          html = fs.readFileSync(p, 'utf8')
        } else if (f.html !== undefined) html = f.html
        if (html !== undefined && html.length > 100000) return 'HTML ist zu lang (max. 100 000 Zeichen).'
        const size = f.groesse ? f.groesse.toLowerCase().replace('ß', 'ss') : undefined
        if (size && !WIDGET_SIZES.includes(size)) return 'Groesse gibt es nicht. Moeglich: ' + WIDGET_SIZES.join(', ')
        const sym = f.symbol && /^[a-z0-9]{1,20}$/i.test(f.symbol) ? f.symbol : undefined
        if (s === 'neu') {
          const title = (f.titel || f.words.join(' ')).trim().slice(0, 40)
          if (!title) return 'Titel fehlt: dirkctl widget neu <Titel> --html ...'
          if (!html) return 'Inhalt fehlt: --html \'<...>\' oder --datei <pfad.html>'
          let id = slug(title) || 'w-widget'; if (custom[id]) id += '-' + Date.now().toString(36).slice(-4)
          if (Object.keys(custom).length >= 40) return 'Es gibt schon 40 eigene Widgets. Erst eins entfernen.'
          custom[id] = { title, html, size: size || 'mittel', icon: sym || 'grid', rev: 1 }
          setCfg({ custom }); ui({ widgets: { add: id } })
          return `Widget "${title}" ist auf dem Schreibtisch (ID ${id}).`
        }
        if (s === 'aendern' || s === 'ändern') {
          const id = find(f.words.join(' ')); if (!id) return 'Widget nicht gefunden. Siehe: dirkctl widget liste'
          const w = { ...custom[id] }
          if (html !== undefined) w.html = html
          if (f.titel) w.title = f.titel.trim().slice(0, 40)
          if (size) w.size = size
          if (sym) w.icon = sym
          w.rev = (w.rev || 0) + 1; custom[id] = w
          const sizes = { ...(getCfg().sizes || {}) }; if (size) delete sizes[id]
          setCfg({ custom, sizes }); ui({ widgets: { changed: id } })
          return `Widget "${w.title}" ist geaendert.`
        }
        if (s === 'weg' || s === 'loeschen' || s === 'löschen' || s === 'entfernen') {
          const id = find(f.words.join(' ')); if (!id) return 'Widget nicht gefunden. Siehe: dirkctl widget liste'
          const t = custom[id].title; delete custom[id]
          const c = getCfg(), patch = { custom }
          if (Array.isArray(c.widgets)) patch.widgets = c.widgets.filter(x => x !== id)
          setCfg(patch); ui({ widgets: { removed: id } })
          return `Widget "${t}" ist entfernt.`
        }
        return WIDGET_HELP
      }
      case 'download': case 'downloads': case 'herunterladen': {
        if (!dl) return 'Downloads sind noch nicht bereit.'
        const mb = b => (b / 1e6).toFixed(1).replace('.', ',') + ' MB'
        if (!s || s === 'liste') {
          const st = await dl.state(), run = st.items.filter(d => d.state === 'laeuft' || d.state === 'stockt')
          return (run.length ? 'Laeuft:' + String.fromCharCode(10) + run.map(d => `  ${d.id}  ${d.name}  ${mb(d.got)}${d.total ? ' von ' + mb(d.total) : ''}`).join(String.fromCharCode(10)) + String.fromCharCode(10) : 'Gerade laeuft kein Download.' + String.fromCharCode(10)) +
            'Neueste Dateien in ' + st.dir + ':' + String.fromCharCode(10) + (st.files.slice(0, 10).map(f => `  ${f.name}  (${mb(f.size)})`).join(String.fromCharCode(10)) || '  (leer)')
        }
        if (s === 'abbrechen' || s === 'stopp' || s === 'stop') { const r = dl.cancel(arg); return r.ok ? 'Download ist abgebrochen.' : 'Kein laufender Download mit dieser Nummer. Siehe: dirkctl download liste' }
        const r = await dl.start(sub)
        if (!r.ok) return 'Hat nicht geklappt: ' + r.err
        ui({ open: 'downloads' })
        return `Laedt "${r.name}" nach ${r.path} (Nr. ${r.id}). Fortschritt im Fenster Downloads.` + (r.risky ? ' Achtung: Das ist ein Programm. Nicht ausfuehren, ausser der Nutzer will das ausdruecklich.' : '')
      }
      case 'ausschneiden': case 'snip': case 'ausschnitt': {
        const d = /^(3|5|10)$/.test(s) ? +s : 0
        if (!snip) return 'Ausschneiden ist noch nicht bereit.'
        const ok = await snip(d); return ok ? 'Ausschneiden ist offen. Der Nutzer waehlt den Bereich selbst.' : 'Hat nicht geklappt.'
      }
      case 'teilen': case 'freigabe': case 'bildschirmfreigabe': {
        if (s === 'stopp' || s === 'stop' || s === 'aus' || s === 'beenden') { if (share) share.stop(); return 'Bildschirm teilen ist aus.' }
        const st = share ? share.status() : { on: false }
        ui({ open: 'share' })
        return st.on ? `Bildschirm wird gerade geteilt (${st.viewers.length} Zuschauer). Beenden: dirkctl teilen stopp` : 'Das Fenster Bildschirm teilen ist offen. Starten klickt der Nutzer selbst.'
      }
      case 'leiste': case 'dock': {
        const SYS = { dateien: 'files', einstellungen: 'settings', speicher: 'storage', apps: 'apps', downloads: 'downloads', ausschneiden: 'snip', 'bildschirm teilen': 'share', teilen: 'share' }
        const look = { ...(getCfg().look || {}) }
        const list = look.dock || [{ t: 'sys', k: 'files' }, { t: 'sys', k: 'downloads' }, { t: 'sys', k: 'snip' }, { t: 'claude' }]
        const nm = e => e.t === 'app' ? e.name : e.t === 'claude' ? 'Claude' : Object.keys(SYS).find(k => SYS[k] === e.k) || e.k
        const key = e => e.t === 'app' ? 'app:' + e.id : e.t === 'sys' ? 'sys:' + e.k : e.t === 'dir' ? 'dir:' + e.path : e.t === 'web' ? 'web:' + e.url : 'claude'
        if (!s || s === 'liste') return 'Oben angeheftet: ' + (list.map(nm).join(', ') || 'nichts')
        const q = arg.toLowerCase().trim(); if (!q) return 'Name fehlt: dirkctl leiste ' + s + ' <Name>'
        let e = q === 'claude' ? { t: 'claude' } : SYS[q] ? { t: 'sys', k: SYS[q] } : null
        if (!e) { const apps = await listApps(); const a = apps.find(x => x.name.toLowerCase() === q) || apps.find(x => x.name.toLowerCase().includes(q)); if (a) e = { t: 'app', id: a.id, name: a.name } }
        if (s === 'loesen' || s === 'lösen' || s === 'weg') {
          const n = list.filter(x => !(e ? key(x) === key(e) : nm(x).toLowerCase() === q))
          if (n.length === list.length) return 'Ist nicht angeheftet.'
          look.dock = n; setCfg({ look }); ui({ look: true }); return 'Geloest.'
        }
        if (s === 'anheften' || s === 'pin') {
          if (!e) return 'App nicht gefunden. Siehe: dirkctl app liste'
          if (list.some(x => key(x) === key(e))) return 'Ist schon angeheftet.'
          look.dock = [...list, e].slice(0, 14); setCfg({ look }); ui({ look: true }); return nm(e) + ' ist oben angeheftet.'
        }
        return 'Moeglich: dirkctl leiste, leiste anheften <Name>, leiste loesen <Name>'
      }
      case 'anpassen': case 'aussehen': {
        const look = { ...(getCfg().look || {}) }
        if (!s || s === 'liste' || s === 'hilfe') return 'Anpassen (aktuell in Klammern):' + String.fromCharCode(10) + Object.entries(LOOK).map(([k, v]) => `  ${k.padEnd(13)} ${v.hilfe}  (${k === 'css' ? (look.css ? 'eigenes CSS aktiv' : 'aus') : look[k] ?? 'Standard'})`).join(String.fromCharCode(10)) + String.fromCharCode(10) + 'Farbe und Hell/Dunkel: dirkctl farbe, dirkctl design. Widgets: dirkctl widget.'
        if (s === 'zuruecksetzen' || s === 'zurücksetzen' || s === 'standard') { setCfg({ look: {} }); ui({ look: true }); return 'Aussehen ist wieder Standard.' }
        const def = LOOK[s]; if (!def) return 'Gibt es nicht. Siehe: dirkctl anpassen liste'
        let v = arg
        if (def.zahl) { const n = Math.round(+String(v).replace('%', '')); if (!(n >= def.zahl[0] && n <= def.zahl[1])) return `Bitte eine Zahl von ${def.zahl[0]} bis ${def.zahl[1]}.`; v = n }
        else if (def.werte) { v = String(v).toLowerCase().replace('ß', 'ss'); if (!def.werte.includes(v)) return 'Moeglich: ' + def.werte.join(', ') }
        else { v = String(v).slice(0, def.text) }
        if (v === '' || v === undefined) delete look[s]; else look[s] = v
        setCfg({ look }); ui({ look: true })
        return `${s} ist jetzt ${s === 'css' ? (v ? 'gesetzt' : 'aus') : v === '' ? 'Standard' : v}.`
      }
      case 'sperren': power('lock'); return 'Bildschirm ist gesperrt.'
      case 'ausschalten': case 'neustart': case 'windows': ui({ power: true }); return 'Das Ein/Aus-Menue ist offen. Ausschalten oder Neustart klickt der Nutzer selbst.'
    }
    return 'Unbekannter Befehl. ' + HELP
  }

  if (!WIN) try { fs.unlinkSync(SOCK) } catch {}
  const server = net.createServer(c => {
    let buf = ''
    c.on('data', d => { buf += d; if (buf.length > 300000) return c.destroy()
      const i = buf.indexOf('\n'); if (i < 0) return
      let args; try { args = JSON.parse(buf.slice(0, i)); if (!Array.isArray(args)) throw 0 } catch { return c.end('Falsche Anfrage.\n') }
      run(args).then(t => c.end(String(t) + '\n'), e => c.end('Fehler: ' + (e && e.message) + '\n')) })
    c.on('error', () => {})
  })
  server.on('error', e => console.error('dirkctl:', e.message))
  server.listen(SOCK, () => { if (!WIN) try { fs.chmodSync(SOCK, 0o600) } catch {} })
  return { SOCK, run }
}
module.exports.SOCK = SOCK
