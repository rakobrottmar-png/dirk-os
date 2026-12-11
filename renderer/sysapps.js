// D.I.R.K. 1.3: System-Programme (Einstellungen, Dateien, Speicher, Apps)
const testNote = '<div class="note2">Testversion: nur ansehen.</div>'
const dur = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + ' T. ' : '') + (h ? h + ' Std. ' : '') + m + ' Min.' }
const bars = (used, total) => `<div class="bar big2"><i style="width:${Math.min(100, used / total * 100)}%;${used / total > .9 ? 'background:#c4483e' : ''}"></i></div>`
const fileIcon = it => it.dir ? 'folder' : /^(png|jpe?g|gif|webp|svg|bmp|heic)$/.test(it.ext) ? 'image' : /^(mp3|wav|flac|ogg|m4a)$/.test(it.ext) ? 'music' : /^(mp4|mkv|mov|avi|webm)$/.test(it.ext) ? 'video' : /^(zip|rar|7z|tar|gz|iso)$/.test(it.ext) ? 'archive' : /^(js|ts|py|html|css|json|sh|c|cpp|java)$/.test(it.ext) ? 'code' : /^(md|txt|pdf|docx?|odt|xlsx?|pptx?)$/.test(it.ext) ? 'note' : 'file'
const when = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? 'Heute, ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) }

const APPS = {
  // ================= Einstellungen =================
  settings: { title: 'Einstellungen', icon: 'gear', w: 980, h: 660,
    mount (root, arg) {
      const S = [['info', 'System', 'cpu'], ['wifi', 'WLAN', 'wifi'], ['bt', 'Bluetooth', 'bt'], ['sound', 'Ton', 'vol'], ['display', 'Bildschirm', 'monitor'], ['gpu', 'Grafik', 'monitor'], ['power', 'Energie', 'power'],
        ['design', 'Design', 'brush'], ['custom', 'Anpassen', 'sliders'], ['clock', 'Datum und Uhrzeit', 'clockS'], ['account', 'Konto', 'user'], ['backup', 'Sicherung', 'shield2'], ['restore', 'Sicherungspunkte', 'refresh'],['privacy', 'Datenschutz', 'lock'], ['update', 'Updates', 'refresh'], ['about', 'Über D.I.R.K.', 'info']]
      root.innerHTML = `<div class="split"><nav class="side"><input class="field sfind" placeholder="Einstellung suchen"><div class="nav"></div></nav><section class="pane"></section></div>`
      const nav = root.querySelector('.nav'), pane = root.querySelector('.pane')
      let cur = arg || 'info', timer = null
      const drawNav = f => { nav.innerHTML = S.filter(s => !f || s[1].toLowerCase().includes(f)).map(([k, n, ic]) => `<button class="nv ${k === cur ? 'on' : ''}" data-k="${k}">${appTile(k, 24)}${n}</button>`).join(''); nav.querySelectorAll('.nv').forEach(b => b.onclick = () => go(b.dataset.k)) }
      root.querySelector('.sfind').oninput = e => drawNav(e.target.value.toLowerCase())
      const H = (t, sub) => `<h2 class="ph2">${t}</h2>${'' ? `<p class="muted" style="margin:-6px 0 18px">${sub}</p>` : ''}`
      const busy = '<div class="think" style="height:200px"><span class="orb" style="width:22px;height:22px"></span>Lädt …</div>'
      async function go (k) {
        cur = k; clearInterval(timer); drawNav(''); pane.innerHTML = busy; pane.scrollTop = 0
        const f = P[k] || (typeof EXTRA_PANES === 'function' && EXTRA_PANES({ pane, H, go })[k]); if (f) await f()
        pane.animate([{ opacity: 0, transform: 'translateX(10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' })
      }
      const P = {
        async info () {
          const i = await sys('sys:info')
          const draw = (i) => pane.innerHTML = H('System', 'Dein PC auf einen Blick.') + `<div class="tiles">
            <div class="tile"><small>Gerätename</small><b>${escH(i.host)}</b></div><div class="tile"><small>Benutzer</small><b>${escH(i.user)}</b></div>
            <div class="tile"><small>Prozessor</small><b>${escH(i.cpu)}</b><small>${i.cores} Kerne</small></div>
            <div class="tile"><small>Arbeitsspeicher</small><b>${fmtB(i.ram - i.ramFree)} von ${fmtB(i.ram)}</b>${bars(i.ram - i.ramFree, i.ram)}</div>
            <div class="tile"><small>Läuft seit</small><b>${dur(i.up)}</b></div><div class="tile"><small>System</small><b>D.I.R.K. ${escH(i.version)}</b><small>${escH(i.base)}</small></div></div>
            <div class="row" style="margin-top:16px;gap:8px"><button class="btn ghost" data-o="storage">${icon('disk', 15)} Speicher ansehen</button><button class="btn ghost" data-o="apps">${icon('cpu', 15)} Laufende Programme</button></div>`
          draw(i); pane.querySelectorAll('[data-o]').forEach(b => b.onclick = () => WM.open(b.dataset.o, b.dataset.o === 'apps' ? 'run' : undefined))
          timer = setInterval(async () => { if (cur === 'info' && root.isConnected) { draw(await sys('sys:info')); pane.querySelectorAll('[data-o]').forEach(b => b.onclick = () => WM.open(b.dataset.o, b.dataset.o === 'apps' ? 'run' : undefined)) } }, 5000)
        },
        async wifi () {
          const w = await sys('sys:wifi')
          if (w.error) { pane.innerHTML = H('WLAN') + `<p class="err">${escH(w.error)}</p>`; return }
          pane.innerHTML = H('WLAN', w.readOnly ? '' : 'Netzwerk wählen, Passwort eingeben, fertig.') + (w.readOnly ? testNote : '') +
            `<div class="rowc"><span>${icon('wifi', 18)}<b>WLAN</b></span>${sw('wf', w.on, w.readOnly)}</div>
            <div class="list">${(w.nets || []).map((n, i) => `<div class="li ${n.active ? 'act' : ''}" data-i="${i}"><span class="sig s${Math.min(3, Math.floor(n.signal / 26))}">${icon('wifi', 17)}</span><div><b>${escH(n.ssid)}</b><small>${n.active ? 'Verbunden' : n.secure ? 'Gesichert' : 'Offen'}${n.signal ? ' · ' + n.signal + ' %' : ''}</small></div>
              ${w.readOnly ? '' : n.active ? '<button class="btn sm ghost" data-d="1">Trennen</button>' : '<button class="btn sm" data-c="1">Verbinden</button>'}</div>`).join('') || '<div class="muted">Keine Netzwerke gefunden.</div>'}</div>
            ${w.readOnly ? '' : `<button class="btn ghost sm" style="margin-top:10px" data-r="1">${icon('refresh', 14)} Neu suchen</button>`}`
          const t = pane.querySelector('[data-sw=wf]'); if (t) t.onclick = async () => { await sys('sys:wifiSet', { on: !w.on }); go('wifi') }
          pane.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => {
            const n = w.nets[+b.closest('.li').dataset.i]
            let pw = ''; if (n.secure) { pw = await dialog({ title: 'Mit „' + n.ssid + '“ verbinden', text: 'WLAN-Passwort eingeben (steht oft hinten am Router).', input: '', ok: 'Verbinden' }); if (pw == null) return }
            b.textContent = 'Verbinde …'; const r = await sys('sys:wifiSet', { ssid: n.ssid, pw })
            toast(r.ok ? 'Verbunden mit ' + n.ssid : (r.err || 'Hat nicht geklappt')); go('wifi')
          })
          pane.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { await sys('sys:wifiSet', { disconnect: true }); go('wifi') })
          const r = pane.querySelector('[data-r]'); if (r) r.onclick = () => go('wifi')
        },
        async bt () {
          const b = await sys('sys:bt')
          if (b.error) { pane.innerHTML = H('Bluetooth') + `<p class="muted">${escH(b.error)}</p>`; return }
          pane.innerHTML = H('Bluetooth', 'Kopfhörer, Maus, Tastatur und Lautsprecher.') + (b.readOnly ? testNote : '') +
            `<div class="rowc"><span>${icon('bt', 18)}<b>Bluetooth</b></span>${sw('bt', b.on, b.readOnly)}</div>
            <h4 class="h4">Meine Geräte</h4><div class="list">${(b.devices || []).map(d => `<div class="li" data-m="${escH(d.mac)}"><span class="sig">${icon('bt', 17)}</span><div><b>${escH(d.name)}</b><small>${d.connected ? 'Verbunden' : 'Nicht verbunden'}</small></div>
              ${b.readOnly ? '' : `<button class="btn sm ghost" data-do="${d.connected ? 'disconnect' : 'connect'}">${d.connected ? 'Trennen' : 'Verbinden'}</button><button class="ico" data-do="remove" title="Entfernen">${icon('trash', 15)}</button>`}</div>`).join('') || '<div class="muted">Noch keine Geräte.</div>'}</div>
            ${b.readOnly || !b.on ? '' : `<button class="btn" style="margin-top:14px" data-scan="1">${icon('plus', 14)} Gerät hinzufügen</button><div class="list found"></div>`}`
          const t = pane.querySelector('[data-sw=bt]'); if (t) t.onclick = async () => { await sys('sys:btSet', { on: !b.on }); go('bt') }
          pane.querySelectorAll('[data-do]').forEach(x => x.onclick = async () => {
            const mac = x.closest('.li').dataset.m
            if (x.dataset.do === 'remove' && !(await dialog({ title: 'Gerät entfernen?', text: 'Du musst es danach neu koppeln.', ok: 'Entfernen', danger: true }))) return
            x.textContent = '…'; await sys('sys:btSet', { mac, do: x.dataset.do }); go('bt')
          })
          const sc = pane.querySelector('[data-scan]'); if (sc) sc.onclick = async () => {
            sc.innerHTML = '<span class="orb" style="width:14px;height:14px"></span> Suche 8 Sekunden … Gerät in Koppel-Modus bringen'; sc.disabled = true
            const r = await sys('sys:btSet', { scan: true }); const have = new Set((b.devices || []).map(d => d.mac))
            const f = (r.found || []).filter(d => !have.has(d.mac)); sc.remove()
            pane.querySelector('.found').innerHTML = f.map(d => `<div class="li" data-m="${escH(d.mac)}"><span class="sig">${icon('bt', 17)}</span><div><b>${escH(d.name)}</b><small>Gefunden</small></div><button class="btn sm" data-p="1">Koppeln</button></div>`).join('') || '<div class="muted">Nichts gefunden. Nochmal versuchen.</div>'
            pane.querySelectorAll('[data-p]').forEach(x => x.onclick = async () => { x.textContent = 'Kopple …'; const k = await sys('sys:btSet', { mac: x.closest('.li').dataset.m, do: 'pair' }); toast(k.ok ? 'Gekoppelt' : 'Koppeln hat nicht geklappt'); go('bt') })
          }
        },
        async sound () {
          const s = await sys('sys:sound')
          if (s.unsupported) { pane.innerHTML = H('Ton') + testNote; return }
          if (s.error) { pane.innerHTML = H('Ton') + `<p class="err">${escH(s.error)}</p>`; return }
          pane.innerHTML = H('Ton', 'Lautstärke von Lautsprecher und Mikrofon.') +
            `<div class="card2"><div class="rowc"><span>${icon(s.muted ? 'mute' : 'vol', 18)}<b>Lautsprecher</b></span><button class="btn sm ghost" data-m="0">${s.muted ? 'Ton an' : 'Stumm'}</button></div>
             <label class="sl2 wide"><input type="range" min="0" max="150" value="${s.vol}" data-v="0"><b class="vv">${s.vol} %</b></label></div>
             ${s.mic == null ? '' : `<div class="card2"><div class="rowc"><span>${icon('mic', 18)}<b>Mikrofon</b></span><button class="btn sm ghost" data-m="1">Stumm an/aus</button></div>
             <label class="sl2 wide"><input type="range" min="0" max="150" value="${s.mic}" data-v="1"><b class="vv">${s.mic} %</b></label></div>`}
             <p class="muted small">Über 100 % kann es verzerren.</p>`
          pane.querySelectorAll('[data-v]').forEach(r => r.oninput = () => { r.nextElementSibling.textContent = r.value + ' %'; sys('sys:soundSet', { vol: +r.value, mic: r.dataset.v === '1' }) })
          pane.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { await sys('sys:soundSet', { mute: true, mic: b.dataset.m === '1' }); go('sound') })
        },
        async display () {
          const d = await sys('sys:display')
          pane.innerHTML = H('Bildschirm', 'Helligkeit und Auflösung.') +
            (d.brightness == null ? '<div class="card2 muted">Helligkeit lässt sich an diesem Bildschirm nicht per Software ändern (meist Knöpfe am Monitor).</div>' :
              `<div class="card2"><div class="rowc"><span>${icon('sun', 18)}<b>Helligkeit</b></span></div><label class="sl2 wide"><input type="range" min="5" max="100" value="${d.brightness}" data-b="1"><b class="vv">${d.brightness} %</b></label></div>`) +
            d.outputs.map(o => `<div class="card2"><div class="rowc"><span>${icon('monitor', 18)}<b>${escH(o.name)}</b></span><span class="muted">${escH(o.current)}</span></div>
              ${o.modes.length ? `<select class="field" data-o="${escH(o.name)}">${o.modes.map(m => `<option ${m === o.current ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}</div>`).join('')
          const b = pane.querySelector('[data-b]'); if (b) b.oninput = () => { b.nextElementSibling.textContent = b.value + ' %'; sys('sys:displaySet', { brightness: +b.value }) }
          pane.querySelectorAll('[data-o]').forEach(s => s.onchange = async () => {
            const old = d.outputs.find(o => o.name === s.dataset.o).current
            await sys('sys:displaySet', { output: s.dataset.o, mode: s.value })
            // wie bei Windows: zurueck, wenn nicht bestaetigt
            const keep = await Promise.race([dialog({ title: 'Auflösung behalten?', text: 'Sonst wird sie in 15 Sekunden zurückgesetzt.', ok: 'Behalten', cancel: 'Zurück' }), new Promise(r => setTimeout(() => r(null), 15000))])
            if (!keep) { document.querySelector('.dlg')?.remove(); await sys('sys:displaySet', { output: s.dataset.o, mode: old }) }
            go('display')
          })
        },
        async design () {
          const t = cfg.theme || {}
          pane.innerHTML = H('Design', 'So sieht D.I.R.K. aus.') +
            `<h4 class="h4">Modus</h4><div class="pick">${[['hell', 'Hell', ''], ['dunkel', 'Dunkel', 'pd']].map(([v, n, c]) => `<button class="pk ${(t.dark ? 'dunkel' : 'hell') === v ? 'on' : ''}" data-mode="${v}"><span class="prev ${c}"></span>${n}</button>`).join('')}</div>
            <h4 class="h4">Akzentfarbe</h4><div class="row" style="gap:10px">${Object.entries(ACCENTS).map(([k, c]) => `<button class="sw2 ${(t.accent || 'system') === k ? 'on' : ''}" data-ac="${k}" style="background:${c[0]}" title="${ACCENT_NAMES[k]}"></button>`).join('')}<label class="sw2 cust ${isHex(t.accent) ? 'on' : ''}" title="Eigene Farbe" style="${isHex(t.accent) ? 'background:' + t.accent : ''}"><input type="color" value="${isHex(t.accent) ? t.accent : '#d97757'}"></label><span class="muted small">${isHex(t.accent) ? 'Eigene Farbe ' + t.accent : ACCENT_NAMES[t.accent || 'ton'] || ''}</span></div>
            <h4 class="h4">Hintergrund</h4><div class="pick">${[['system', 'Standard'], ['plain', 'Schlicht'], ['glow', 'Verlauf'], ['login', 'Wie Anmeldung']].map(([k, n]) => `<button class="pk ${(t.bg || 'system') === k ? 'on' : ''}" data-bg="${k}"><span class="prev pb-${k}"></span>${n}</button>`).join('')}</div>`
          pane.querySelectorAll('[data-mode]').forEach(b => b.onclick = async () => { const m = b.dataset.mode; await setTheme({ dark: m === 'dunkel' }); go('design') })
          pane.querySelectorAll('[data-ac]').forEach(b => b.onclick = async () => { await setTheme({ accent: b.dataset.ac }); go('design') })
          pane.querySelector('.cust input').onchange = async e => { await setTheme({ accent: e.target.value }); go('design') }
          pane.querySelectorAll('[data-bg]').forEach(b => b.onclick = async () => { await setTheme({ bg: b.dataset.bg }); go('design') })
        },
        async clock () {
          const c = await sys('sys:clock')
          const draw = () => { const d = new Date(); pane.innerHTML = H('Datum und Uhrzeit') + (c.readOnly ? testNote : '') + `<div class="card2"><div class="huge">${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div><div class="muted" style="margin-top:8px">${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
            <div class="rowc"><span><b>Zeitzone</b></span><span class="muted">${escH(c.tz || 'unbekannt')}</span></div>
            <div class="rowc"><span><b>Uhrzeit automatisch aus dem Internet</b></span><span class="muted">${c.ntp ? 'An' : 'Aus'}</span></div>` }
          draw(); timer = setInterval(() => { if (cur === 'clock' && root.isConnected) draw() }, 1000)
        },
        async account () {
          const i = await sys('sys:info')
          pane.innerHTML = H('Konto') + `<div class="card2 row" style="gap:16px"><span class="av big">${escH(i.user[0].toUpperCase())}</span><div><b style="font-size:18px">${escH(i.user)}</b><div class="muted">Auf ${escH(i.host)}</div></div></div>
            <div class="rowc"><span>${icon('lock', 18)}<b>Passwort ändern</b></span><button class="btn sm ghost" data-a="pw" ${i.test ? 'disabled' : ''}>Ändern</button></div>
            <div class="rowc"><span>${icon('spark', 18)}<b>Claude-Konto</b><small class="muted">&nbsp;nur über dein Abo, nie über Guthaben</small></span><button class="btn sm ghost" data-a="claude">Anmelden</button></div>
            <div class="rowc"><span>${icon('vault', 18)}<b>Vault-Ordner</b></span><span class="muted small">${escH(cfg.vault)}</span></div>
            ${i.test ? testNote : '<p class="muted small">Beim Passwort öffnet sich ein Fenster. Dort tippst du altes und neues Passwort selbst ein.</p>'}`
          pane.querySelector('[data-a=pw]').onclick = () => sys('sys:passwd')
          pane.querySelector('[data-a=claude]').onclick = () => window.os.login()
        },
        async update () {
          pane.innerHTML = H('Updates', 'Hält D.I.R.K. und deine Apps aktuell und sicher.') + busy
          const u = await sys('sys:updates')
          if (u.unsupported) { pane.innerHTML = H('Updates') + '<div id="dupd"></div>' + testNote; drawDirkUpd(pane.querySelector('#dupd')); return }
          const n = (u.apt || 0) + (u.flatpak || 0)
          pane.innerHTML = H('Updates', 'Hält D.I.R.K. und deine Apps aktuell und sicher.') + `<div class="card2 row" style="gap:14px">${icon(n ? 'download' : 'check', 28)}<div><b style="font-size:17px">${n ? n + ' Updates bereit' : 'Alles aktuell'}</b><div class="muted small">${u.apt} System · ${u.flatpak} Apps</div></div><span class="sp" style="flex:1"></span>${n ? '<button class="btn" data-u="1">Jetzt aktualisieren</button>' : ''}</div>
            <p class="muted small">Es öffnet sich ein Fenster. Dort gibst du dein Passwort selbst ein und bestätigst.</p>`
          pane.insertAdjacentHTML('beforeend', '<div id="dupd" style="margin-top:18px"></div>'); drawDirkUpd(pane.querySelector('#dupd'))
          const b = pane.querySelector('[data-u]'); if (b) b.onclick = () => sys('sys:updateNow')
        },
        async backup () {
          // Sicherung des Vaults auf einen USB-Stick oder eine externe Festplatte
          const ds = await sys('sys:drives'), i = await sys('sys:info')
          const ext = ds.filter(d => i.test ? !/^C:/i.test(d.path) : /^\/(media|run\/media|mnt)\//.test(d.path))
          pane.innerHTML = H('Sicherung', 'Kopiert deinen ganzen Vault auf ein externes Laufwerk. Deine Notizen bleiben dabei unverändert.') +
            `<div class="card2"><div class="rowc" style="border:0;padding:0"><span>${icon('vault', 18)}<b>Vault</b></span><span class="muted small">${escH(cfg.vault)}</span></div></div>
            <h4 class="h4">Wohin?</h4><div class="list">${ext.map(d => `<div class="li"><span class="sig">${icon('disk', 17)}</span><div><b>${escH(d.name)}</b><small>${fmtB(d.free)} frei von ${fmtB(d.total)} · ${escH(d.path)}</small></div><button class="btn sm" data-t="${escH(d.path)}">Jetzt sichern</button></div>`).join('') ||
              '<div class="muted">Kein externes Laufwerk gefunden. Steck einen USB-Stick oder eine Festplatte ein und klick auf „Neu suchen“.</div>'}</div>
            <button class="btn ghost sm" style="margin-top:10px" data-r="1">${icon('refresh', 14)} Neu suchen</button>
            ${i.test ? '<p class="note2" style="margin-top:14px">Wichtig vor dem Umstieg: Laufwerk D: wird beim Installieren von D.I.R.K. mit gelöscht. Sichere auf einen USB-Stick oder eine externe Festplatte.</p>' : ''}
            <p class="muted small" style="margin-top:12px">Jede Sicherung landet in einem eigenen Ordner „D.I.R.K. Sicherung“ mit Datum. Alte Sicherungen werden nicht überschrieben.</p>`
          pane.querySelector('[data-r]').onclick = () => go('backup')
          pane.querySelectorAll('[data-t]').forEach(b => b.onclick = async () => {
            b.disabled = true; b.innerHTML = '<span class="orb" style="width:14px;height:14px"></span> Sichere …'
            const r = await sys('sys:backup', { target: b.dataset.t })
            if (r.ok) { toast('Sicherung fertig'); b.textContent = 'Fertig'; b.closest('.li').querySelector('small').textContent = 'Gespeichert in: ' + r.dest }
            else { b.disabled = false; b.textContent = 'Nochmal'; toast(r.err || 'Sicherung hat nicht geklappt') }
          })
        },
        async about () {
          const i = await sys('sys:info')
          pane.innerHTML = `<div style="text-align:center;padding:30px 0"><span class="mark" style="width:72px;height:72px">${MARK}</span><h1 class="serif" style="font-size:44px;margin:14px 0 4px">D.I.R.K.</h1><div class="muted">Version ${escH(i.version)} · ${escH(i.base)}</div>
            <p style="max-width:460px;margin:22px auto 0;line-height:1.6">Dein eigenes System. Claude ist eingebaut: frag einfach unten in der Leiste, und D.I.R.K. öffnet Programme, schreibt Notizen und sucht im Vault.</p>
            <div class="muted small" style="margin-top:24px;line-height:1.8">Tasten: Windows-Taste Startmenü · Strg+K Suchen · Strg+E Dateien · Strg+I Einstellungen · Strg+Leertaste Claude<br>Druck Bildschirmfoto · Medientasten steuern Spotify · Lautstärke- und Helligkeitstasten gehen überall</div></div>`
        }
      }
      go(cur)
      return { go, stop: () => clearInterval(timer) }
    } },

  // ================= Dateien =================
  files: { title: 'Dateien', icon: 'folder', w: 1000, h: 640, multi: true,
    mount (root, arg) {
      root.innerHTML = `<div class="fbar"><button class="ico" data-n="back" title="Zurück">${icon('left', 17)}</button><button class="ico" data-n="fwd" title="Vor">${icon('right', 17)}</button><button class="ico" data-n="up" title="Nach oben">${icon('arrowup', 17)}</button>
        <div class="crumbs"></div><input class="field ffind" placeholder="In diesem Ordner suchen"></div>
        <div class="fbar ftools"><button class="tb2" data-t="mkdir">${icon('newfolder', 16)}Neuer Ordner</button><button class="tb2" data-t="newfile">${icon('file', 16)}Neue Datei</button><span class="vsep"></span>
        <button class="tb2" data-t="copy">${icon('copy', 16)}Kopieren</button><button class="tb2" data-t="cut">${icon('cut', 16)}Ausschneiden</button><button class="tb2" data-t="paste">${icon('paste', 16)}Einfügen</button><span class="vsep"></span>
        <button class="tb2" data-t="rename">${icon('pencil', 16)}Umbenennen</button><button class="tb2" data-t="trash">${icon('trash', 16)}Papierkorb</button><span class="sp" style="flex:1"></span>
        <button class="ico" data-t="view" title="Ansicht">${icon('grid', 16)}</button></div>
        <div class="split"><nav class="side fside"></nav><section class="fmain" tabindex="0"></section></div><div class="fstat muted small"></div>`
      const main = root.querySelector('.fmain'), side = root.querySelector('.fside')
      let dir = null, items = [], sel = new Set(), hist = [], fut = [], view = cfg.fview || 'list', filter = ''
      ;(async () => {
        const [pl, dr] = await Promise.all([sys('fs:places'), sys('sys:drives').catch(() => [])])
        const IC = { home: 'home', desk: 'monitor', doc: 'note', down: 'download', img: 'image', music: 'music', video: 'video', vault: 'vault' }
        side.innerHTML = '<h5>Orte</h5>' + pl.map(p => `<button class="nv" data-p="${escH(p.path)}">${icon(IC[p.icon] || 'folder', 17)}${escH(p.name)}</button>`).join('') +
          '<h5>Laufwerke</h5>' + dr.map(d => `<button class="nv" data-p="${escH(d.path)}">${icon('disk', 17)}<span>${escH(d.name)}<small class="muted" style="display:block;font-size:11px">${fmtB(d.free)} frei</small></span></button>`).join('')
        side.querySelectorAll('[data-p]').forEach(b => b.onclick = () => go(b.dataset.p))
        go(arg || pl[0].path, true)
      })()
      async function go (p, fresh) {
        const r = await sys('fs:list', p)
        if (r.error) { toast(r.error); return }
        if (dir && !fresh && dir !== r.dir) { hist.push(dir); fut = [] }
        dir = r.dir; items = r.items; sel.clear(); filter = ''; root.querySelector('.ffind').value = ''
        side.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === dir))
        crumbs(); draw()
      }
      function crumbs () {
        const parts = []; let p = dir
        while (p) { const base = p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p; parts.unshift([base, p]); const up = p.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, ''); p = up && up !== p ? (up.endsWith(':') ? up + '\\' : up || '/') : null; if (parts.length > 12 || p === parts[0][1]) break }
        root.querySelector('.crumbs').innerHTML = parts.map(([n, q]) => `<button data-c="${escH(q)}">${escH(n)}</button>`).join(icon('right', 12))
        root.querySelectorAll('.crumbs [data-c]').forEach(b => b.onclick = () => go(b.dataset.c))
      }
      function draw () {
        const list = items.filter(i => !filter || i.name.toLowerCase().includes(filter))
        main.className = 'fmain ' + view
        main.innerHTML = (view === 'list' ? '<div class="fh"><span>Name</span><span>Geändert</span><span>Größe</span></div>' : '') +
          list.map(it => `<div class="fi ${sel.has(it.path) ? 'sel' : ''} ${clip && clip.cut && clip.paths.includes(it.path) ? 'cutx' : ''}" data-p="${escH(it.path)}" draggable="true"><span class="fic ${it.dir ? 'd' : ''}">${icon(fileIcon(it), view === 'list' ? 18 : 34)}</span><span class="fn">${escH(it.name)}</span>${view === 'list' ? `<span class="muted">${when(it.mtime)}</span><span class="muted">${it.dir ? '' : fmtB(it.size)}</span>` : ''}</div>`).join('') ||
          `<div class="empty2">${icon('folder', 40)}<div>${filter ? 'Nichts gefunden.' : 'Dieser Ordner ist leer.'}</div></div>`
        main.querySelectorAll('.fi').forEach(el => {
          el.onclick = e => { const p = el.dataset.p; if (e.ctrlKey) sel.has(p) ? sel.delete(p) : sel.add(p); else if (e.shiftKey && sel.size) { const ps = list.map(x => x.path), a = ps.indexOf([...sel].pop()), b = ps.indexOf(p); ps.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => sel.add(x)) } else { sel.clear(); sel.add(p) } draw() }
          el.ondblclick = () => openIt(items.find(i => i.path === el.dataset.p))
          el.oncontextmenu = e => { e.preventDefault(); if (!sel.has(el.dataset.p)) { sel.clear(); sel.add(el.dataset.p); draw() } ctx(e.clientX, e.clientY) }
          el.ondragstart = e => { if (!sel.has(el.dataset.p)) { sel.clear(); sel.add(el.dataset.p) } e.dataTransfer.setData('dirk/paths', JSON.stringify([...sel])) }
          const it = items.find(i => i.path === el.dataset.p)
          if (it && it.dir) { el.ondragover = e => { e.preventDefault(); el.classList.add('over') }; el.ondragleave = () => el.classList.remove('over'); el.ondrop = async e => { e.preventDefault(); el.classList.remove('over'); const ps = JSON.parse(e.dataTransfer.getData('dirk/paths') || '[]').filter(x => x !== it.path); if (ps.length) { const r = await sys('fs:op', { op: 'paste', dir: it.path, paths: ps, cut: true }); if (!r.ok) toast(r.err || 'Ging nicht'); go(dir, true) } } }
        })
        main.oncontextmenu = e => { if (e.target === main || e.target.closest('.empty2')) { e.preventDefault(); sel.clear(); draw(); ctx(e.clientX, e.clientY) } }
        main.onclick = e => { if (e.target === main) { sel.clear(); draw() } }
        const total = list.filter(i => sel.has(i.path) && !i.dir).reduce((s, i) => s + i.size, 0)
        root.querySelector('.fstat').textContent = `${list.length} Elemente` + (sel.size ? ` · ${sel.size} ausgewählt${total ? ' (' + fmtB(total) + ')' : ''}` : '')
        root.querySelector('[data-t=view]').innerHTML = icon(view === 'list' ? 'grid' : 'list2', 16)
      }
      function openIt (it) { if (!it) return; if (it.dir) go(it.path); else sys('fs:op', { op: 'open', path: it.path }).then(r => { if (!r.ok) toast('Kein Programm zum Öffnen gefunden') }) }
      async function act (t) {
        const one = items.find(i => i.path === [...sel][0])
        if (t === 'mkdir' || t === 'newfile') { const n = await dialog({ title: t === 'mkdir' ? 'Neuer Ordner' : 'Neue Datei', input: t === 'mkdir' ? 'Neuer Ordner' : 'Neue Datei.txt', ok: 'Anlegen' }); if (!n) return; const r = await sys('fs:op', { op: t, dir, name: n }); if (!r.ok) toast(r.err || 'Ging nicht'); await go(dir, true); if (r.path) { sel.add(r.path); draw() } }
        if (t === 'rename' && one) { const n = await dialog({ title: 'Umbenennen', input: one.name, ok: 'Umbenennen' }); if (!n || n === one.name) return; const r = await sys('fs:op', { op: 'rename', path: one.path, name: n }); if (!r.ok) toast(r.err); go(dir, true) }
        if ((t === 'copy' || t === 'cut') && sel.size) { clip = { paths: [...sel], cut: t === 'cut' }; toast(sel.size + (t === 'cut' ? ' ausgeschnitten' : ' kopiert')); draw() }
        if (t === 'paste' && clip) { const r = await sys('fs:op', { op: 'paste', dir, paths: clip.paths, cut: clip.cut }); if (!r.ok) toast(r.err || 'Ging nicht'); if (clip.cut) clip = null; go(dir, true) }
        if (t === 'trash' && sel.size) { if (!(await dialog({ title: sel.size === 1 ? `„${one.name}“ in den Papierkorb?` : sel.size + ' Elemente in den Papierkorb?', text: 'Du kannst sie aus dem Papierkorb zurückholen.', ok: 'In den Papierkorb', danger: true }))) return; const r = await sys('fs:op', { op: 'trash', paths: [...sel] }); if (!r.ok) toast(r.err || 'Ging nicht'); go(dir, true) }
        if (t === 'open' && one) openIt(one)
        if (t === 'show' && one) sys('fs:op', { op: 'show', path: one.path })
        if (t === 'view') { view = view === 'list' ? 'grid' : 'list'; window.os.setCfg({ fview: view }).then(c => cfg = c); draw() }
      }
      function ctx (x, y) {
        document.querySelector('.ctx')?.remove()
        const m = document.createElement('div'); m.className = 'menu ctx'; m.style.cssText = `left:${x}px;top:${y}px;right:auto`
        const opts = sel.size ? [['open', 'Öffnen', 'file'], ['copy', 'Kopieren', 'copy'], ['cut', 'Ausschneiden', 'cut'], ['rename', 'Umbenennen', 'pencil'], ['trash', 'In den Papierkorb', 'trash']] : [['mkdir', 'Neuer Ordner', 'newfolder'], ['newfile', 'Neue Datei', 'file'], ['paste', 'Einfügen', 'paste']]
        m.innerHTML = opts.filter(o => o[0] !== 'paste' || clip).map(([k, n, ic]) => `<button data-k="${k}">${icon(ic, 15)}${n}</button>`).join('')
        document.body.appendChild(m)
        const r = m.getBoundingClientRect(); if (r.bottom > innerHeight) m.style.top = (y - r.height) + 'px'; if (r.right > innerWidth) m.style.left = (x - r.width) + 'px'
        m.querySelectorAll('button').forEach(b => b.onclick = () => { m.remove(); act(b.dataset.k) })
        setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }))
      }
      root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => act(b.dataset.t))
      root.querySelector('[data-n=back]').onclick = () => { if (hist.length) { fut.push(dir); const p = hist.pop(); dir = null; go(p, true) } }
      root.querySelector('[data-n=fwd]').onclick = () => { if (fut.length) { hist.push(dir); const p = fut.pop(); dir = null; go(p, true) } }
      root.querySelector('[data-n=up]').onclick = () => { const up = dir.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, ''); if (up && up !== dir) go(up.endsWith(':') ? up + '\\' : up || '/') }
      root.querySelector('.ffind').oninput = e => { filter = e.target.value.toLowerCase(); draw() }
      main.onkeydown = e => {
        if (e.key === 'Delete') act('trash'); if (e.key === 'F2') act('rename'); if (e.key === 'Enter') act('open')
        if (e.key === 'Backspace') root.querySelector('[data-n=back]').click()
        if (e.ctrlKey && e.key === 'c') act('copy'); if (e.ctrlKey && e.key === 'x') act('cut'); if (e.ctrlKey && e.key === 'v') act('paste')
        if (e.ctrlKey && e.key === 'a') { e.preventDefault(); items.forEach(i => sel.add(i.path)); draw() }
      }
      return { go: p => go(p) }
    } },

  // ================= Speicher =================
  storage: { title: 'Speicher', icon: 'disk', w: 900, h: 660,
    mount (root) {
      root.innerHTML = `<div class="pane solo"><h2 class="ph2">Speicher</h2><div class="sdrv"></div><h4 class="h4">Was Platz belegt</h4><div class="scat"><div class="think" style="height:120px"><span class="orb" style="width:22px;height:22px"></span>Zähle Ordner … das dauert ein paar Sekunden</div></div><div class="sbig"></div><div class="strash"></div></div>`
      const pane = root.querySelector('.pane')
      ;(async () => {
        const s = await sys('sys:storage')
        root.querySelector('.sdrv').innerHTML = s.drives.map(d => `<div class="card2"><div class="rowc"><span>${icon('disk', 20)}<b>${escH(d.name)}</b><small class="muted">&nbsp;${escH(d.path)}</small></span><span><b>${fmtB(d.free)}</b> <span class="muted">frei von ${fmtB(d.total)}</span></span></div>${bars(d.total - d.free, d.total)}</div>`).join('')
        const max = Math.max(1, ...s.cats.map(c => c.size)), COL = ['var(--accent)', '#4a7fc1', '#3d8a5a', '#8a63c9', '#c9a227', '#6b6a64']
        root.querySelector('.scat').innerHTML = s.cats.sort((a, b) => b.size - a.size).map((c, i) => `<button class="catrow" data-p="${escH(c.path)}"><span>${escH(c.name)}</span><span class="cbar"><i style="width:${c.size / max * 100}%;background:${COL[i % COL.length]}"></i></span><b>${fmtB(c.size)}${c.partial ? '+' : ''}</b></button>`).join('') + (s.partial ? '<p class="muted small">„+“ heißt: nicht ganz fertig gezählt, es ist eher mehr.</p>' : '')
        root.querySelectorAll('.catrow').forEach(b => b.onclick = () => WM.open('files', b.dataset.p))
        root.querySelector('.sbig').innerHTML = s.big.length ? `<h4 class="h4">Größte Dateien</h4><div class="list">${s.big.map(f => `<div class="li" data-p="${escH(f.path)}"><span class="sig">${icon(fileIcon({ ext: f.name.split('.').pop().toLowerCase() }), 17)}</span><div><b>${escH(f.name)}</b><small>${fmtB(f.size)} · ${escH(f.path)}</small></div><button class="btn sm ghost" data-a="show">Zeigen</button><button class="ico" data-a="trash" title="In den Papierkorb">${icon('trash', 15)}</button></div>`).join('')}</div>` : ''
        root.querySelectorAll('.sbig [data-a]').forEach(b => b.onclick = async () => {
          const p = b.closest('.li').dataset.p, name = p.split(/[\\/]/).pop()
          if (b.dataset.a === 'show') { const dir = p.replace(/[\\/][^\\/]*$/, ''); WM.open('files', dir); return }
          if (await dialog({ title: `„${name}“ in den Papierkorb?`, text: 'Du kannst sie aus dem Papierkorb zurückholen.', ok: 'In den Papierkorb', danger: true })) { await sys('fs:op', { op: 'trash', paths: [p] }); b.closest('.li').remove(); toast('Im Papierkorb') }
        })
        root.querySelector('.strash').innerHTML = s.trash == null ? '' : `<div class="card2 rowc" style="margin-top:18px"><span>${icon('trash', 20)}<b>Papierkorb</b><small class="muted">&nbsp;${fmtB(s.trash)}</small></span>${s.trash ? '<button class="btn sm ghost" data-e="1">Leeren</button>' : '<span class="muted small">leer</span>'}</div>`
        const e = root.querySelector('[data-e]'); if (e) e.onclick = async () => { if (await dialog({ title: 'Papierkorb endgültig leeren?', text: `${fmtB(s.trash)} werden für immer gelöscht. Das kann man nicht rückgängig machen.`, ok: 'Endgültig leeren', danger: true })) { await sys('sys:emptyTrash'); toast('Papierkorb geleert'); e.parentElement.querySelector('small').textContent = ' 0 B'; e.remove() } }
      })()
      return {}
    } },

  // ================= Apps =================
  apps: { title: 'Apps', icon: 'grid', w: 980, h: 660,
    mount (root, arg) {
      root.innerHTML = `<div class="tabs"><button data-t="inst">${icon('grid', 15)}Installiert</button><button data-t="run">${icon('cpu', 15)}Läuft gerade</button><button data-t="store">${icon('bag', 15)}App-Laden</button><button data-t="recommended">${icon('star', 15)}Empfohlen</button><button data-t="games">${icon('game', 15)}Spiele</button></div><section class="pane solo"></section>`
      const pane = root.querySelector('.pane'); let cur = arg || 'inst', timer = null, test = false
      sys('sys:info').then(i => test = i.test)
      const go = t => { cur = t; clearInterval(timer); root.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); T[t]() }
      root.querySelectorAll('.tabs button').forEach(b => b.onclick = () => go(b.dataset.t))
      const T = {
        async inst () {
          const all = await window.os.apps()
          pane.innerHTML = `<div class="row" style="margin-bottom:14px"><input class="field" placeholder="${all.length} Apps durchsuchen" data-q="1"></div><div class="agrid"></div>`
          const grid = pane.querySelector('.agrid')
          const draw = q => {
            grid.innerHTML = all.filter(a => !q || a.name.toLowerCase().includes(q)).map(a => `<div class="ac" data-id="${escH(a.id)}">${appLogo(a.name, 'big')}<span class="an2">${escH(a.name)}</span>${test ? '' : `<button class="ico mini" title="Deinstallieren">${icon('trash', 13)}</button>`}</div>`).join('')
            grid.querySelectorAll('.ac').forEach(el => {
              el.onclick = e => { if (e.target.closest('button')) return; window.os.openApp(el.dataset.id); toast(el.querySelector('.an2').textContent + ' startet') }
              const b = el.querySelector('button'); if (b) b.onclick = async () => { if (await dialog({ title: el.querySelector('.an2').textContent + ' deinstallieren?', text: 'Es öffnet sich ein Fenster. Dort bestätigst du noch einmal selbst.', ok: 'Weiter', danger: true })) { const ok = await sys('sys:uninstall', el.dataset.id); if (!ok) toast('Diese App lässt sich hier nicht deinstallieren') } }
            })
            const io = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; io.unobserve(en.target); const s = en.target.querySelector('.lg'); if (!isWinApp(en.target.querySelector('.an2').textContent, en.target.dataset.id)) iconFor(en.target.dataset.id).then(src => { if (src) { s.innerHTML = `<img src="${src}">`; s.classList.add('orig') } }) }))
            grid.querySelectorAll('.ac').forEach(el => io.observe(el))
          }
          pane.querySelector('[data-q]').oninput = e => draw(e.target.value.toLowerCase()); draw('')
        },
        async run () {
          const draw = async () => {
            if (cur !== 'run' || !root.isConnected) return
            const ps = await sys('sys:procs'), tot = ps.reduce((s, p) => s + p.mem, 0)
            pane.innerHTML = `<p class="muted" style="margin-bottom:10px">Programme, die gerade laufen, nach Speicher sortiert. Aktualisiert sich alle 3 Sekunden.</p>
              <div class="ptable"><div class="pr ph"><span>Programm</span><span>Prozessor</span><span>Speicher</span><span></span></div>${ps.map(p => `<div class="pr"><span><b>${escH(p.name)}</b>${p.pids.length > 1 ? `<small class="muted"> · ${p.pids.length}×</small>` : ''}</span><span class="muted">${p.cpu == null ? '–' : p.cpu.toFixed(1).replace('.', ',') + ' %'}</span><span><span class="mbar"><i style="width:${Math.min(100, p.mem / ps[0].mem * 100)}%"></i></span>${fmtB(p.mem)}</span><span><button class="btn sm ghost" data-k="${p.pids.join(',')}" data-n="${escH(p.name)}">Beenden</button></span></div>`).join('')}</div>
              <p class="muted small" style="margin-top:10px">Zusammen ${fmtB(tot)}.</p>`
            pane.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => {
              clearInterval(timer)
              if (await dialog({ title: `„${b.dataset.n}“ beenden?`, text: 'Nicht gespeicherte Sachen in diesem Programm gehen verloren.', ok: 'Beenden', danger: true })) { const r = await sys('sys:kill', b.dataset.k.split(',').map(Number)); toast(r.ok ? 'Beendet' : 'Ließ sich nicht beenden') }
              draw(); timer = setInterval(draw, 3000)
            })
          }
          pane.innerHTML = '<div class="think" style="height:200px"><span class="orb" style="width:22px;height:22px"></span>Lädt …</div>'
          await draw(); timer = setInterval(draw, 3000)
        },
        async recommended () {
          // Die wichtigsten Apps fuer den Alltag, je ein Klick (Flathub, Bestaetigung im Fenster)
          const R = [
            ['Musik und Video', [['com.spotify.Client', 'Spotify', 'Musik und Podcasts.'], ['org.videolan.VLC', 'VLC', 'Spielt jedes Video und jede Musikdatei.']]],
            ['Chatten', [['com.discordapp.Discord', 'Discord', 'Sprach- und Text-Chat mit Freunden.'], ['org.telegram.desktop', 'Telegram', 'Nachrichten am PC.'], ['org.signal.Signal', 'Signal', 'Sicher chatten, braucht Signal auf dem Handy.']]],
            ['Arbeiten', [['org.libreoffice.LibreOffice', 'LibreOffice', 'Word, Excel und PowerPoint öffnen und schreiben.'], ['com.visualstudio.code', 'VS Code', 'Programmieren.'], ['us.zoom.Zoom', 'Zoom', 'Videokonferenzen mit Kunden.']]],
            ['Kreativ', [['org.gimp.GIMP', 'GIMP', 'Bilder bearbeiten.'], ['com.obsproject.Studio', 'OBS Studio', 'Bildschirm aufnehmen und streamen.'], ['org.kde.kdenlive', 'Kdenlive', 'Videos schneiden (statt CapCut).'], ['org.blender.Blender', 'Blender', '3D-Modelle.']]]]
          const r = test ? null : await sys('sys:games').catch(() => null), have = new Set((r && r.installed) || [])
          pane.innerHTML = `<h2 class="ph2">Empfohlen</h2><p class="muted" style="margin:-6px 0 14px">Die wichtigsten Apps für jeden Tag. Ein Klick installiert, im Fenster bestätigst du.</p>` + (test ? testNote : '') +
            R.map(([g, list]) => `<h4 class="h4">${g}</h4><div class="feat">${list.map(([id, n, d]) => `<div class="li">${appLogo(n)}<div><b>${n}</b><small>${d}</small></div>${have.has(id) ? '<span class="muted small">Installiert</span>' : `<button class="btn sm" data-i="${id}" ${test ? 'disabled' : ''}>Installieren</button>`}</div>`).join('')}</div>`).join('')
          pane.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { await sys('sys:storeInstall', b.dataset.i); b.textContent = 'Fenster offen …'; b.disabled = true; startApps = null })
        },
        async games () {
          // Spiele auf D.I.R.K.: Launcher aus Flathub, ein Klick installiert (Bestaetigung im Fenster)
          const G = [
            ['com.valvesoftware.Steam', 'Steam', 'Steam-Spiele. Viele Windows-Spiele laufen über Proton direkt mit.'],
            ['com.mojang.Minecraft', 'Minecraft', 'Minecraft Java Edition mit dem Launcher von Mojang.'],
            ['org.prismlauncher.PrismLauncher', 'Prism Launcher', 'Minecraft mit Mods und mehreren Versionen.'],
            ['io.mrarm.mcpelauncher', 'Minecraft Bedrock', 'Die Bedrock-Version (wie auf Handy und Konsole). Braucht Minecraft gekauft im Google Play Store.'],
            ['com.heroicgameslauncher.hgl', 'Heroic', 'Epic Games, GOG und Amazon. Holt bei Ubisoft-Spielen Ubisoft Connect dazu.'],
            ['net.lutris.Lutris', 'Lutris', 'Ubisoft Connect, EA App, Battle.net und viele andere.']]
          const r = test ? null : await sys('sys:games'), have = new Set((r && r.installed) || [])
          pane.innerHTML = `<h2 class="ph2">Spiele</h2><p class="muted" style="margin:-6px 0 14px">Ein Klick installiert. Spiele mit strengem Anti-Cheat (zum Beispiel Fortnite oder Valorant) laufen auf Linux leider nicht.</p>` + (test ? testNote : '') +
            (r && r.nvidia && !r.nvidiaDriver ? `<div class="card2" style="margin-bottom:14px"><b>NVIDIA-Grafikkarte gefunden</b><p class="muted" style="margin:4px 0 10px">Für flüssige Spiele braucht sie ihren Treiber. Danach einmal neu starten.</p><button class="btn" data-gpu="1">Grafiktreiber installieren</button></div>` : '') +
            `<div class="list"><div class="li">${appLogo('Xbox')}<div><b>Xbox Cloud Gaming</b><small>Microsoft-Spiele aus dem Game Pass im Browser streamen. Braucht Game Pass Ultimate.</small></div><button class="btn sm" data-x="1">Öffnen</button></div>${G.map(([id, n, d]) => `<div class="li">${appLogo(n)}<div><b>${n}</b><small>${d}</small></div>${have.has(id) ? '<span class="muted small">Installiert</span>' : `<button class="btn sm" data-i="${id}" ${test ? 'disabled' : ''}>Installieren</button>`}</div>`).join('')}</div>`
          pane.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { await sys('sys:storeInstall', b.dataset.i); b.textContent = 'Fenster offen …'; b.disabled = true })
          pane.querySelector('[data-x]').onclick = () => { sys('sys:xcloud'); toast('Xbox Cloud Gaming öffnet sich') }
          const gb = pane.querySelector('[data-gpu]'); if (gb) gb.onclick = async () => { if (await dialog({ title: 'Grafiktreiber installieren?', text: 'Es öffnet sich ein Fenster. Dort tippst du dein Passwort selbst ein. Danach den PC neu starten.', ok: 'Weiter' })) { await sys('sys:gpuDriver'); gb.textContent = 'Fenster offen …'; gb.disabled = true } }
        },
        async store () {
          if (test) { pane.innerHTML = '<h2 class="ph2">App-Laden</h2>' + testNote + '<p class="muted">Auf D.I.R.K. findest du hier tausende kostenlose Apps aus Flathub, zum Beispiel Blender, GIMP, VLC, Discord, Spotify, Steam und Visual Studio Code.</p>'; return }
          pane.innerHTML = `<h2 class="ph2">App-Laden</h2><p class="muted" style="margin:-6px 0 14px">Kostenlose Apps aus Flathub. Installieren bestätigst du im Fenster, das sich öffnet.</p>
            <div class="row"><input class="field" placeholder="z. B. Blender, GIMP, VLC, Discord" data-q="1"><button class="btn" data-s="1">${icon('search', 15)} Suchen</button></div><div class="list sres" style="margin-top:14px"></div>`
          const q = pane.querySelector('[data-q]'), res = pane.querySelector('.sres')
          const find = async () => {
            res.innerHTML = '<div class="think" style="height:120px"><span class="orb" style="width:20px;height:20px"></span>Suche …</div>'
            const r = await sys('sys:store', q.value)
            res.innerHTML = r.error ? `<p class="err">${escH(r.error)}</p>` : (r.apps || []).map(a => `<div class="li">${appLogo(a.name)}<div><b>${escH(a.name)}</b><small>${escH(a.desc || '')}</small></div><button class="btn sm" data-i="${escH(a.id)}">Installieren</button></div>`).join('') || '<div class="muted">Nichts gefunden.</div>'
            res.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { await sys('sys:storeInstall', b.dataset.i); b.textContent = 'Fenster offen …'; startApps = null })
          }
          pane.querySelector('[data-s]').onclick = find; q.onkeydown = e => { if (e.key === 'Enter') find() }; q.focus()
        }
      }
      go(cur)
      return { go, stop: () => clearInterval(timer) }
    } }
}
let clip = null
function sw (k, on, ro) { return `<button class="tog ${on ? 'on' : ''}" data-sw="${k}" ${ro ? 'disabled' : ''}><i></i></button>` }
