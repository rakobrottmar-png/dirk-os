#!/usr/bin/env node
// dirkctl: schickt einen Befehl an das laufende D.I.R.K. und zeigt die Antwort. Hilfe: dirkctl hilfe
const net = require('net')
const { SOCK } = require('../ctl-path')
const args = process.argv.slice(2)
const c = net.connect(SOCK, () => c.write(JSON.stringify(args.length ? args : ['hilfe']) + '\n'))
let out = ''
c.on('data', d => out += d)
c.on('end', () => { process.stdout.write(out); process.exit(/^(Hat nicht geklappt|Unbekannter Befehl|Fehler)/.test(out) ? 1 : 0) })
c.on('error', () => { console.error('D.I.R.K. laeuft gerade nicht (kein Steuer-Kanal gefunden).'); process.exit(2) })
setTimeout(() => { console.error('Keine Antwort von D.I.R.K. (Zeit abgelaufen).'); process.exit(3) }, 60000).unref()
