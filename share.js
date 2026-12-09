// D.I.R.K. 1.7: Bildschirm im eigenen WLAN teilen (zum Zusehen, nicht zum Steuern).
// Sicherheit:
// - Laeuft nur, solange der Nutzer es eingeschaltet hat. Danach ist der Port wieder zu.
// - Nur Geraete aus dem eigenen Netz (private Adressen). Jeder Start hat einen neuen 6-stelligen Code.
// - Jedes Geraet muss der Nutzer am Bildschirm einzeln erlauben. Nach 5 falschen Codes ist Schluss.
// - Bild und Ton laufen per WebRTC direkt und verschluesselt (DTLS-SRTP), ohne fremde Server.
// - Die Zuschauer koennen nichts klicken oder tippen, sie sehen nur zu.
const http = require('http'), crypto = require('crypto'), os = require('os')

const PORT = 4781, MAX_VIEWERS = 3, MAX_TIME = 2 * 3600e3
const isLan = ip => /^(::ffff:)?(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(ip) || ip === '::1'
function lanIp () {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal && isLan(a.address)) return a.address
  return '127.0.0.1'
}
const VIEWER = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>D.I.R.K. Bildschirm</title><style>
html,body{margin:0;height:100%;background:#141413;color:#f2efe6;font:16px/1.5 system-ui,sans-serif}
.c{max-width:360px;margin:12vh auto;padding:24px;text-align:center}h1{font:400 28px Georgia,serif;margin:0 0 6px}
input{font-size:28px;letter-spacing:8px;text-align:center;width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #444;background:#222;color:#fff}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:12px;background:#d97757;color:#fff;font-size:17px}
p{color:#aaa}video{position:fixed;inset:0;width:100%;height:100%;background:#000;object-fit:contain;display:none}
</style></head><body><div class="c" id="f"><h1>D.I.R.K.</h1><p>Code eingeben, der auf dem D.I.R.K.-Bildschirm steht.</p>
<input id="code" inputmode="numeric" maxlength="6" autocomplete="off"><button id="go">Zusehen</button><p id="s"></p></div>
<video id="v" autoplay playsinline muted></video><script>
const $ = id => document.getElementById(id), s = t => $('s').textContent = t
let token = null
async function api (p, body) { const r = await fetch(p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return r.json() }
$('go').onclick = async () => {
  s('Warte, bis am D.I.R.K.-Bildschirm „Erlauben“ geklickt wird …')
  const r = await api('/api/join', { code: $('code').value.trim(), name: navigator.userAgent.slice(0, 80) }).catch(() => ({ err: 'Keine Verbindung.' }))
  if (!r.token) return s(r.err || 'Abgelehnt.')
  token = r.token; s('Verbinde …')
  const pc = new RTCPeerConnection()
  pc.ontrack = e => { $('v').srcObject = e.streams[0]; $('v').style.display = 'block'; $('f').style.display = 'none' }
  pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) { $('v').style.display = 'none'; $('f').style.display = 'block'; s('Freigabe beendet.') } }
  for (let i = 0; i < 60; i++) {
    const m = await api('/api/sig?token=' + token).catch(() => null)
    if (m && m.offer) {
      await pc.setRemoteDescription(m.offer); await pc.setLocalDescription(await pc.createAnswer())
      await new Promise(r => { if (pc.iceGatheringState === 'complete') r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 3000) })
      await api('/api/sig', { token, answer: pc.localDescription }); return
    }
    if (m && m.err) return s(m.err)
    await new Promise(r => setTimeout(r, 500))
  }
  s('Zeit abgelaufen.')
}
</script></body></html>`

module.exports = function share ({ send }) {
  let srv = null, code = null, tries = 0, timer = null
  const viewers = new Map() // token -> { id, ip, name, offer, answerSent }
  const pending = new Map() // id -> resolve
  let seq = 0
  const status = () => ({ on: !!srv, code, url: srv ? `http://${lanIp()}:${PORT}` : null, viewers: [...viewers.values()].map(v => ({ id: v.id, ip: v.ip, name: v.name })) })
  const body = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; if (b.length > 200000) req.destroy() }); req.on('end', () => { try { r(JSON.parse(b)) } catch { r({}) } }) })
  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)) }

  function start () {
    if (srv) return Promise.resolve(status())
    code = String(crypto.randomInt(0, 1e6)).padStart(6, '0'); tries = 0
    return new Promise(resolve => {
      srv = http.createServer(async (req, res) => {
        const ip = req.socket.remoteAddress || ''
        if (!isLan(ip)) { res.writeHead(403); return res.end() }
        const u = new URL(req.url, 'http://x')
        if (req.method === 'GET' && u.pathname === '/') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:", 'cache-control': 'no-store' })
          return res.end(VIEWER)
        }
        if (req.method === 'POST' && u.pathname === '/api/join') {
          const b = await body(req)
          if (String(b.code) !== code) {
            if (++tries >= 5) { send({ shareNote: 'Freigabe beendet: 5 falsche Codes von ' + ip }); stop() }
            return json(res, 403, { err: 'Falscher Code.' })
          }
          if (viewers.size >= MAX_VIEWERS) return json(res, 403, { err: 'Es schauen schon ' + MAX_VIEWERS + ' Geräte zu.' })
          const id = ++seq, name = String(b.name || '').replace(/[^\w ./();,-]/g, '').slice(0, 80)
          const ok = await new Promise(r => { pending.set(id, r); send({ shareAsk: { id, ip: ip.replace('::ffff:', ''), name } }); setTimeout(() => r(false), 60000) })
          pending.delete(id)
          if (!ok || !srv) return json(res, 403, { err: 'Am D.I.R.K.-Bildschirm wurde nicht erlaubt.' })
          const token = crypto.randomBytes(24).toString('hex')
          viewers.set(token, { id, ip: ip.replace('::ffff:', ''), name, offer: null })
          send({ shareJoin: { id } }); send({ share: status() })
          return json(res, 200, { token })
        }
        if (u.pathname === '/api/sig') {
          const b = req.method === 'POST' ? await body(req) : {}
          const v = viewers.get(req.method === 'GET' ? u.searchParams.get('token') : b.token)
          if (!v) return json(res, 403, { err: 'Freigabe beendet.' })
          if (req.method === 'GET') return json(res, 200, v.offer ? { offer: v.offer } : {})
          // Antwort des Zuschauers an D.I.R.K. weitergeben (nur Typ und SDP-Text, nichts sonst)
          if (b.answer && b.answer.type === 'answer' && typeof b.answer.sdp === 'string') send({ shareAnswer: { id: v.id, answer: { type: 'answer', sdp: b.answer.sdp } } })
          return json(res, 200, { ok: true })
        }
        res.writeHead(404); res.end()
      })
      srv.on('error', e => { send({ shareNote: 'Teilen ging nicht: ' + e.message }); srv = null; resolve(status()) })
      srv.listen(PORT, '0.0.0.0', () => resolve(status()))
      clearTimeout(timer); timer = setTimeout(() => { send({ shareNote: 'Freigabe nach 2 Stunden automatisch beendet.' }); stop() }, MAX_TIME)
    })
  }
  function stop () {
    clearTimeout(timer)
    for (const r of pending.values()) r(false); pending.clear()
    viewers.clear(); code = null
    if (srv) { srv.close(); srv.closeAllConnections && srv.closeAllConnections(); srv = null }
    send({ share: status(), shareStop: true })
    return status()
  }
  return {
    start, stop, status,
    decide: (id, ok) => { const r = pending.get(+id); if (r) r(!!ok); return true },
    offer: (id, sdp) => { for (const v of viewers.values()) if (v.id === +id) v.offer = sdp; return true },
    kick: id => { for (const [t, v] of viewers) if (v.id === +id) viewers.delete(t); send({ share: status(), shareKick: { id: +id } }); return true },
    viewers
  }
}
