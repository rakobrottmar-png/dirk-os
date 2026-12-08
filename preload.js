const { contextBridge, ipcRenderer } = require('electron')
const call = (c, ...a) => ipcRenderer.invoke(c, ...a)
contextBridge.exposeInMainWorld('os', {
  cfg: () => call('cfg'), setCfg: p => call('cfg:set', p),
  tasks: () => call('tasks'), done: t => call('task:done', t),
  search: q => call('search', q), stats: () => call('stats'), note: n => call('note', n), power: w => call('power', w),
  ask: t => ipcRenderer.send('ask', t), stop: () => call('stop'), fresh: () => call('new'), login: () => call('login'), open: u => call('open', u),
  quick: p => call('quick', p), apps: () => call('apps'), openApp: id => call('app:open', id), appIcon: id => call('app:icon', id), weather: () => call('weather'),
  sys: (ch, ...a) => /^(sys|fs):[a-zA-Z]+$/.test(ch) ? call(ch, ...a) : Promise.reject(new Error('nicht erlaubt')),
  onClaude: f => ipcRenderer.on('claude', (e, m) => f(m)),
  onCtl: f => ipcRenderer.on('ctl', (e, m) => f(m))
})
