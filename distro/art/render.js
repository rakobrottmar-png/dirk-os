// Rendert login.png und avatar.png fuer den Anmeldebildschirm. Starten mit: node_modules/electron/dist/electron distro/art/render.js
const { app, BrowserWindow } = require('electron')
const path = require('path'), fs = require('fs')
const OUT = path.join(__dirname, '..', 'includes', 'usr', 'share', 'dirk')
const jobs = [['login.png', '', 1920, 1080], ['avatar.png', 'avatar', 256, 256]]
if (process.env.DIRK_PREVIEW) jobs.push([process.env.DIRK_PREVIEW, 'preview', 1920, 1080])
app.commandLine.appendSwitch('force-device-scale-factor', '1')   // genau 1920x1080, egal wie der Bildschirm skaliert
app.on('window-all-closed', () => {})   // nicht beenden, wenn ein Fenster zu ist
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  for (const [name, m, w, h] of jobs) {
    const win = new BrowserWindow({ width: w, height: h, show: false, useContentSize: true, webPreferences: { offscreen: true } })
    await win.loadFile(path.join(__dirname, 'login.html'))
    if (m) await win.webContents.executeJavaScript('mode(' + JSON.stringify(m) + ')')
    await new Promise(r => setTimeout(r, 500))
    const img = (await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h })).resize({ width: w, height: h })
    fs.writeFileSync(path.isAbsolute(name) ? name : path.join(OUT, name), img.toPNG())
    win.destroy()
  }
  app.quit()
})
