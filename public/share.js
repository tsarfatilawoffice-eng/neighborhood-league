/* קובץ שנוצר אוטומטית מ-src/domain/commentary/share.js באמצעות scripts/build.js. אין לערוך כאן. */
/* ShareFormatter: כתבה שמורה לטקסט לוואטסאפ ולשורות לתמונה. עובד רק על הטקסט שנשמר, בלי גישה לדירוגים. */
(function (root) {
  'use strict';
  var DOT = { 'אדומים': '🔴', 'כחולים': '🔵', 'ירוקים': '🟢', 'צהובים': '🟡', 'לבנים': '⚪', 'כתומים': '🟠' };
  function one(b, k) { var x = b.filter(function (y) { return y.k === k; })[0]; return x ? x.text : ''; }
  // sections: [{kind:'title'|'text'|'team', text, color, lines}]. mode לכתבת סיכום: 'pro' או 'hum'
  function sections(a, mode) {
    var B = a.blocks.filter(function (b) { return b.text; }), out = [];
    if (a.type === 'pre') {
      out.push({ kind: 'title', text: one(B, 'title') }); if (one(B, 'intro')) out.push({ kind: 'text', text: one(B, 'intro') });
      var seen = []; B.forEach(function (b) { if (b.color && seen.indexOf(b.color) < 0) seen.push(b.color); });
      seen.forEach(function (c) { var t = B.filter(function (b) { return b.color === c; }), g = function (k) { return t.filter(function (b) { return b.k === k; }).map(function (b) { return b.text; }); }; out.push({ kind: 'team', color: c, pids: t.filter(function (b) { return b.pid; }).map(function (b) { return b.pid; }), title: g('teamtitle').join(' '), challenge: g('challenge').join(' '), close: g('teamclose').join(' '), pro: g('teampro').join(' '), hum: g('teamhum').join(' '), players: g('player'), combos: g('combo'), facts: g('fact') }); });
      out.push({ kind: 'text', text: [one(B, 'balance'), one(B, 'balhum')].filter(Boolean).join(' ') }); if (one(B, 'close')) out.push({ kind: 'text', text: one(B, 'close') });
      return out;
    }
    var grp = null;
    B.filter(function (b) { return b.s === (mode || 'hum'); }).forEach(function (b) {
      if (b.k === 'title') { out.push({ kind: 'title', text: b.text }); return; }
      if (b.group) { if (!grp || grp.head !== b.group) { grp = { kind: 'list', head: b.group, lines: [] }; out.push(grp); } grp.lines.push(b.text); } else { grp = null; out.push({ kind: 'text', text: b.text }); }
    });
    return out;
  }
  // names: פונקציה ממזהה לשם
  function whatsapp(a, mode, names, url) {
    return sections(a, mode).map(function (s) {
      if (s.kind === 'title') return '📰 *' + s.text + '*';
      if (s.kind === 'list') return '*' + s.head + '*\n' + s.lines.map(function (l) { return '• ' + l; }).join('\n');
      if (s.kind === 'team') return (DOT[s.color] || '•') + ' *' + s.color + '*' + (s.title ? ' | ' + s.title : '') + '\n' + s.pids.map(names).join(', ') + '\n' + [s.pro, s.hum, s.challenge].filter(Boolean).join(' ') + '\n' + s.players.map(function (l) { return '• ' + l; }).join('\n') + (s.combos.length || s.facts.length ? '\n🤝 ' + s.combos.concat(s.facts).join(' ') : '') + (s.close ? '\n' + s.close : '');
      return s.text;
    }).join('\n\n') + (url ? '\n\nהליגה: ' + url : '');
  }
  var api = { sections: sections, whatsapp: whatsapp, DOT: DOT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShareFormatter = api;
})(typeof window !== 'undefined' ? window : {});
