// Kleiner Markdown-Leser fuer Claudes Antworten
function md (src) {
  const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const inline = s => e(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>').replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (m, a, b, c) => `<a data-note="${a}">${c || a}</a>`)
  const out = []; let list = null, code = null, table = null
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.join('')}</${list.t}>`); list = null } if (table) { out.push('<table>' + table.join('') + '</table>'); table = null } }
  for (const l of src.split('\n')) {
    if (code !== null) { if (l.startsWith('```')) { out.push('<pre>' + e(code) + '</pre>'); code = null } else code += l + '\n'; continue }
    if (l.startsWith('```')) { flush(); code = ''; continue }
    let m
    if ((m = l.match(/^\s*[-*] (.*)/))) { if (!list || list.t !== 'ul') { flush(); list = { t: 'ul', items: [] } } list.items.push('<li>' + inline(m[1].replace(/^\[[ x]\] /, '')) + '</li>'); continue }
    if ((m = l.match(/^\s*\d+\. (.*)/))) { if (!list || list.t !== 'ol') { flush(); list = { t: 'ol', items: [] } } list.items.push('<li>' + inline(m[1]) + '</li>'); continue }
    if (/^\|.*\|$/.test(l.trim())) { if (/^\|[\s:|-]+\|$/.test(l.trim())) continue; if (!table) { flush(); table = [] } const cells = l.trim().slice(1, -1).split('|'); const tg = table.length ? 'td' : 'th'; table.push('<tr>' + cells.map(c => `<${tg}>${inline(c.trim())}</${tg}>`).join('') + '</tr>'); continue }
    flush()
    if ((m = l.match(/^> \[!(\w+)\]\s*(.*)/))) { out.push(`<div class="call ${m[1].toLowerCase()}">${inline(m[2])}</div>`); continue }
    if ((m = l.match(/^>\s?(.*)/))) { out.push(`<div class="call">${inline(m[1])}</div>`); continue }
    if ((m = l.match(/^(#{1,4}) (.*)/))) { out.push(`<h${m[1].length + 2}>${inline(m[2])}</h${m[1].length + 2}>`); continue }
    if (l.trim()) out.push('<p>' + inline(l) + '</p>')
  }
  flush(); if (code !== null) out.push('<pre>' + e(code) + '</pre>')
  return out.join('').replace(/<\/div><div class="call">/g, '<br>')
}
