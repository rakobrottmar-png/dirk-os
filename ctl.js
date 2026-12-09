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
const ACCENTS = ['ton', 'rot', 'pink', 'gelb', 'gruen', 'tuerkis', 'himmel', 'blau', 'lila', 'grau']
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
  dirkctl akku                        Akkustand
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
  dirkctl ausschalten|neustart        zeigt das Ein/Aus-Menue, der Nutzer klickt selbst`

const pct = n => Math.round(n) + ' %'
const gb = b => (b / 1e9).toFixed(1).replace('.', ',') + ' GB'
const yes = r => r && (r.ok || r === true)
const res = (r, ok) => r && r.unsupported ? ONLY_LINUX : yes(r) ? ok : 'Hat nicht geklappt' + (r && r.err ? ': ' + r.err.split(String.fromCharCode(10))[0].trim() : '.')

module.exports = function startCtl ({ api, listApps, openApp, getWin, getCfg, power }) {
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

      case 'start': { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus() } ui({ start: true }); return 'Startmenue ist offen.' }
      case 'desktop': { const w = getWin(); if (w && !w.isDestroyed()) { w.show(); w.focus() } return 'D.I.R.K. ist vorne.' }

      case 'akku': {
        const b = api.battery(); if (b.unsupported) return ONLY_LINUX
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

      case 'sperren': power('lock'); return 'Bildschirm ist gesperrt.'
      case 'ausschalten': case 'neustart': ui({ power: true }); return 'Das Ein/Aus-Menue ist offen. Ausschalten oder Neustart klickt der Nutzer selbst.'
    }
    return 'Unbekannter Befehl. ' + HELP
  }

  if (!WIN) try { fs.unlinkSync(SOCK) } catch {}
  const server = net.createServer(c => {
    let buf = ''
    c.on('data', d => { buf += d; if (buf.length > 8192) return c.destroy()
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
