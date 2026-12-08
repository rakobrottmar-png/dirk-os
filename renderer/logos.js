// D.I.R.K. 1.3: einheitliche App-Symbole im D.I.R.K.-Stil (Linien-Symbol auf getoenter Kachel, keine fremden Logos)
Object.assign(P, {
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  game: '<path d="M6 8h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L15 13H9l-1.6 1.8A3 3 0 0 1 2 13v-1a4 4 0 0 1 4-4z"/><path d="M7 10.5v3M5.5 12h3"/><circle cx="16" cy="11" r=".8"/><circle cx="18" cy="13" r=".8"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  slides: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8M8 9h5M8 12h8"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'
})
// Welche Linie zu welcher App passt (Reihenfolge zaehlt: das erste Passende gewinnt)
const LOGO_RULES = [
  [/blick/, 'eye', 0], [/claude/, 'spark', 0], [/d\.?i\.?r\.?k/, 'mark', 0],
  [/obsidian|vault|notiz|notes|sticky|onenote|joplin/, 'vault', 4],
  [/firefox|chrome|chromium|edge|opera|brave|browser|vivaldi|safari/, 'globe', 1],
  [/mail|thunderbird|spark|outlook|evolution/, 'mail', 1],
  [/discord|teams|whatsapp|telegram|signal|zoom|skype|slack|chat|element/, 'chat', 3],
  [/steam|epic|fortnite|minecraft|prism|xbox|mcpelauncher|game|spiel|lutris|heroic|xbox|battle\.net|riot|roblox/, 'game', 6],
  [/blender|3d|cad|freecad|fusion|sketchup/, 'cube', 0],
  [/terminal|powershell|cmd|command prompt|eingabeaufforderung|konsole|xterm|bash|wsl/, 'term', 7],
  [/visual studio|vs ?code|code|idea|pycharm|android studio|xcode|sublime|notepad\+\+|git|arduino|python|node|cross tool|native tools|developer/, 'code', 3],
  [/word|writer|docs|textedit|libreoffice$|pdf|acrobat|reader/, 'note', 1],
  [/excel|calc|sheet|tabelle/, 'table', 2],
  [/powerpoint|impress|slides|präsentation|praesentation/, 'slides', 0],
  [/access|publisher|base/, 'book', 5],
  [/spotify|music|musik|audacity|rhythmbox|itunes|audio|sound/, 'music', 2],
  [/vlc|video|player|media|capcut|obs|kdenlive|davinci|shotcut|premiere|handbrake|netflix|youtube/, 'video', 6],
  [/camera|kamera|webcam|agent dvr|cheese|ip ?cam|dvr|nvr/, 'camera', 5],
  [/gimp|paint|photo|foto|bild|krita|inkscape|figma|canva|lightroom|snip|screenshot/, 'image', 4],
  [/explorer|dateien|files|nautilus|thunar|dolphin|finder/, 'folder', 0],
  [/defender|antivirus|security|sicherheit|firewall|bitwarden|keepass|password/, 'shield', 2],
  [/phone|handy|iphone|itunes|link to windows|kde connect|iloader|altstore/, 'phone', 3],
  [/onedrive|dropbox|drive|cloud|nextcloud/, 'cloud', 1],
  [/update|recovery|backup|sicherung/, 'refresh', 7],
  [/settings|einstellungen|computer manag|event viewer|ereignisanzeige|dfrgui|defrag|documentation|component|odbc|iscsi|control|systemsteuerung|admin|registry|config|manager|monitor|information|scheduler|services|dienste|tools|regedit|task|run|ausführen|voice|access|steps|support|remote|performance|resource|disk|cleanup|character|magnifier/, 'gear', 7],
  [/clock|uhr|alarm|wecker|timer/, 'clock', 4], [/calc|rechner/, 'table', 2], [/weather|wetter/, 'sun', 4], [/map|karte/, 'globe', 2]
]
const LOGO_COLORS = ['var(--accent)', '#4a7fc1', '#3d8a5a', '#8a63c9', '#c9a227', '#5f8f9a', '#b85c7a', '#6b6a64']
function appLogo (name, cls = '') {
  const n = String(name || '').toLowerCase()
  const r = LOGO_RULES.find(([re]) => re.test(n))
  let col = r ? r[2] : [...n].reduce((s, c) => s + c.charCodeAt(0), 0) % LOGO_COLORS.length
  const inner = !r ? `<b>${escH((name || '?').trim()[0].toUpperCase())}</b>` : r[1] === 'mark' ? MARK : icon(r[1], 22)
  return `<span class="lg ${cls}" style="--c:${LOGO_COLORS[col]}">${inner}</span>`
}
// Nur Programme von Windows/Microsoft bekommen das D.I.R.K.-Symbol, alle anderen behalten ihr echtes Logo
const WIN_NAMES = /windows|microsoft|powershell|command prompt|eingabeaufforderung|control panel|systemsteuerung|task ?manager|registry|regedit|event viewer|ereignisanzeige|^services$|^dienste$|computer ?manag|computerverwaltung|disk cleanup|datentr|character map|zeichentabelle|administrative|component services|komponentendienste|odbc|iscsi|recoverydrive|wiederherstellungslaufwerk|resource monitor|ressourcenmonitor|performance monitor|leistungs|system ?configuration|systemkonfiguration|system ?information|systeminformationen|task ?scheduler|aufgabenplanung|steps recorder|^run$|^ausführen$|voice ?access|sprachzugriff|narrator|sprachausgabe|magnifier|bildschirmlupe|on-screen|bildschirmtastatur|snipping|^paint$|^notepad$|^editor$|wordpad|^word$|^excel$|^powerpoint$|^outlook|^onenote|^access$|^publisher$|^teams|^edge$|onedrive|defender|quick assist|remotehilfe|remote desktop|remotedesktop|math input|xps|fax|print management|druckverwaltung|memory diagnostic|speicherdiagnose|dfrgui|defrag|debuggable|developer command|developer powershell|cross tools|native tools|reference documentation|^documentation$|^support$|control center|local security|lokale sicherheit|^media player$|^photos$|^fotos$|^camera$|^kamera$|^calculator$|^rechner$|^clock$|^uhr$|sticky notes|kurznotizen|^settings$|^einstellungen$/i
const WIN_DIRS = /[\\/](Windows Tools|Administrative Tools|Accessories|Zubehör|System Tools|Systemprogramme|Windows PowerShell|Windows-Verwaltungsprogramme|Microsoft Office Tools|Visual Studio[^\\/]*)[\\/]/i
// Spiele von Microsoft (Minecraft, Xbox, Solitaire ...) sind keine Windows-Werkzeuge: sie behalten ihr echtes Logo und laufen ganz normal
const MS_GAMES = /minecraft|xbox|solitaire|forza|halo|age of empires|flight simulator|game ?pass/i
const isWinApp = (name, id) => !MS_GAMES.test(String(name || '')) && (WIN_NAMES.test(String(name || '').trim()) || WIN_DIRS.test(String(id || '')))
