// Wo dirkctl und D.I.R.K. sich treffen (ohne Electron, damit dirkctl auch mit normalem Node laeuft)
const os = require('os'), path = require('path')
exports.SOCK = process.platform === 'win32'
  ? String.raw`\\.\pipe\dirk-ctl-` +os.userInfo().username.replace(/[^\w-]/g, '')
  : path.join(process.env.XDG_RUNTIME_DIR || os.tmpdir(), 'dirk-ctl.sock')
