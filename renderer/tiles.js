// D.I.R.K. 1.8: bunte App-Kacheln mit gefuellten Zeichen (statt duenner Linien-Symbole)
// Jede Kachel: Farbverlauf + weisses Zeichen. "var(--tc)" ist die Kachelfarbe (fuer Loecher im Zeichen).

// Claude bekommt das D.I.R.K.-Zeichen statt eines Funkel-Sterns (ueberall, wo icon('spark') steht)
// Masken einmal global (nicht in versteckten Menues, sonst verschwinden die Zeichen)
document.body.insertAdjacentHTML('afterbegin', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><mask id="dmk" maskContentUnits="userSpaceOnUse" style="mask-type:alpha"><image href="img/mark.png" x="1" y="1" width="22" height="22"/></mask><mask id="dmk2" maskContentUnits="userSpaceOnUse" style="mask-type:alpha"><image href="img/mark.png" x="2.5" y="2.5" width="19" height="19"/></mask></defs></svg>')
P.spark = '<rect width="24" height="24" fill="currentColor" stroke="none" mask="url(#dmk)"/>'

P.pin = '<path d="M9 3h6l-1 6 3 3v2h-4v6l-1 1-1-1v-6H6v-2l3-3z"/>'
const G = {
  folder: '<path d="M2.5 6.2c0-.9.7-1.7 1.7-1.7h5.1l2.1 2.2h8.4c.9 0 1.7.8 1.7 1.7v9.4c0 .9-.8 1.7-1.7 1.7H4.2c-1 0-1.7-.8-1.7-1.7z"/><path d="M2.5 9.5h19v.9h-19z" fill="var(--tc)" opacity=".25"/>',
  gear: '<g>' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="10.3" y="1.8" width="3.4" height="5" rx="1" transform="rotate(${a} 12 12)"/>`).join('') + '</g><circle cx="12" cy="12" r="6.8"/><circle cx="12" cy="12" r="2.6" fill="var(--tc)"/>',
  disk: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><rect x="5.5" y="11" width="9" height="2" rx="1" fill="var(--tc)"/><circle cx="17.5" cy="12" r="1.6" fill="var(--tc)"/>',
  apps: '<rect x="3" y="3" width="8" height="8" rx="2.4"/><rect x="13" y="3" width="8" height="8" rx="2.4"/><rect x="3" y="13" width="8" height="8" rx="2.4"/><rect x="13" y="13" width="8" height="8" rx="4"/>',
  down: '<path d="M10.4 3.2h3.2v7.6h3.6L12 16.6 6.8 10.8h3.6z"/><rect x="4" y="18" width="16" height="2.8" rx="1.4"/>',
  scissors: '<circle cx="6.5" cy="6.5" r="3.4"/><circle cx="6.5" cy="17.5" r="3.4"/><circle cx="6.5" cy="6.5" r="1.4" fill="var(--tc)"/><circle cx="6.5" cy="17.5" r="1.4" fill="var(--tc)"/><path d="M8.6 8.4L21 19.6l-1.9.9-11.6-10zM8.6 15.6L21 4.4l-1.9-.9-11.6 10z"/>',
  cast: '<rect x="2.5" y="3.5" width="19" height="13" rx="2.2"/><rect x="8" y="18.3" width="8" height="2.4" rx="1.2"/><path d="M12 6.5l3.6 3.8h-2.3v3.4h-2.6v-3.4H8.4z" fill="var(--tc)"/>',
  wifi: '<path d="M12 19.5l-3-3.4a4.4 4.4 0 016 0z"/><path d="M5.7 12.8a9 9 0 0112.6 0l-1.9 2.1a6.2 6.2 0 00-8.8 0z"/><path d="M2.3 9a13.8 13.8 0 0119.4 0l-1.9 2.1a11 11 0 00-15.6 0z"/>',
  bt: '<path d="M11 2.5l6.5 5-4.8 4.5 4.8 4.5-6.5 5V14l-3.9 3.6-1.5-1.6 4.9-4-4.9-4 1.5-1.6L11 10zm2.1 4.4v3l1.6-1.5zm0 7.2v3l1.6-1.5z"/>',
  sound: '<path d="M3.5 9h3.8l4.7-4.2v14.4L7.3 15H3.5z"/><path d="M15 8.6a4.6 4.6 0 010 6.8l-1.3-1.4a2.7 2.7 0 000-4z"/><path d="M17.6 5.6a8.8 8.8 0 010 12.8l-1.3-1.4a6.9 6.9 0 000-10z"/>',
  monitor: '<rect x="2.5" y="3.5" width="19" height="13" rx="2.2"/><rect x="8" y="18.3" width="8" height="2.4" rx="1.2"/>',
  brush: '<path d="M14.5 3.5l6 6-7.3 7.3-6-6z"/><path d="M6.2 12l5.8 5.8c-.6 2.4-2.6 3.7-5.6 3.7H3c0-3.2 1-5.4 3.2-9.5z"/>',
  sliders: '<rect x="3" y="5" width="18" height="2.6" rx="1.3"/><rect x="3" y="10.7" width="18" height="2.6" rx="1.3"/><rect x="3" y="16.4" width="18" height="2.6" rx="1.3"/><circle cx="15" cy="6.3" r="2.8"/><circle cx="8.5" cy="12" r="2.8"/><circle cx="17" cy="17.7" r="2.8"/>',
  clock: '<circle cx="12" cy="12" r="9.3"/><path d="M11 6.5h2v5.1l3.4 2-1 1.7-4.4-2.6z" fill="var(--tc)"/>',
  user: '<circle cx="12" cy="8" r="4.3"/><path d="M3.8 20.5c.6-4.2 4-6.6 8.2-6.6s7.6 2.4 8.2 6.6z"/>',
  shield: '<path d="M12 2.5l8.3 3.1v6.1c0 4.7-3.4 8.7-8.3 9.8-4.9-1.1-8.3-5.1-8.3-9.8V5.6z"/><path d="M10.6 15.4L7.4 12.2l1.5-1.5 1.7 1.7 4.5-4.5 1.5 1.5z" fill="var(--tc)"/>',
  lock: '<rect x="4.5" y="10" width="15" height="11" rx="2.4"/><path d="M7.5 10V7.6a4.5 4.5 0 019 0V10h-2.4V7.6a2.1 2.1 0 00-4.2 0V10z"/><rect x="11" y="13.5" width="2" height="4" rx="1" fill="var(--tc)"/>',
  refresh: '<path d="M12 3.5a8.5 8.5 0 018.4 7h-2.7a5.9 5.9 0 00-10.6-2.3L9.5 10H3.6V4.1l1.6 1.6A8.5 8.5 0 0112 3.5zM3.6 13.5h2.7a5.9 5.9 0 0010.6 2.3L14.5 14h5.9v5.9l-1.6-1.6A8.5 8.5 0 013.6 13.5z"/>',
  info: '<circle cx="12" cy="12" r="9.3"/><rect x="10.8" y="10.4" width="2.4" height="7" rx="1.2" fill="var(--tc)"/><circle cx="12" cy="7.6" r="1.5" fill="var(--tc)"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2.4"/><rect x="9" y="9" width="6" height="6" rx="1" fill="var(--tc)"/>' + [7, 12, 17].map(v => `<rect x="${v - .8}" y="1.8" width="1.6" height="3"/><rect x="${v - .8}" y="19.2" width="1.6" height="3"/><rect x="1.8" y="${v - .8}" width="3" height="1.6"/><rect x="19.2" y="${v - .8}" width="3" height="1.6"/>`).join(''),
  claude: '<rect width="24" height="24" mask="url(#dmk2)"/>',
  globe: '<circle cx="12" cy="12" r="9.3"/><path d="M3.6 11h16.8v2H3.6z" fill="var(--tc)"/><path d="M11 3.2h2c2.3 2.6 3.3 5.6 3.3 8.8s-1 6.2-3.3 8.8h-2c2.1-2.6 3.1-5.6 3.1-8.8S13.1 5.8 11 3.2z" fill="var(--tc)"/><path d="M13 3.2h-2c-2.3 2.6-3.3 5.6-3.3 8.8s1 6.2 3.3 8.8h2c-2.1-2.6-3.1-5.6-3.1-8.8S10.9 5.8 13 3.2z" fill="var(--tc)"/>'
}
// Kachelfarben wie bei Handy und PC: kraeftig, aber nicht grell
// Kachelfarben wie bei Apple, aber auf Schwarz: jedes Zeichen leuchtet in seiner Farbe
const TILE = {
  files: ['#4aa3ff', 'folder'], settings: ['#c7ccd4', 'gear'], storage: ['#9aa7b8', 'disk'], apps: ['#a78bfa', 'apps'],
  downloads: ['#34d399', 'down'], snip: ['#ff6b5e', 'scissors'], share: ['#22d3ee', 'cast'], claude: ['#ff8a5c', 'claude'],
  folder: ['#4aa3ff', 'folder'], globe: ['#60a5fa', 'globe'],
  // Bereiche der Einstellungen
  info: ['#c7ccd4', 'cpu'], wifi: ['#4aa3ff', 'wifi'], bt: ['#5b8cff', 'bt'], sound: ['#ff5c8a', 'sound'], display: ['#60a5fa', 'monitor'],
  design: ['#c084fc', 'brush'], custom: ['#2dd4bf', 'sliders'], clock: ['#fbbf24', 'clock'], account: ['#c7ccd4', 'user'],
  backup: ['#34d399', 'shield'], privacy: ['#94a3b8', 'lock'], update: ['#60a5fa', 'refresh'], about: ['#c7ccd4', 'info']
}
// Farbverlauf je Farbe einmal global anlegen (oben heller, unten kraeftig)
const lighter = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * f).toString(16).padStart(2, '0')).join('')
const TILE_COLORS = [...new Set(Object.values(TILE).map(t => t[0]))]
document.querySelector('svg[aria-hidden] defs').insertAdjacentHTML('beforeend', TILE_COLORS.map(c =>
  `<linearGradient id="tg${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighter(c, .45)}"/><stop offset="1" stop-color="${c}"/></linearGradient>`).join(''))
function appTile (k, size = 22) {
  const t = TILE[k] || ['#a78bfa', 'apps'], g = G[t[1]] || G[k] || G.apps
  return `<span class="tl" style="width:${size}px;height:${size}px;--gc2:${t[0]}"><svg viewBox="0 0 24 24" fill="url(#tg${t[0].slice(1)})">${g}</svg></span>`
}
