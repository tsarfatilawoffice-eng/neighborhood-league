(function () {
'use strict';
var C = window.Core, PF = window.Performance, DEMO = !!window.DEMO_MODE;
var S = null, ST = null, ALL = null, KEY = null, LOGIN_ERR = ''; // ST: סטטיסטיקה של העונה הנוכחית. ALL: כל העונות
var U = { tab: 'home', sub: { games: null, stats: 'goals', admin: 'players', dev: 'all' }, modal: null, open: {}, draw: { sel: null, k: 3, res: null, colors: null, pick: null, evId: null }, rec: { evId: null }, f: { m: null, target: null, evId: null, cmpA: '', cmpB: '' }, news: { ev: null, cache: {}, edit: null, ed: {}, mode: 'hum' } };
var $ = document.getElementById('app');
var SHORT = ['כללי', 'התקפה', 'הגנה', 'כושר', 'שליטה', 'מסירות', 'טכניקה', 'קבוצתיות'];
var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
var PAL = ['#4ADE80', '#60A5FA', '#F472B6', '#FBBF24', '#A78BFA', '#34D399', '#F87171', '#22D3EE'];

/* ---------- עזרים ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fdate(d) { var p = d.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
function dname(d) { return DAYS[new Date(d + 'T12:00:00').getDay()]; }
var SKEW = 0, CDLOAD = 0; // הפרש בין שעון השרת לשעון המכשיר: הספירה לאחור והחשיפה נקבעות לפי השרת
function snow() { return Date.now() + SKEW; }
function fil(iso) { return new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
var PUBL = { draft: 'ממתינה לאישור (גלויה למנהל בלבד)', approved: 'מאושרת, טרם פורסמה', scheduled: 'מתוזמנת לפרסום', published: 'מפורסמת', cancelled: 'מבוטלת (אינה מוצגת לשחקנים)' };
function isAdmin() { return S && S.me.role === 'admin'; }
function pl(id) { return S.players.filter(function (p) { return p.id === id; })[0]; }
function pn(id) { var p = pl(id); return p ? p.name : '?'; }
function evOf(id) { return S.evenings.filter(function (e) { return e.id === id; })[0]; }
function tcol(name) { var c = C.COLORS.filter(function (x) { return x.name === name; })[0]; return c ? c.hex : '#9CAFA3'; }
function tdot(name) { var c = C.COLORS.filter(function (x) { return x.name === name; })[0]; return c ? c.dot : ''; }
function sortEv(arr, desc) { return arr.slice().sort(function (a, b) { return (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) * (desc ? -1 : 1); }); }
function nextEv() { return sortEv(S.evenings.filter(function (e) { return e.status === 'upcoming'; }))[0] || null; }
function lastPlayed() { return sortEv(S.evenings.filter(function (e) { return e.status === 'played'; }), true)[0] || null; }
function curSeason() { return C.currentSeason(S); }
function seasonEvs(n) { return C.seasonView(S, n).evenings; }
function seasonTag() { return curSeason() > 1 ? ' · עונה ' + curSeason() : ''; } // לפני מעבר העונה הראשון אין צורך בציון עונה
function recompute() { ALL = C.computeStats(S); ST = curSeason() > 1 ? C.computeStats(C.seasonView(S)) : ALL; syncPhotos(); if (S && S.serverNow) SKEW = S.serverNow - Date.now(); }
function RAW(id) { return S.official[id]; }
// R = דירוג לחישוב: מדד לא ידוע מוחלף בדירוג הכללי רק לצורך החישוב. הנתון השמור נשאר "לא ידוע"
function R(id) { var r = S.official[id] || {}, o = {}; // בלי הרשאה לדירוגים הערכים ריקים
  C.MKEYS.forEach(function (k) { o[k] = r[k] == null ? r.general : r[k]; }); return o; }
function hasR(id) { return !!S.official[id]; }
function missing(id) { var r = RAW(id); if (!r) return []; return C.MKEYS.filter(function (k) { return r[k] == null; }); }
function isPartial(id) { return missing(id).length > 0; }
function mname(k) { return C.METRICS.filter(function (m) { return m[0] === k; })[0][1]; }
function stars(v) { if (v == null) return ''; var s = ''; for (var i = 1; i <= 5; i++) s += i <= v ? '★' : i - 0.5 === v ? '<i class="hf">★</i>' : '<i>★</i>'; return '<span class="stars">' + s + '</span>'; }
function avatar(p, lg) { var n = p.name.split(' ').map(function (w) { return w[0]; }).slice(0, 2).join(''), h = 0; for (var i = 0; i < p.name.length; i++) h = (h * 31 + p.name.charCodeAt(i)) % 997; if (PHOTOS[p.id]) return '<img class="av' + (lg ? ' lg' : '') + '" alt="" src="' + PHOTOS[p.id] + '">'; return '<div class="av' + (lg ? ' lg' : '') + '" style="background:' + PAL[h % PAL.length] + '">' + esc(n) + '</div>'; }
function ic(n) {
  var P = { home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2.2.7 3.5 2.6 3.5 5.6"/>', ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/><path d="M12 3v4M16 10l4.5-1.5M14.5 14.5L17 19M9.5 14.5L7 19M8 10L3.5 8.5"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 14v4M8 21h8"/>', news: '<path d="M4 4h13v16H5a1 1 0 0 1-1-1zM17 8h3v11a1 1 0 0 1-1 1h-2M7 8h7M7 12h7M7 16h4"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>' };
  return '<svg viewBox="0 0 24 24">' + (P[n] || '') + '</svg>';
}
function jersey(c) { return '<svg viewBox="0 0 24 24" style="width:26px;height:26px"><path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z" fill="' + (c || '#0b1a12') + '" fill-opacity=".85"/></svg>'; }
function card(title, body, icon) { return '<div class="card">' + (title ? '<h2>' + (icon ? ic(icon) : '') + title + '</h2>' : '') + body + '</div>'; }
function toast(m, bad) { var t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2200); }
function copy(text) {
  var done = function () { toast('הועתק'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  function fallback() { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('לא ניתן להעתיק', true); } t.remove(); }
}
function wa(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); }
function baseUrl() { return location.origin === 'null' || location.protocol === 'file:' ? '(כתובת האתר)' : location.origin + location.pathname; }

/* ---------- תקשורת ---------- */
var Q = Promise.resolve();
function demoDb() {
  if (window._DB) return window._DB;
  try { var s = localStorage.getItem('fl_demo_db'); if (s) window._DB = JSON.parse(s); } catch (e) { }
  if (!window._DB) window._DB = C.newDb();
  return window._DB;
}
function call(method, url, body) {
  if (DEMO) { var db = demoDb(), r = C.handle(db, method, url, KEY, body); if (r.save) { try { localStorage.setItem('fl_demo_db', JSON.stringify(db)); } catch (e) { } } return Promise.resolve(r); }
  return fetch(url, { method: method, headers: { 'Content-Type': 'application/json', 'X-Key': KEY || '' }, body: body ? JSON.stringify(body) : undefined })
    .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
    .catch(function () { return { status: 0, data: { error: 'אין חיבור לשרת' } }; });
}
function load() {
  return call('GET', '/api/state').then(function (r) {
    if (r.status === 200) { if (!PEND.length) { S = r.data; recompute(); } LOGIN_ERR = ''; }
    else if (r.status === 0 && S) { /* אין חיבור: ממשיכים עם מה שיש */ }
    else { S = null; LOGIN_ERR = r.status === 401 ? 'הקוד או הקישור אינו מזוהה, בוטל, או שהשחקן אינו פעיל. יש לפנות למנהל.' : (r.data.error || 'שגיאה'); }
    render(); return r;
  });
}
/* תור פעולות רישום: כל פעולה נושאת reqId, ולכן לחיצה כפולה, רענון או חיבור שנופל לא סופרים פעמיים */
var PEND = []; try { PEND = JSON.parse(localStorage.getItem('fl_pend') || '[]'); } catch (e) { PEND = []; }
var flushing = false;
function savePend() { try { localStorage.setItem('fl_pend', JSON.stringify(PEND)); } catch (e) { } }
function rid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
function enqueue(url, body) { body.reqId = rid(); PEND.push({ url: url, body: body }); savePend(); flush(); }
function flush() {
  if (flushing || !PEND.length) return; flushing = true;
  (function next() {
    if (!PEND.length) { flushing = false; load(); return; }
    var it = PEND[0];
    call('POST', it.url, it.body).then(function (r) {
      if (r.status === 0) { flushing = false; render(); setTimeout(flush, 3000); return; } // אין חיבור: הפעולה נשארת בתור וננסה שוב עם אותו reqId
      PEND.shift(); savePend();
      if (r.status === 401) { PEND = []; savePend(); flushing = false; S = null; LOGIN_ERR = 'הקישור אינו מזוהה, בוטל, או שהשחקן אינו פעיל.'; render(); return; }
      if (r.status !== 200) toast((r.data && r.data.error) || 'שגיאה', true);
      else if (!PEND.length && r.data.state) { S = r.data.state; recompute(); }
      render(); next();
    });
  })();
}
window.addEventListener('online', flush);
function mut(method, url, body, okMsg) {
  Q = Q.then(function () { return call(method, url, body); }).then(function (r) {
    if (r.status === 200 && r.data.state) { if (!PEND.length) { S = r.data.state; recompute(); } render(); if (okMsg) toast(okMsg); return r; }
    toast((r.data && r.data.error) || 'שגיאה', true);
    return load().then(function () { return r; });
  });
  return Q;
}

/* ---------- גרפים ---------- */
function radar(series) {
  var cx = 120, cy = 112, Rr = 70, n = C.MKEYS.length, main = series[series.length - 1].vals, h = '<svg class="chart" viewBox="0 0 240 230" style="max-width:300px;margin:0 auto">';
  function pt(i, v) { var a = 2 * Math.PI * i / n; return [cx + Rr * v / 5 * Math.sin(a), cy - Rr * v / 5 * Math.cos(a)]; }
  [1, 2, 3, 4, 5].forEach(function (l) { h += '<polygon points="' + C.MKEYS.map(function (k, i) { return pt(i, l).join(','); }).join(' ') + '" fill="none" stroke="#314339" stroke-width="1"/>'; });
  for (var i = 0; i < n; i++) { var e = pt(i, 5), lp = pt(i, 6.6); h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0] + '" y2="' + e[1] + '" stroke="#314339"/><text x="' + lp[0] + '" y="' + (lp[1] + 4) + '" fill="#9CAFA3" font-size="11" text-anchor="middle">' + SHORT[i] + (main[i] == null ? ' ?' : '') + '</text>'; } // ? = מדד לא ידוע: אינו מצויר כאפס
  series.forEach(function (s) {
    var pts = s.vals.map(function (v, i) { return v == null || isNaN(v) ? null : pt(i, v).join(','); }).filter(Boolean).join(' ');
    h += '<polygon points="' + pts + '" fill="' + s.color + '" fill-opacity="' + (s.dash ? 0.05 : 0.25) + '" stroke="' + s.color + '" stroke-width="2"' + (s.dash ? ' stroke-dasharray="4 3"' : '') + '/>';
  });
  return h + '</svg>';
}
function bars(r) { return C.METRICS.map(function (m) { var v = r[m[0]]; return '<div class="barrow"><span>' + m[1] + '</span><div class="bar">' + (v == null ? '' : '<i style="width:' + (v * 20) + '%"></i>') + '</div><b>' + (v == null ? '—' : v) + '</b></div>'; }).join(''); }
function line(points, color) {
  if (points.length < 2) return '<p class="muted small">אין עדיין מספיק נתונים לגרף (נדרשות לפחות שתי נקודות).</p>';
  var W = 300, H = 110, pad = 20, ys = points.map(function (p) { return p.y; }), mn = Math.min.apply(0, ys), mx = Math.max.apply(0, ys); if (mx === mn) { mx += 1; mn -= 1; }
  var xs = function (i) { return pad + i * (W - 2 * pad) / (points.length - 1); }, yv = function (v) { return H - pad - (v - mn) / (mx - mn) * (H - 2 * pad); };
  var h = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '"><polyline fill="none" stroke="' + (color || '#4ADE80') + '" stroke-width="2.5" points="' + points.map(function (p, i) { return xs(i) + ',' + yv(p.y); }).join(' ') + '"/>';
  points.forEach(function (p, i) { h += '<circle cx="' + xs(i) + '" cy="' + yv(p.y) + '" r="4" fill="' + (color || '#4ADE80') + '"/><text x="' + xs(i) + '" y="' + (yv(p.y) - 8) + '" fill="#F1F5F3" font-size="11" text-anchor="middle">' + p.y + '</text><text x="' + xs(i) + '" y="' + (H - 4) + '" fill="#9CAFA3" font-size="10" text-anchor="middle">' + esc(p.x) + '</text>'; });
  return h + '</svg>';
}
function leagueAvg() { var act = S.players.filter(function (p) { return p.active && hasR(p.id); }), o = []; C.MKEYS.forEach(function (k) { var kn = act.filter(function (p) { return R(p.id)[k] != null; }); o.push(kn.length ? kn.reduce(function (s, p) { return s + R(p.id)[k]; }, 0) / kn.length : null); }); return o; }
function vals(id) { return C.MKEYS.map(function (k) { return R(id)[k]; }); }

/* ---------- בית ---------- */
function top(arr, key) { var mx = Math.max.apply(0, arr.map(function (x) { return x[key]; }).concat([0])); return mx > 0 ? { n: mx, list: arr.filter(function (x) { return x[key] === mx; }) } : null; }
function nextBlock(ev) {
  var h = '<div style="font-size:22px;font-weight:800">יום ' + dname(ev.date) + ', ' + fdate(ev.date) + '</div><div class="muted">' + [ev.time, ev.place].filter(Boolean).map(esc).join(' · ') + '</div>' + (ev.note ? '<div class="small muted" style="margin-top:4px">' + esc(ev.note) + '</div>' : '');
  var yes = [], no = [], act = S.players.filter(function (p) { return p.active; });
  act.forEach(function (p) { if (ev.attendance[p.id] === 'yes') yes.push(p); else if (ev.attendance[p.id] === 'no') no.push(p); });
  h += '<div style="margin:12px 0 4px"><span class="big" style="color:var(--accent)">' + yes.length + '</span> <span class="muted">מאשרים הגעה</span></div>';
  if (S.me.role === 'player') {
    var my = ev.attendance[S.me.pid];
    h += '<div class="row" style="margin:8px 0"><button class="btn grow ' + (my === 'yes' ? '' : 'sec') + '" data-act="rsvp" data-ev="' + ev.id + '" data-s="yes">אני מגיע</button><button class="btn grow ' + (my === 'no' ? 'danger' : 'sec') + '" data-act="rsvp" data-ev="' + ev.id + '" data-s="no">לא מגיע</button></div>';
  }
  if (yes.length) h += '<div style="margin-top:8px">' + yes.map(function (p) { return '<span class="chipbtn" style="cursor:default">' + esc(p.name) + '</span>'; }).join('') + '</div>';
  if (no.length) h += '<div class="small muted">לא מגיעים: ' + no.map(function (p) { return esc(p.name); }).join(', ') + '</div>';
  h += '<div class="small muted">ללא תשובה: ' + (act.length - yes.length - no.length) + '</div>';
  h += '<div class="row" style="margin-top:10px"><button class="btn sec sm grow" data-act="shareInv" data-ev="' + ev.id + '">שיתוף הזמנה</button><button class="btn sec sm grow" data-act="shareList" data-ev="' + ev.id + '">שיתוף רשימת משתתפים</button></div>';
  if (isAdmin()) h += '<div class="row" style="margin-top:10px"><button class="btn sec sm grow" data-act="editEv" data-ev="' + ev.id + '">עריכת פרטים</button><button class="btn sm grow" data-act="goDraw" data-ev="' + ev.id + '">להגרלת קבוצות</button></div>';
  return h;
}
function teamsBlock(ev) {
  return ev.teams.map(function (t) { return '<div class="row" style="padding:7px 0;align-items:flex-start"><span style="margin-top:2px">' + jersey(tcol(t.color)) + '</span><div class="grow"><b style="color:' + tcol(t.color) + '">' + t.color + '</b><div class="small">' + t.pids.map(function (i) { return esc(pn(i)); }).join(', ') + '</div></div></div>'; }).join('');
}
function lastBlock(ev) {
  var h = '<div class="muted small">יום ' + dname(ev.date) + ', ' + fdate(ev.date) + '</div><div class="grid3" style="margin:10px 0">';
  ev.teams.forEach(function (t) { h += '<div class="tile" style="border-top:3px solid ' + tcol(t.color) + '"><div class="big">' + (t.wins || 0) + '</div><div class="lbl">' + t.color + '<br>ניצחונות</div></div>'; });
  h += '</div>';
  var sc = []; ev.teams.forEach(function (t) { t.pids.forEach(function (i) { var s = ev.stats[i] || {}; if (s.goals || s.assists) sc.push({ id: i, g: s.goals || 0, a: s.assists || 0, c: t.color }); }); });
  sc.sort(function (a, b) { return b.g - a.g || b.a - a.a; });
  if (sc.length) h += '<div class="small">' + sc.map(function (x) { return '<span style="display:inline-block;white-space:nowrap;margin:3px 0 3px 12px"><span class="dot" style="background:' + tcol(x.c) + '"></span> ' + esc(pn(x.id)) + (x.g ? ' ⚽' + x.g : '') + (x.a ? ' 🅰️' + x.a : '') + '</span>'; }).join('') + '</div>';
  var cnt = ev.mvpCounts || {}, ids = Object.keys(cnt), mx = Math.max.apply(0, ids.map(function (i) { return cnt[i]; }).concat([0]));
  var am = ev.awards && ev.awards.awards && ev.awards.awards.mvp, af = am ? (am.manual ? [am.manual.pid] : am.winners) : [];
  if (af.length) h += '<div style="margin-top:8px"><span class="pill g" data-act="awGo" data-ev="' + ev.id + '">שחקן המחזור' + (ev.awards.status === 'final' ? '' : ' (ראשוני)') + ': ' + af.map(pn).map(esc).join(', ') + '</span></div>';
  else if (mx > 0) h += '<div style="margin-top:8px"><span class="pill g">מוביל ההצבעות: ' + ids.filter(function (i) { return cnt[i] === mx; }).map(pn).map(esc).join(', ') + ' (' + mx + ')</span></div>';
  h += '<div class="small muted" style="margin-top:6px">' + (ev.teams.some(function (t) { return t.losses == null; }) ? 'הפסדים ותיקו לא נמדדו בערב זה.' : '') + '</div>';
  return h;
}
function kingsBlock() {
  var arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights > 0; });
  function col(title, key) { var t = top(arr, key); return '<div class="tile"><div class="lbl" style="margin:0 0 6px">' + title + '</div>' + (t ? '<div class="big" style="color:var(--accent)">' + t.n + '</div><div class="small" style="margin-top:6px">' + t.list.map(function (x) { return esc(x.name); }).join('<br>') + '</div>' : '<div class="muted">—</div>') + '</div>'; }
  return '<div class="grid2">' + col('מלכי השערים', 'goals') + col('מלכי הבישולים', 'assists') + '</div>';
}
function winsTable(limit) {
  var arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights > 0; }).sort(function (a, b) { return b.wins - a.wins || b.goals - a.goals; });
  var h = '<div class="tbl"><div class="r h" style="grid-template-columns:26px 1fr 42px 52px"><span></span><span>שחקן</span><span class="num">ערבים</span><span class="num">ניצחונות</span></div>', rk = 0, prev = null;
  arr.slice(0, limit || 99).forEach(function (x, i) { if (x.wins !== prev) rk = i + 1; prev = x.wins; h += '<div class="r ' + (rk === 1 ? 'r1' : '') + '" style="grid-template-columns:26px 1fr 42px 52px"><span class="rank">' + rk + '</span><span class="nmc">' + esc(x.name) + '</span><span class="num">' + x.nights + '</span><span class="num hi">' + x.wins + '</span></div>'; });
  return h + '</div>';
}
function cdText(at) {
  var left = Date.parse(at) - snow(), z = function (n) { return ('0' + n).slice(-2); };
  if (left <= 0) return 'ההרכבים נחשפים...';
  var t = Math.floor(left / 1000), dd = Math.floor(t / 86400);
  return (dd ? dd + ' ימים ' : '') + z(Math.floor(t % 86400 / 3600)) + ':' + z(Math.floor(t % 3600 / 60)) + ':' + z(t % 60);
}
function pubHome(ev) {
  var p = ev.pub;
  if (isAdmin()) {
    if (!ev.teams.length) return card('הקבוצות שהוגרלו', '<p class="muted">הקבוצות טרם הוגרלו.</p>', 'users');
    return card('הקבוצות שהוגרלו', (p ? '<div class="small" style="margin-bottom:6px">מצב: <b>' + PUBL[p.state] + '</b>' + (p.state === 'scheduled' ? ' · ' + fil(p.publishAt) : '') + '</div>' : '') + teamsBlock(ev) + (p && p.state !== 'published' ? '<div class="small muted" style="margin-top:6px">גלוי למנהל בלבד. לאישור ופרסום: מסך ההגרלה.</div>' : ''), 'users');
  }
  if (ev.teams.length) return card('הקבוצות שהוגרלו', publishedBlock(ev), 'users');
  if (p && p.state === 'scheduled') return card('הקבוצות מוכנות', '<div class="center" style="padding:6px 0"><div style="font-size:34px">⚽</div><div style="margin:6px 0">הקבוצות מוכנות ויפורסמו ב-<b>' + fil(p.publishAt) + '</b></div><div class="small muted">עד החשיפה:</div><div id="cd" data-at="' + esc(p.publishAt) + '" style="font-size:30px;font-weight:800;color:var(--accent);direction:ltr">' + cdText(p.publishAt) + '</div></div>', 'users');
  return card('הקבוצות', '<p class="muted">' + (p ? 'הקבוצות טרם פורסמו.' : 'הקבוצות טרם הוגרלו.') + '</p>', 'users');
}
function publishedBlock(ev) {
  var n = ev.teams.reduce(function (t, x) { return t + x.pids.length; }, 0), p = ev.pub, d = ev.draw, h = '<div class="small muted" style="margin-bottom:6px">' + n + ' משתתפים · יום ' + dname(ev.date) + ' ' + fdate(ev.date) + (ev.time ? ' · ' + esc(ev.time) : '') + '</div>' + teamsBlock(ev);
  if (p && p.updatedAt) {
    var u = (p.updates || []).slice(-1)[0];
    h += '<div class="warn" style="margin-top:8px">ההרכב עודכן לאחרונה ב-' + fil(p.updatedAt) + (u ? (u.edit ? ((u.removed || []).length ? '. ירדו מההרכב: ' + u.removed.map(function (i) { return esc(pn(i)); }).join(', ') : '') + ((u.added || []).length ? '. נוספו: ' + u.added.map(function (i) { return esc(pn(i)); }).join(', ') : '') : ': ' + esc(pn(u.out)) + ' הוחלף ב-' + esc(pn(u['in']))) : '') + '.</div>';
  }
  if (d) {
    var m = d.changed ? {} : d.meta || {};
    h += '<div class="small muted" style="margin-top:8px">ההרכבים נקבעו מראש בהגרלה שוויונית לפי נתוני הליגה' + (d.changed || m.manual ? ', ועודכנו אחריה' : '') + ', כדי שלכל קבוצה יהיה כוח דומה. פער הכוחות בין הקבוצה החזקה לחלשה: ' + fx(d.gap) + ' מתוך 100' + (m.leaves ? (m.method === 'exhaustive' ? '. נבדקו כל ' + m.leaves.toLocaleString('he-IL') + ' החלוקות האפשריות' : '. נבדקו ' + m.leaves.toLocaleString('he-IL') + ' חלוקות') : '') + '. החלוקה מיטבית לפי הנתונים והמודל ואינה מבטיחה תוצאה במגרש. לא נחשפים דירוגים אישיים.</div>';
  }
  return h + '<button class="btn sec block" style="margin-top:10px" data-act="shareTeams" data-ev="' + ev.id + '">שיתוף הקבוצות</button>';
}
function pubCard(ev) {
  var p = ev.pub; if (!ev.teams.length) return '';
  var hist = '<button class="btn sec sm block" style="margin-top:8px" data-act="drawHist">היסטוריית הגרלות</button>';
  if (!p) return card('הרכב שמור', '<div class="small muted">הרכב שנשמר לפני הוספת הפרסום המתוזמן. גלוי לשחקנים.</div>' + teamsBlock(ev) + hist, 'users');
  var st = p.state, h = '<div class="frow"><span>מצב ההגרלה</span><b>' + PUBL[st] + '</b></div>', b = function (a, label, cls) { return '<button class="btn ' + (cls || '') + ' block" style="margin-top:8px" data-act="pubDo" data-ev="' + ev.id + '" data-a="' + a + '">' + label + '</button>'; };
  if (st === 'scheduled') h += '<div class="frow"><span>מועד הפרסום (שעון ישראל)</span><b>' + fil(p.publishAt) + '</b></div>';
  if (st === 'published') h += '<div class="frow"><span>פורסמה</span><b>' + fil(p.publishedAt) + (p.publishedBy === 'auto' ? ' (אוטומטית)' : '') + '</b></div>' + (p.updatedAt ? '<div class="frow"><span>עודכנה לאחרונה</span><b>' + fil(p.updatedAt) + '</b></div>' : '');
  h += teamsBlock(ev);
  var na = ev.news && ev.news.pre, ch0 = '<button class="btn sec block" style="margin-top:8px" data-act="editLineup" data-ev="' + ev.id + '">שינוי ההרכב השמור</button>';
  if (na && st !== 'cancelled') h += '<div class="frow" style="margin-top:8px"><span>כתבת טרום־משחק</span><b>' + (na.stale ? 'דורשת עדכון' : NST[na.state]) + '</b></div><button class="btn sec sm block" data-act="nGo" data-ev="' + ev.id + '">קריאה ועריכה של הכתבה</button>' + (st !== 'draft' && !na.isLive && na.state === 'draft' ? '<div class="warn" style="margin-top:8px">הכתבה עוד לא אושרה, ולכן ' + (st === 'published' ? 'אינה גלויה לשחקנים.' : 'ההרכבים יתפרסמו בלעדיה.') + '</div>' : '');
  if (st === 'draft') h += '<div class="small muted" style="margin-top:6px">גלויה למנהל בלבד. אפשר לערבב מחדש או לשנות את ההרכב. כשהכול מוכן, יש לאשר.</div>' + (na && na.state === 'draft' && !na.stale ? b('approve_all', 'אישור ההרכב והכתבה', '') + b('approve', 'אישור ההרכב בלבד', 'sec') : b('approve', 'אישור סופי של ההגרלה', '')) + ch0;
  if (st === 'approved' || st === 'scheduled') {
    var pl0 = p.publishAtLocal || {};
    h += '<label class="f">' + (st === 'scheduled' ? 'שינוי מועד הפרסום' : 'תאריך ושעת פרסום') + '</label><div class="grid2"><input type="date" data-chg="pd" value="' + esc(U.f.pd || pl0.date || ev.date) + '"><input type="time" data-chg="pt" value="' + esc(U.f.pt || pl0.time || '') + '"></div>' + b('pubSched' === '' ? '' : 'schedule', st === 'scheduled' ? 'שמירת המועד החדש' : 'קביעת מועד פרסום', '').replace('data-act="pubDo"', 'data-act="pubSched"');
    h += b('publish_now', 'פרסום מיידי', 'sec');
    if (st === 'scheduled') h += b('unschedule', 'ביטול הפרסום המתוזמן', 'sec');
    h += ch0;
    h += '<div class="small muted" style="margin-top:6px">השחקנים יראו מסך "הקבוצות מוכנות" עם ספירה לאחור' + (st === 'scheduled' ? '' : ' רק אחרי קביעת מועד') + '. הפרסום מתבצע בשרת גם כשאינך מחובר, ומפרסם בדיוק את ההרכב שאושר.</div>';
  }
  if (st === 'published') h += (ev.status === 'upcoming' ? '<button class="btn block" style="margin-top:8px" data-act="editLineup" data-ev="' + ev.id + '">תיקון ההרכב שפורסם (ביטולים ושינויים)</button>' : '') + '<div class="small muted" style="margin-top:6px">שחקן ביטל? פותחים את ההרכב לתיקון: אפשר להוריד שחקן, להוסיף שחקן ולהעביר בין קבוצות, ואז לשמור. ההרכב נשאר מפורסם, והשחקנים יראו מה השתנה ומתי.</div>';
  if (st !== 'cancelled') h += b('cancel', st === 'published' ? 'ביטול הפרסום והסתרת ההרכב' : 'ביטול ההגרלה', 'danger');
  else h += '<div class="small muted" style="margin-top:6px">ההגרלה מבוטלת ואינה מוצגת לשחקנים. להגרלה חדשה: בצע הגרלה ושמור.</div>';
  return card('פרסום ההרכבים', h + hist, 'cal');
}
var PACT = { saved: 'הרכב נשמר (טיוטה)', approved: 'אושר סופית', scheduled: 'תוזמן לפרסום', rescheduled: 'מועד הפרסום שונה', unscheduled: 'הפרסום המתוזמן בוטל', published: 'פורסם', updated: 'הרכב עודכן', reset: 'הוחזר לטיוטה', blocked: 'הפרסום נעצר', cancelled: 'בוטל' };
function drawHistHtml() {
  var rows = [];
  S.evenings.forEach(function (e) { ((e.pub && e.pub.history) || []).forEach(function (x) { rows.push({ at: x.at, date: e.date, a: x.action, by: x.by, d: x.detail }); }); });
  rows.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  if (!rows.length) return '<p class="muted">עדיין אין היסטוריה.</p>';
  return rows.slice(0, 80).map(function (r) {
    var x = r.d, t = PACT[r.a] || r.a, more = '';
    if (r.a === 'saved' && x) more = ' · פער ' + fx(x.gap) + ' · ' + x.players + ' שחקנים';
    else if ((r.a === 'scheduled' || r.a === 'rescheduled') && x && x.publishAt) more = ': ' + fil(x.publishAt);
    else if (r.a === 'updated' && x && x.removed) more = ' · ' + x.players + ' שחקנים' + (x.removed.length ? ' · ירדו: ' + x.removed.map(function (i) { return esc(pn(i)); }).join(', ') : '') + (x.added.length ? ' · נוספו: ' + x.added.map(function (i) { return esc(pn(i)); }).join(', ') : '');
    else if (r.a === 'updated' && x) more = ': ' + esc(pn(x.out)) + ' ← ' + esc(pn(x['in']));
    else if (typeof x === 'string') more = ' · ' + esc(x);
    return '<div class="frow" style="align-items:flex-start"><span><b>' + t + '</b>' + more + '<div class="small muted">ערב ' + fdate(r.date) + ' · ' + (r.by === 'server' ? 'אוטומטי' : 'מנהל') + '</div></span><span class="small muted">' + fil(r.at) + '</span></div>';
  }).join('');
}
function vHome() {
  var ev = nextEv(), h = '';
  h += card('המשחק הקרוב', ev ? nextBlock(ev) : '<p class="muted">עדיין לא נקבע משחק קרוב.</p>' + (isAdmin() ? '<button class="btn block" data-act="newEv">קבע משחק חדש</button>' : ''), 'cal');
  if (ev) h += pubHome(ev);
  h += newsTeaser();
  var lp = lastPlayed(); if (lp) h += card('תוצאות הערב האחרון', lastBlock(lp), 'ball');
  if (curSeason() > 1 && !seasonEvs().some(function (e) { return e.status === 'played'; })) return h + card('עונה ' + curSeason() + ' התחילה', '<p class="muted">הטבלאות יתמלאו אחרי הערב הראשון בעונה. העונות הקודמות שמורות במסך הסטטיסטיקה.</p><button class="btn sec sm block" data-act="seasonGo" data-v="' + (curSeason() - 1) + '">לטבלאות של עונה ' + (curSeason() - 1) + '</button>', 'trophy');
  h += card('מלכי השערים והבישולים' + seasonTag(), kingsBlock() + '<button class="btn sec sm block" style="margin-top:10px" data-act="shareKings">שיתוף הטבלה</button>', 'trophy');
  h += card('טבלת ניצחונות מצטברת' + seasonTag(), winsTable(8) + '<button class="btn sec sm block" style="margin-top:10px" data-act="goStats" data-s="wins">לטבלה המלאה</button>', 'chart');
  return h;
}

/* ---------- שחקנים ---------- */
function ratingTrend(id) {
  var hs = S.ratingHistory.filter(function (x) { return x.pid === id; }).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
  if (hs.length < 2) return { t: null, hs: hs };
  var av = function (r) { var v = C.MKEYS.map(function (k) { return r[k]; }).filter(function (x) { return x != null; }); return v.reduce(function (s, x) { return s + x; }, 0) / v.length; }, d = av(hs[hs.length - 1].after) - av(hs[hs.length - 2].after);
  return { t: d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'flat', hs: hs };
}
function trendLbl(t) { return t === 'up' ? '<span class="trend up">▲ עלייה</span>' : t === 'down' ? '<span class="trend down">▼ ירידה</span>' : t === 'flat' ? '<span class="trend flat">● יציב</span>' : '<span class="muted small">אין מספיק נתונים</span>'; }
var TRENDS = [['goals', 'כיבוש שערים'], ['assists', 'בישולים'], ['overall', 'יכולת כללית'], ['defense', 'תרומה הגנתית'], ['teamplay', 'משחק קבוצתי'], ['fitness', 'כושר'], ['wins', 'ניצחונות']];
function trendTxt(t) { return t === 'na' ? '<span class="muted small">לא רלוונטי לשחקן הגנתי</span>' : t ? trendLbl(t) : '<span class="muted small">אין מספיק מידע לקביעת מגמה</span>'; }
function plCard(p) {
  var s = ST.players[p.id], r = R(p.id);
  return '<div class="pl" data-act="player" data-id="' + p.id + '" style="' + (p.active ? '' : 'opacity:.5') + '">' + avatar(p) + '<div class="grow"><div class="nm">' + esc(p.name) + (p.active ? '' : ' (לא פעיל)') + '</div>' + stars(r.general) + '</div><div class="mini"><span><b>' + s.goals + '</b> שערים</span><span><b>' + s.assists + '</b> בישולים</span><span><b>' + s.wins + '</b> נצ׳</span></div></div>';
}
function vPlayers() {
  var act = S.players.filter(function (p) { return p.active; }), ina = S.players.filter(function (p) { return !p.active; });
  var h = '<div class="card">' + act.map(plCard).join('') + (isAdmin() ? ina.map(plCard).join('') : '') + '</div>';
  if (isAdmin()) h += '<button class="btn block" data-act="addPlayer">הוספת שחקן</button>';
  return h;
}
function playerModal(id) {
  var p = pl(id), s = ST.players[id], r = R(id), tr = ratingTrend(id), la = leagueAvg(), h = '';
  h += '<div class="row" style="margin-bottom:10px">' + avatar(p, 1) + '<div class="grow"><div style="font-size:22px;font-weight:800">' + esc(p.name) + '</div>' + (p.profile && p.profile.nick ? '<div class="small">' + esc(p.profile.nick) + '</div>' : '') + stars(r.general) + (p.temp ? '<span class="pill">דירוג זמני</span>' : '') + '<div class="small muted">' + esc(p.traits || '') + '</div></div></div>';
  h += '<div class="grid3"><div class="tile"><div class="big">' + s.goals + '</div><div class="lbl">שערים</div></div><div class="tile"><div class="big">' + s.assists + '</div><div class="lbl">בישולים</div></div><div class="tile"><div class="big">' + s.wins + '</div><div class="lbl">ניצחונות</div></div></div>';
  h += '<div style="height:12px"></div>' + profileCard(p);
  if (hasR(id)) h += '<div class="card" style="margin-top:12px"><h2>יכולות</h2>' + radar([{ vals: la, color: '#9CAFA3', dash: 1 }, { vals: vals(id), color: '#4ADE80' }]) + '<div class="legend"><span><span class="dot" style="background:#4ADE80"></span> ' + esc(p.name) + '</span><span><span class="dot" style="background:#9CAFA3"></span> ממוצע הליגה</span></div>' + bars(RAW(id)) + (isAdmin() && isPartial(id) ? '<p class="small muted">🟡 מדדים שמסומנים ב-״—״ לא ידועים (לא אפס). בהגרלה הם מוחלפים זמנית בדירוג הכללי.</p><button class="btn sec sm block" data-act="cmplOpen" data-id="' + id + '">השלמת מדדים חסרים</button>' : '') + '</div>';
  h += '<div class="card"><h2>סטטיסטיקה אישית' + seasonTag() + '</h2><div class="frow"><span>ערבי השתתפות</span><b>' + s.nights + '</b></div><div class="frow"><span>מעורבות בשערים</span><b>' + s.involvement + '</b></div><div class="frow"><span>ממוצע שערים לערב</span><b>' + (s.avgGoals == null ? '—' : s.avgGoals.toFixed(2)) + '</b></div><div class="frow"><span>ממוצע בישולים לערב</span><b>' + (s.avgAssists == null ? '—' : s.avgAssists.toFixed(2)) + '</b></div><div class="frow"><span>הפסדים / תיקו</span><b>' + (s.mNights ? s.losses + ' / ' + s.draws : 'לא נמדד') + '</b></div><div class="frow"><span>אחוז הצלחה</span><b>' + (s.successPct == null ? 'אין מספיק נתונים' : s.successPct + '%') + '</b></div><div class="frow"><span>זכיות בשחקן המחזור (כל התקופות)</span><b>' + ((S.hall && S.hall.all.mvpTable.filter(function (x) { return x.pid === id; })[0] || {}).count || 0) + '</b></div>' + (s.def ? '<div class="frow"><span>חטיפות / עצירות / הצלות</span><b>' + s.def.steals + ' / ' + s.def.stops + ' / ' + s.def.saves + '</b></div><p class="small muted">פעולות הגנה נמדדו ב-' + s.def.nights + ' מתוך ' + s.nights + ' ערבים.</p>' : '') + '</div>';
  if (curSeason() > 1) h += seasonsCard(id);
  h += devCard(id) + perfCards(id) + (isAdmin() ? computedCard(id) + learnedCard(id) : '');
  var fm = s.form, fmTxt = !fm || fm.state == null ? '<span class="muted small">אין מספיק נתונים: נדרשים 4 ערבים (יש ' + (fm ? fm.n : s.nights) + ')</span>' : '<b>' + fm.idx + '/100 · ' + (fm.state === 'up' ? 'במגמת עלייה' : fm.state === 'down' ? 'במגמת ירידה' : 'יציב') + '</b>';
  h += '<div class="card"><h2>מדד כושר משחק עדכני</h2><div class="frow"><span>3 הערבים האחרונים מול הממוצע הקודם</span>' + fmTxt + '</div><p class="small muted" style="margin-top:6px">50 = כרגיל לשחקן. ' + (fm && fm.basis === 'wins' ? 'שחקן הגנתי נמדד לפי ניצחונות הקבוצה בלבד, לא לפי שערים. ' : '') + 'המדד אינו משנה את הדירוג הרשמי.</p></div>';
  h += '<div class="card"><h2>מגמות</h2>' + TRENDS.map(function (x) { return '<div class="frow"><span>' + x[1] + '</span><b>' + trendTxt(s.trends[x[0]]) + '</b></div>'; }).join('') + '<p class="small muted" style="margin-top:8px">כל מגמה נבדקת בנפרד. שחקן הגנתי לא מוצג בירידה בגלל שלא כבש.</p></div>';
  var cum = 0, pts = s.history.map(function (x) { cum += x.g + x.a; return { x: fdate(x.date).slice(0, 5), y: cum }; });
  h += '<div class="card"><h2>שיפור לאורך זמן: מעורבות מצטברת</h2>' + line(pts) + '</div>';
  var rp = tr.hs.map(function (x) { return { x: fdate(x.ts.slice(0, 10)).slice(0, 5), y: x.after.general }; });
  if (tr.hs.length) h += '<div class="card"><h2>היסטוריית דירוג כללי</h2>' + line(rp, '#EAB308') + '<div class="small muted">' + tr.hs.map(function (x) { return fdate(x.ts.slice(0, 10)) + ': ' + esc(x.source) + (x.before ? ' (' + C.METRICS.filter(function (m) { return x.before[m[0]] !== x.after[m[0]]; }).map(function (m) { return m[1] + ' ' + (x.before[m[0]] == null ? '—' : x.before[m[0]]) + '←' + (x.after[m[0]] == null ? '—' : x.after[m[0]]); }).join(', ') + ')' : ''); }).join('<br>') + '</div></div>';
  h += '<div class="card"><h2>היסטוריית ביצועים</h2>' + (s.history.length ? s.history.slice().reverse().map(function (x) { return '<div class="frow"><span><span class="dot" style="background:' + tcol(x.color) + '"></span> ' + fdate(x.date) + ' · ' + x.color + '</span><span>⚽' + x.g + ' 🅰️' + x.a + ' · ' + x.wins + ' נצ׳</span></div>'; }).join('') : '<p class="muted">עדיין לא שיחק.</p>') + '</div>';
  if (isAdmin()) h += card('מה כבר נכתב עליו', U.lines && U.lines.id === id ? (U.lines.l.length ? U.lines.l.map(function (x) { return '<div class="frow" style="align-items:flex-start"><span>' + esc(x.text) + '</span><span class="small muted">' + fdate(x.date).slice(0, 5) + '</span></div>'; }).join('') : '<p class="muted small">עדיין לא נכתב דבר.</p>') : '<button class="btn sec sm block" data-act="linesLoad" data-id="' + id + '">הצגת משפטים מכתבות קודמות</button>', 'news');
  if (isAdmin()) h += '<div class="row"><button class="btn sec grow" data-act="editRating" data-id="' + id + '">עריכת דירוג</button><button class="btn sec grow" data-act="link" data-id="' + id + '">קישור אישי</button></div><div class="row" style="margin-top:8px"><button class="btn sec sm grow" data-act="editPlayer" data-id="' + id + '">שם ותיאור</button><button class="btn sec sm grow" data-act="toggleActive" data-id="' + id + '">' + (p.active ? 'סימון כלא פעיל' : 'סימון כפעיל') + '</button></div>';
  return h;
}

function seasonsCard(id) { // ערבים, שערים, בישולים וניצחונות בכל עונה, וסך הכול
  var h = '', cols = 'grid-template-columns:1fr 44px 44px 48px 52px', row = function (n, s, c) { return '<div class="r ' + (c || '') + '" style="' + cols + '"><span class="nmc">' + n + '</span><span class="num">' + s.nights + '</span><span class="num">' + s.goals + '</span><span class="num">' + s.assists + '</span><span class="num">' + s.wins + '</span></div>'; };
  for (var n = curSeason(); n >= 1; n--) h += row('עונה ' + n, C.computeStats(C.seasonView(S, n)).players[id]);
  return card('לפי עונות', '<div class="tbl"><div class="r h" style="' + cols + '"><span></span><span class="num">ערבים</span><span class="num">שערים</span><span class="num">בישולים</span><span class="num">ניצחונות</span></div>' + h + row('<b>סך הכול</b>', ALL.players[id]) + '</div>', 'chart');
}

/* ---------- משחקים והגרלות ---------- */
function vGames() {
  var tabs = isAdmin() ? [['record', 'רישום'], ['draw', 'הגרלה'], ['list', 'ערבים']] : [['list', 'ערבים']];
  if (!U.sub.games || !tabs.some(function (t) { return t[0] === U.sub.games; })) U.sub.games = tabs[0][0];
  var h = tabs.length > 1 ? seg(tabs, U.sub.games, 'games') : '';
  return h + ({ record: vRecord, draw: vDraw, list: vList })[U.sub.games]();
}
function seg(tabs, cur, key) { return '<div class="seg">' + tabs.map(function (t) { return '<button class="' + (t[0] === cur ? 'on' : '') + '" data-act="sub" data-k="' + key + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>'; }
function vList() {
  var evs = sortEv(S.evenings, true), h = '';
  if (!evs.length) return card('', '<p class="muted">אין ערבים.</p>');
  var lastS = null, cs = curSeason();
  evs.forEach(function (ev) {
    var open = U.open[ev.id], sn = ev.season || cs;
    if (cs > 1 && sn !== lastS) { h += '<h2 style="margin:18px 4px 8px">עונה ' + sn + (sn === cs ? ' (נוכחית)' : '') + '</h2>'; lastS = sn; }
    h += '<div class="card"><div class="row sp" data-act="toggleEv" data-ev="' + ev.id + '" style="cursor:pointer"><div><b>יום ' + dname(ev.date) + ', ' + fdate(ev.date) + '</b><div class="small muted">' + [ev.time, ev.place].filter(Boolean).map(esc).join(' · ') + '</div></div><span class="pill ' + (ev.status === 'played' ? 'g' : '') + '">' + (ev.status === 'played' ? 'הסתיים' : 'קרוב') + '</span></div>';
    if (ev.teams.length) h += '<div class="row wrap" style="margin-top:10px">' + ev.teams.map(function (t) { return '<span class="chipbtn" style="cursor:default;border-color:' + tcol(t.color) + '"><span class="dot" style="background:' + tcol(t.color) + '"></span>' + t.color + ' <b>' + (t.wins || 0) + '</b></span>'; }).join('') + '</div>';
    if (open) {
      if (ev.teams.length) h += ev.status === 'played' ? lastBlock(ev) : '';
      ev.teams.forEach(function (t) { h += '<div class="small" style="margin-top:6px"><b style="color:' + tcol(t.color) + '">' + t.color + ':</b> ' + t.pids.map(function (i) { var s = ev.stats[i] || {}; return esc(pn(i)) + (s.goals || s.assists ? ' (' + (s.goals ? '⚽' + s.goals : '') + (s.assists ? ' 🅰️' + s.assists : '') + ')' : ''); }).join(', ') + '</div>'; });
      if (isAdmin()) h += '<div class="row" style="margin-top:10px"><button class="btn sm grow" data-act="openRec" data-ev="' + ev.id + '">פתיחה לרישום</button><button class="btn sec sm grow" data-act="summary" data-ev="' + ev.id + '">כתבות וסיכום</button></div>';
    }
    h += '</div>';
  });
  return h;
}
function stepper(act, data, v, s) { return '<div class="step ' + (s ? 's' : '') + '"><button data-act="' + act + '" ' + data + ' data-d="-1">−</button><b>' + (v == null ? '—' : v) + '</b><button class="p" data-act="' + act + '" ' + data + ' data-d="1">+</button></div>'; }
var FL = { goals: 'שערים', assists: 'בישולים', steals: 'חטיפות', stops: 'עצירות', saves: 'הצלות' };
function lastActionText(ev) {
  var a = ev.lastAction; if (!a) return 'אין פעולה לביטול';
  if (a.kind === 'stat') return esc(pn(a.pid)) + ' · ' + FL[a.field] + ' ' + a.prev + '←' + a.next;
  var t = ev.teams[a.team]; return (t ? t.color : '') + ' · ' + { wins: 'ניצחונות', losses: 'הפסדים', draws: 'תיקו' }[a.field] + ' ' + (a.prev == null ? '—' : a.prev) + '←' + a.next;
}
// שעון משחק: מקומי למכשיר המנהל (לא משותף). נשמר ב-localStorage כדי לשרוד רענון
var CLK = { run: false, left: 600, total: 600, end: 0 }; try { var c0 = JSON.parse(localStorage.getItem('fl_clk') || 'null'); if (c0) { CLK = c0; if (CLK.run) CLK.left = Math.max(0, Math.round((CLK.end - Date.now()) / 1000)); } } catch (e) { }
function clkSave() { try { localStorage.setItem('fl_clk', JSON.stringify(CLK)); } catch (e) { } }
function clkTxt() { var l = Math.max(0, CLK.left); return Math.floor(l / 60) + ':' + ('0' + (l % 60)).slice(-2); }
setInterval(function () { // ספירה לאחור לחשיפת ההרכבים: לפי שעון השרת. בסיומה נטען המצב מהשרת עד שההרכבים מגיעים
  var el = document.getElementById('cd'); if (!el) return;
  var left = Date.parse(el.dataset.at) - snow(); el.textContent = cdText(el.dataset.at);
  if (left <= 0 && Date.now() - CDLOAD > 2000) { CDLOAD = Date.now(); load(); }
}, 1000);
setInterval(function () {
  if (!CLK.run) return; CLK.left = Math.max(0, Math.round((CLK.end - Date.now()) / 1000));
  var el = document.getElementById('clk'); if (el) el.textContent = clkTxt();
  if (CLK.left <= 0) { CLK.run = false; clkSave(); try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) { } render(); }
}, 500);
function matchTbl(ev) {
  var t = C.matchTable(ev); if (!t.some(function (r) { return r.games; })) return ''; var g = 'grid-template-columns:1fr 34px 34px 34px 34px 56px 40px';
  return '<div class="tbl" style="margin:10px 0"><div class="r h" style="' + g + '"><span>קבוצה</span><span class="num">מש׳</span><span class="num">נצ׳</span><span class="num">תיקו</span><span class="num">הפ׳</span><span class="num">שערים</span><span class="num">הפרש</span></div>' + t.slice().sort(function (a, b) { return b.w - a.w || (b.gf - b.ga) - (a.gf - a.ga); }).map(function (r) { return '<div class="r" style="' + g + '"><span class="nmc">' + r.color + '</span><span class="num">' + r.games + '</span><span class="num hi">' + r.w + '</span><span class="num">' + r.d + '</span><span class="num">' + r.l + '</span><span class="num" style="direction:ltr">' + r.gf + ':' + r.ga + '</span><span class="num" style="direction:ltr">' + sgn(r.gf - r.ga) + '</span></div>'; }).join('') + '</div>';
}
function vSchedule(ev) {
  var adm = isAdmin(), ms = ev.matches || [], cur = Math.min(U.rec.cur || 0, Math.max(0, ms.length - 1)), h = '';
  h += '<div class="card"><h2>סדר משחקים ושעון</h2>';
  h += '<div class="center" style="padding:6px 0"><div id="clk" style="font-size:54px;font-weight:800;letter-spacing:2px">' + clkTxt() + '</div><div class="small muted">שעון המשחק פועל במכשיר הזה בלבד' + (CLK.extra ? ' · כולל ' + (CLK.extra === 1 ? 'דקת הארכה' : CLK.extra + ' דקות הארכה') : '') + (CLK.left <= 0 && !CLK.run ? ' · הזמן נגמר' : '') + '</div></div>';
  if (adm) h += '<div class="grid2"><button class="btn ' + (CLK.run ? 'sec' : '') + '" data-act="clkToggle">' + (CLK.run ? 'עצירה' : CLK.left < CLK.total + 60 * (CLK.extra || 0) && CLK.left > 0 ? 'המשך' : 'התחלה') + '</button><button class="btn sec" data-act="clkReset">איפוס</button></div><button class="btn sec block" style="margin-top:8px" data-act="clkExtra"' + ((CLK.extra || 0) >= 10 ? ' disabled' : '') + '>+ דקת הארכה</button><div class="row sp" style="margin-top:8px"><span class="small muted">אורך משחק (דקות)</span><div class="step"><button data-act="clkLen" data-d="-1">−</button><b>' + Math.round(CLK.total / 60) + '</b><button class="p" data-act="clkLen" data-d="1">+</button></div></div>';
  if (!ms.length) h += adm ? '<button class="btn sec block" style="margin-top:10px" data-act="mGen">יצירת סדר משחקים (סבב בין הקבוצות)</button>' : '<p class="muted small">סדר המשחקים עדיין לא נקבע.</p>';
  else {
    h += '<div style="margin-top:10px">' + ms.map(function (m, i) {
      var sc = m.ga == null ? '' : ' <b>' + m.ga + ' : ' + m.gb + '</b>';
      return '<div class="frow" style="' + (i === cur ? 'background:rgba(74,222,128,.12);border-radius:8px;padding:6px' : '') + '"><span data-act="mCur" data-i="' + i + '" style="cursor:pointer">' + (i + 1) + '. ' + tdot(ev.teams[m.a].color) + ' ' + ev.teams[m.a].color + ' מול ' + tdot(ev.teams[m.b].color) + ' ' + ev.teams[m.b].color + sc + '</span>' + (adm ? '<button class="chipbtn" data-act="mScore" data-i="' + i + '">' + (m.ga == null ? 'תוצאה' : 'עריכה') + '</button>' : '') + '</div>';
    }).join('') + '</div>' + matchTbl(ev) + '<div class="small muted">תוצאות המשחקים נרשמות כאן כתיעוד. המונים למטה מתעדכנים רק ידנית או בלחיצה על הכפתור, כדי שלא יירשם דבר פעמיים.</div>';
    if (adm && ms.some(function (m) { return m.ga != null; })) h += '<button class="btn block" style="margin-top:8px" data-act="mApply">עדכון המונים לפי תוצאות המשחקים</button>';
    if (adm) h += '<button class="btn sec sm block" style="margin-top:8px" data-act="mGen" data-force="1">יצירה מחדש</button>';
  }
  return h + '</div>';
}
function vRecord() {
  var evs = sortEv(S.evenings.filter(function (e) { return e.teams.length; }), true);
  if (!evs.length) return card('', '<p class="muted">אין עדיין ערב עם קבוצות. אפשר להגריל בלשונית ההגרלה.</p>');
  var ev = evOf(U.rec.evId); if (!ev || !ev.teams.length) ev = evs.filter(function (e) { return e.status === 'upcoming'; })[0] || evs[0]; U.rec.evId = ev.id;
  var h = '';
  if (evs.length > 1) h += '<div class="seg">' + evs.map(function (e) { return '<button class="' + (e.id === ev.id ? 'on' : '') + '" data-act="recEv" data-ev="' + e.id + '">' + fdate(e.date).slice(0, 5) + '</button>'; }).join('') + '</div>';
  h += '<div class="card" style="position:sticky;top:56px;z-index:4"><div class="row sp"><div><b>' + fdate(ev.date) + '</b> <span class="pill ' + (ev.status === 'played' ? 'g' : '') + '">' + (ev.status === 'played' ? 'הסתיים' : 'בעיצומו') + '</span><div class="small muted" style="margin-top:2px">אחרון: ' + lastActionText(ev) + '</div></div><button class="btn sec sm" data-act="undo" data-ev="' + ev.id + '"' + (ev.lastAction ? '' : ' disabled') + '>בטל</button></div><button class="btn sec sm" style="margin-top:6px" data-act="evLog" data-ev="' + ev.id + '">יומן אירועים ותיקון (' + (ev.events || []).length + ')</button></div>';
  h += vSchedule(ev);
  var meas = ev.teams.every(function (t) { return t.losses != null && t.draws != null; });
  h += '<div class="card"><div class="row sp"><div><b>הפסדים ותיקו</b><div class="small muted">' + (meas ? 'נמדדים בערב הזה' : 'לא נמדדו (לא אפס, פשוט לא נרשם)') + '</div></div><button class="btn sec sm" data-act="measure" data-ev="' + ev.id + '" data-on="' + (meas ? '0' : '1') + '">' + (meas ? 'סימון כלא נמדד' : 'מדידת הפסדים ותיקו') + '</button></div><div class="row sp" style="margin-top:10px"><div><b>פעולות הגנה</b><div class="small muted">' + (ev.defTrack ? 'חטיפות, עצירות והצלות נמדדות' : 'לא נמדדות (אופציונלי)') + '</div></div><button class="btn sec sm" data-act="defTrack" data-ev="' + ev.id + '" data-on="' + (ev.defTrack ? 0 : 1) + '">' + (ev.defTrack ? 'הפסקת מדידה' : 'הפעלת מדידה') + '</button></div></div>';
  ev.teams.forEach(function (t, ti) {
    var gsum = t.pids.reduce(function (s, i) { return s + ((ev.stats[i] || {}).goals || 0); }, 0);
    h += '<div class="team"><div class="th" style="background:' + tcol(t.color) + '">' + jersey() + '<span class="grow">' + t.color + '</span><span class="small">' + gsum + ' שערים</span></div><div class="tb">';
    var rd = 'data-ev="' + ev.id + '" data-t="' + ti + '"';
    h += '<div class="center" style="padding:10px 0 6px"><div class="lbl2">ניצחונות</div><div style="display:flex;justify-content:center">' + stepper('res', rd + ' data-f="wins"', t.wins || 0) + '</div></div>';
    if (meas) h += '<div class="grid2" style="padding-bottom:8px"><div class="center"><div class="lbl2">הפסדים</div><div style="display:flex;justify-content:center">' + stepper('res', rd + ' data-f="losses"', t.losses, 1) + '</div></div><div class="center"><div class="lbl2">תיקו</div><div style="display:flex;justify-content:center">' + stepper('res', rd + ' data-f="draws"', t.draws, 1) + '</div></div></div>';
    t.pids.forEach(function (i) {
      var s = ev.stats[i] || { goals: 0, assists: 0 };
      h += '<div style="padding:10px 0;border-top:1px solid var(--bd)"><div class="row sp" style="margin-bottom:6px"><b>' + esc(pn(i)) + '</b>' + (ev.status === 'upcoming' && !s.goals && !s.assists ? '<button class="chipbtn" data-act="subOpen" data-ev="' + ev.id + '" data-id="' + i + '">החלפה</button>' : '') + '</div><div class="grid2"><div class="center"><div class="lbl2">שערים</div>' + stepper('stat', 'data-ev="' + ev.id + '" data-p="' + i + '" data-f="goals"', s.goals || 0) + '</div><div class="center"><div class="lbl2">בישולים</div>' + stepper('stat', 'data-ev="' + ev.id + '" data-p="' + i + '" data-f="assists"', s.assists || 0) + '</div></div>' + (ev.defTrack ? '<div class="grid3" style="margin-top:8px">' + C.DEF.map(function (f) { return '<div class="center"><div class="lbl2">' + FL[f] + '</div>' + stepper('stat', 'data-ev="' + ev.id + '" data-p="' + i + '" data-f="' + f + '"', s[f] || 0, 1) + '</div>'; }).join('') + '</div>' : '') + '</div>';
    });
    h += '</div></div>';
  });
  var mv = ev.mvp || {}, cnt = C.tally(mv), ids = Object.keys(cnt);
  if (ids.length) h += card('הצבעות לשחקן המצטיין', ids.sort(function (a, b) { return cnt[b] - cnt[a]; }).map(function (i) { return '<div class="frow"><span>' + esc(pn(i)) + '</span><b>' + cnt[i] + '</b></div>'; }).join(''));
  h += '<div class="row"><button class="btn sec grow" data-act="summary" data-ev="' + ev.id + '">כתבות וסיכום</button><button class="btn grow ' + (ev.status === 'played' ? 'sec' : '') + '" data-act="status" data-ev="' + ev.id + '" data-s="' + (ev.status === 'played' ? 'upcoming' : 'played') + '">' + (ev.status === 'played' ? 'פתיחה מחדש' : 'סיום ערב') + '</button></div>';
  return h;
}
// חיבור מנוע האיזון (engine.js). ההתאמה לביצועים משפיעה על האיזון בלבד ואינה משנה דירוגים
var EN = window.Engine;
function drawAdj(ids) { // הפרש הדירוג המחושב מהדירוג הרשמי. מ-3 ערבים ועד ±3 נקודות. נלמד מכל העונות
  var out = {}; ids.forEach(function (id) { var c = S.perf && S.perf.players[id] && S.perf.players[id].computed; if (c && c.n >= 3 && c.delta) out[id] = c.delta; }); return out;
}
function drawCtx(ids, k) {
  var Rm = {}, tr = {}, syn = {}, prev = [];
  var LD = S.learning && S.learning.on && S.learning.draw; // כמו בשרת: איזון לפי הדירוג הלומד החסום, מגבלות הכוכבים לפי הרשמי
  ids.forEach(function (i) { Rm[i] = (LD && LD[i]) || R(i); tr[i] = pl(i).traits || ''; });
  S.evenings.filter(function (e) { return e.status === 'played' && e.teams.length && e.id !== U.draw.evId; }).sort(function (x, y) { return x.date < y.date ? 1 : -1; }).slice(0, 6).forEach(function (e) { e.teams.forEach(function (t) { prev.push(t.pids); }); });
  // התאמה בין שחקנים משמשת לאיזון בלבד: נקודות כוח חסומות, מנוכות מכוח הקבוצה, ורק לשבירת שוויון בין הרכבים שקולים בדירוגים
  return EN.buildCtx({ ids: ids, ratings: Rm, official: S.official, traits: tr, adj: LD ? {} : drawAdj(ids), prevTeams: prev, chem: (S.perf && S.perf.chem) || null, chemCap: PF ? PF.DEFAULTS.teamChemCapPts : 1.5, settings: S.settings, k: k });
}
function certainty(ids) {
  var miss = ids.reduce(function (z, i) { return z + missing(i).length; }, 0), tot = ids.length * (C.MKEYS.length - 1), r = tot ? miss / tot : 0;
  return { miss: miss, who: ids.filter(isPartial), level: miss === 0 ? 'גבוהה' : r <= 0.15 ? 'בינונית' : 'נמוכה' };
}
function drawText(ev, teams, colors) {
  var h = '⚽ הרכבים לערב ' + dname(ev.date) + ' ' + fdate(ev.date).slice(0, 5) + (ev.time ? ' ' + ev.time : '') + (ev.place ? ' · ' + ev.place : '') + '\n';
  teams.forEach(function (t, i) { h += '\n' + tdot(colors[i]) + ' ' + colors[i] + ': ' + t.map(pn).join(', '); });
  return h;
}

/* ---------- מנוע הצלחה והתאמה: תצוגה. כל המספרים מגיעים מהשרת/המודול, ובלי מדגם מספיק מוצג "טרם נאסף מספיק מידע" ---------- */
function fr(l, v) { return '<div class="frow"><span>' + l + '</span><span>' + v + '</span></div>'; }
function pm(m, fmt) {
  if (!m) return '<span class="muted small">—</span>';
  if (m.status === 'ok') return '<b>' + fmt(m) + '</b> <span class="muted small">(מדגם ' + m.n + ')</span>';
  return '<span class="muted small">' + esc(PF.INSUFFICIENT) + ' (' + m.n + ' מתוך ' + m.need + ')</span>';
}
var CERT = { none: 'אין נתונים', low: 'נתונים ראשוניים', medium: 'נתונים מצטברים', high: 'נתונים מבוססים' };
function sgn(v) { return (v > 0 ? '+' : '') + v; }
function perfCards(id) {
  var P = S.perf && S.perf.players[id]; if (!P) return '';
  var h = '', tr = { up: 'בעלייה', down: 'בירידה', flat: 'יציבה' };
  h += fr('אחוז ניצחונות', pm(P.winPct, function (m) { return m.value + '%'; })) + fr('אחוז הפסדים', pm(P.lossPct, function (m) { return m.value + '%'; })) + fr('אחוז תיקו', pm(P.drawPct, function (m) { return m.value + '%'; }));
  h += fr('ממוצע ניצחונות לערב (של הקבוצה)', pm(P.winsPerNight, function (m) { return m.value; }));
  h += fr('ביצועי הקבוצות שבהן שיחק, מול הצפוי', pm(P.teamPerformance, function (m) { return sgn(m.value) + ' נק׳ אחוז'; }));
  if (P.impact) h += fr('השפעה על הצלחת הקבוצה', pm(P.impact, function (m) { return m.direction === 'unclear' ? 'לא ברור (' + sgn(m.low) + ' עד ' + sgn(m.high) + ')' : (m.direction === 'positive' ? 'חיובית ' : 'שלילית ') + sgn(m.value) + ' נק׳ אחוז'; }));
  h += fr('מגמת ביצועים לאורך זמן', pm(P.trend, function (m) { return tr[m.value]; }));
  h += '<p class="small muted" style="margin-top:8px">אחוזי הצלחה נספרים רק ממשחקים שנמדדו (' + P.measured.games + ' משחקים). ניצחונות הם של הקבוצה כולה, לא של השחקן לבדו. המדדים אינם כוללים שערים ובישולים, ולכן שחקן הגנה לא נפגע ממיעוט שערים. ההשפעה היא אומדן סטטיסטי עם טווח, ' + (P.impact ? 'מוצג רק לך ולמנהל' : 'לא מוצג כאן') + '. המדדים לא משנים דירוג.</p>';
  var out = card('מדדי הצלחה', h, 'chart'), bp = P.bestPartners, b = '';
  if (bp && bp.status === 'ok') b = bp.list.map(function (x) { return fr(esc(pn(x.pid)), '<b>' + x.score + '/100</b> <span class="muted small">· ' + x.nights + ' ערבים · ' + CERT[x.certainty] + '</span>'); }).join('') + '<p class="small muted" style="margin-top:6px">ציון התאמה משוער. מתבסס על תוצאות הקבוצות מול כוחן הצפוי ועל התאמת סגנונות, ולא רק על ניצחונות גולמיים.</p>';
  else b = '<p class="muted small">' + esc(PF.INSUFFICIENT) + '. נדרשים לפחות ' + PF.MIN.pairNights + ' ערבים משותפים לצמד.</p>';
  return out + card('השילובים המוצלחים ביותר', b, 'users');
}
function predCard(T, colors) {
  if (!PF || !S.perf) return '';
  var ctx = { ratings: S.official, formPts: {}, chemPts: S.perf.chem || {}, params: PF.params(S.perf.params), drawModel: S.perf.drawModel, nEvenings: S.perf.meta.evenings };
  Object.keys(S.perf.players).forEach(function (id) { ctx.formPts[id] = S.perf.players[id].formPts || 0; });
  var pr = PF.predict(T, ctx);
  if (!pr.ok) return card('תחזית תוצאות', '<p class="small muted">' + esc(pr.text) + '</p>', 'chart');
  var h = '<p class="small muted" style="margin-bottom:6px">ציון הכוח הוא מדד השוואתי בנקודות. הסתברות הניצחון היא מדד נפרד שמחושב ממנו.</p>';
  pr.teams.forEach(function (t, i) { h += '<div class="frow"><span><span class="dot" style="background:' + tcol(colors[i]) + '"></span> ' + colors[i] + '</span><span><b>כוח ' + fx(t.total) + '</b> <span class="muted small">דירוגים ' + fx(t.base) + (t.form ? ' · כושר ' + sgn(t.form) : '') + (t.chem ? ' · התאמה ' + sgn(t.chem) : '') + '</span></span></div>'; });
  h += '<div style="margin-top:8px"><b class="small">הסתברות למשחק בודד</b></div>';
  pr.matches.forEach(function (m) { h += '<div class="frow"><span>' + colors[m.a] + ' – ' + colors[m.b] + '</span><span class="small">' + Math.round(100 * m.pWin) + '% ניצחון · ' + Math.round(100 * m.pDraw) + '%' + (m.drawBasis === 'assumed' ? '*' : '') + ' תיקו · ' + Math.round(100 * m.pLoss) + '% הפסד</span></div>'; });
  h += pr.notes.map(function (x) { return '<p class="small muted" style="margin-top:6px">' + (x.indexOf('תיקו') === 0 || x.indexOf('הסתברות התיקו') === 0 ? '* ' : '') + esc(x) + '</p>'; }).join('');
  return card('תחזית תוצאות', h, 'chart');
}
function vDraw() {
  var D = U.draw, ups = sortEv(S.evenings.filter(function (e) { return e.status === 'upcoming'; })), h = '';
  if (!ups.length) return card('', '<p class="muted">אין משחק קרוב. קבע משחק כדי להגריל קבוצות.</p><button class="btn block" data-act="newEv">קבע משחק חדש</button>');
  var ev = evOf(D.evId); if (!ev || ev.status !== 'upcoming') { ev = ups[0]; D.evId = ev.id; D.sel = null; D.res = null; }
  if (ups.length > 1) h += '<div class="seg">' + ups.map(function (e) { return '<button class="' + (e.id === ev.id ? 'on' : '') + '" data-act="drawEv" data-ev="' + e.id + '">' + fdate(e.date).slice(0, 5) + '</button>'; }).join('') + '</div>';
  h += pubCard(ev);
  var act = S.players.filter(function (p) { return p.active; });
  if (!D.sel) { D.sel = {}; act.forEach(function (p) { if (ev.attendance[p.id] === 'yes') D.sel[p.id] = 1; }); }
  var ids = act.filter(function (p) { return D.sel[p.id]; }).map(function (p) { return p.id; });
  h += '<div class="card"><h2>' + ic('users') + 'משתתפים בהגרלה (' + ids.length + ')</h2><div class="row wrap" style="margin-bottom:8px"><button class="btn sec sm" data-act="selYes">המאשרים</button><button class="btn sec sm" data-act="selAll">כולם</button><button class="btn sec sm" data-act="selNone">נקה</button></div><button class="btn block" style="margin-bottom:10px" data-act="pasteOpen">הדבקת רשימת משתתפים</button>' + act.map(function (p) { return '<button class="chipbtn ' + (D.sel[p.id] ? 'on' : '') + '" data-act="selP" data-id="' + p.id + '">' + esc(p.name) + (isPartial(p.id) ? ' 🟡' : '') + '</button>'; }).join('') + '</div>';
  var pm0 = ids.filter(isPartial), tm0 = ids.filter(function (i) { return pl(i).temp; });
  if (pm0.length) h += '<div class="warn">חסרים מדדים אצל ' + pm0.map(pn).map(esc).join(', ') + '. אפשר להגריל, אבל האיזון יהיה משוער. ' + pm0.map(function (i) { return '<button class="chipbtn" data-act="cmplOpen" data-id="' + i + '">השלמת ' + esc(pn(i)) + '</button>'; }).join('') + '</div>';
  if (tm0.length) h += '<div class="warn">דירוג זמני שעוד לא אושר: ' + tm0.map(pn).map(esc).join(', ') + '. ' + tm0.map(function (i) { return '<button class="chipbtn" data-act="tempOk" data-id="' + i + '">אישור ' + esc(pn(i)) + '</button>'; }).join('') + '</div>';
  h += '<div class="card"><div class="row sp"><b>מספר קבוצות</b><div class="step"><button data-act="kk" data-d="-1">−</button><b>' + D.k + '</b><button class="p" data-act="kk" data-d="1">+</button></div></div><button class="btn block" style="margin-top:12px" data-act="doDraw"' + (ids.length < D.k || D.busy ? ' disabled' : '') + '>' + (D.busy ? 'מחשב את כל החלוקות…' : D.res ? 'הגרלה חוזרת' : 'הגרל קבוצות') + '</button>' + (S.me.role === 'admin' ? '<button class="btn sec block" style="margin-top:8px" data-act="setOpen">הגדרות איזון והעדפות סגנון</button>' : '') + '</div>';
  if (D.res) h += drawResult(ev);
  return h;
}
function teamExplain(teams, ti, Rm) {
  var avg = function (ids, k) { return ids.reduce(function (s, id) { return s + Rm[id][k]; }, 0) / ids.length; };
  var others = teams.filter(function (_, i) { return i !== ti; }), d = C.MKEYS.map(function (k) { return { k: k, v: avg(teams[ti], k) - others.reduce(function (s, o) { return s + avg(o, k); }, 0) / others.length }; }).sort(function (a, b) { return b.v - a.v; });
  var strong = d.filter(function (x) { return x.v >= 0.2; }).slice(0, 2), weak = d.filter(function (x) { return x.v <= -0.2; }).slice(-2).reverse(), t = teams[ti];
  var n5 = t.filter(function (i) { return EN.levelOf(Rm[i].general) === 5; }).length, n4 = t.filter(function (i) { return EN.levelOf(Rm[i].general) === 4; }).length;
  var txt = !strong.length && !weak.length ? 'מאוזנת ביחס לשאר הקבוצות בכל המדדים.' : (strong.length ? 'חזקה יחסית ב' + strong.map(function (x) { return mname(x.k); }).join(' וב') : '') + (strong.length && weak.length ? ', ' : '') + (weak.length ? 'חלשה יחסית ב' + weak.map(function (x) { return mname(x.k); }).join(' וב') : '') + '.';
  var cnt = function (n) { return n === 0 ? 'אין' : n === 1 ? 'אחד' : n; };
  return esc(txt + ' שחקנים בדירוג 5: ' + cnt(n5) + '. בדירוג 4 או 4.5: ' + cnt(n4) + '.');
}
function fx(n) { return (Math.round(n * 10) / 10).toFixed(1); }
function constraintRows(ctx, E, T) {
  var rows = [], D = U.draw;
  var v5 = [], v4 = [];
  T.forEach(function (t, ti) { var c5 = t.filter(function (i) { return ctx.lvl[ctx.pidx[i]] === 5; }).length, c4 = t.filter(function (i) { return ctx.lvl[ctx.pidx[i]] === 4; }).length; if (c5 > 1) v5.push(D.colors[ti]); if (c4 > 1) v4.push(D.colors[ti]); });
  rows.push({ ok: !v5.length, hard: true, t: 'עד שחקן אחד בדירוג 5 בכל קבוצה' + (v5.length ? ' (חריגה: ' + v5.join(', ') + ')' : '') });
  rows.push({ ok: !v4.length, hard: true, t: 'עד שחקן אחד בדירוג 4 או 4.5 בכל קבוצה' + (v4.length ? ' (חריגה: ' + v4.join(', ') + ')' : '') });
  rows.push({ ok: !E.sizeViol, hard: true, t: 'גודל הקבוצות שווה ככל האפשר' });
  var cap = ctx.st.metricCap; if (cap) rows.push({ ok: !E.over.length, t: 'פער מצטבר של עד ' + cap + ' נקודות בכל מדד, לחמישה שחקנים' + (E.over.length ? ' (חריגה: ' + E.over.map(function (o) { return mname(o.metric) + ' ' + o.diff; }).join(', ') + ')' : '') });
  ctx.styles.forEach(function (st) { var n = E.pen[st.id] || 0; rows.push({ ok: n === 0, hard: st.mode === 'hard', t: st.label + (n ? ' (לא התקיים ' + n + ' פעמים)' : ''), id: st.id }); });
  return rows;
}
function drawResult(ev) {
  var D = U.draw, res = D.res, ctx = res.ctx, T = res.teams, h = '', eng = res.eng;
  var E = EN.evaluate(ctx, T), best = eng ? eng.eval : null, n = [].concat.apply([], T).length, cert = certainty([].concat.apply([], T));
  if (D.note) h += '<div class="warn">' + D.note + '</div>';
  // שקיפות החיפוש
  var tr = '';
  if (eng) {
    tr += eng.method === 'exhaustive'
      ? '<div class="frow"><span>סוג החיפוש</span><b>חיפוש מלא</b></div><div class="small muted">' + (eng.estPartitions && Math.round(eng.estPartitions) > eng.leaves ? 'מתוך ' + Math.round(eng.estPartitions).toLocaleString('he-IL') + ' חלוקות אפשריות (ללא הבחנה בצבעים), ' + eng.leaves.toLocaleString('he-IL') + ' אינן נפסלות מראש במגבלות הכוכבים, וכולן נבדקו. ' : 'נבדקו כל ' + eng.leaves.toLocaleString('he-IL') + ' החלוקות האפשריות (ללא הבחנה בצבעים). ') + eng.legal.toLocaleString('he-IL') + ' מהן עומדות בכל המגבלות הקשיחות. זמן: ' + eng.ms + ' מ"ש.</div>'
      : '<div class="frow"><span>סוג החיפוש</span><b>חיפוש חלקי</b></div><div class="small muted">מספר החלוקות האפשריות גדול (כ-' + eng.estPartitions.toExponential(1).replace('e+', '×10^') + '), ולכן הופעל חיפוש עם מגבלת זמן (' + eng.leaves.toLocaleString('he-IL') + ' בדיקות). לא הוכחה אופטימליות מוחלטת, וההרכב הוא הטוב ביותר שנמצא.</div>';
    if (best) {
      var dg = E.gapPts - best.gapPts, same = E.cost <= best.cost + 1e-9;
      tr += '<div class="small" style="margin-top:6px">' + (same ? (eng.infeasible ? (eng.method === 'exhaustive' ? 'מבין כל החלוקות שנבדקו, זו החלוקה עם החריגה המינימלית מהמגבלות ואחריה האיזון הטוב ביותר (הוכח בחיפוש מלא).' : 'זו החלוקה עם החריגה הקטנה ביותר והאיזון הטוב ביותר שנמצאו בחיפוש (ללא הוכחת אופטימליות).') : eng.method === 'exhaustive' ? 'רמת האיזון: הטובה ביותר שקיימת. אין חלוקה חוקית עם איזון טוב יותר (הוכח בחיפוש מלא).' : 'רמת האיזון: הטובה ביותר שנמצאה בחיפוש (ללא הוכחת אופטימליות).') : 'רמת האיזון: פחות מאוזן מהפתרון הטוב ביותר שנמצא. הפער בציון הכוח ' + fx(E.gapPts) + ' לעומת ' + fx(best.gapPts) + (dg > 0.05 ? ' (מעט פחות מאוזן)' : ', והפרש האיזון קטן') + '.') + '</div>';
    }
  } else tr += '<div class="small muted">ההרכב שונה ידנית אחרי ההגרלה, ולכן אין השוואה לפתרון האופטימלי. אפשר להריץ אופטימיזציה מחדש לכולם.</div>';
  tr += '<div class="small" style="margin-top:6px">רמת ודאות לגבי האיזון: <b>' + cert.level + '</b>' + (cert.miss ? '. חסרים ' + cert.miss + ' מדדים אצל ' + cert.who.map(function (i) { return esc(pn(i)); }).join(', ') + ' והם הוחלפו באומדן זהיר מתוך מדד קרוב או מהדירוג הכללי (🟡), לא באפס. ' + cert.who.map(function (i) { return '<button class="chipbtn" data-act="cmplOpen" data-id="' + i + '">השלמת ' + esc(pn(i)) + '</button>'; }).join('') : ' (כל המדדים ידועים).') + '</div>';
  var adjN = [].concat.apply([], T).filter(function (i) { return ctx.adj[ctx.pidx[i]]; }).length;
  tr += '<div class="small muted" style="margin-top:6px">' + (S.learning && S.learning.on && S.learning.draw ? 'האיזון מחושב מהדירוג הלומד לכל יכולת, חסום ל-' + S.learning.maxShift + ' כוכב מהדירוג הרשמי. מגבלות הכוכבים נקבעות לפי הדירוג הרשמי בלבד, והדירוג הרשמי לא משתנה.' : adjN ? 'בחישוב נלקחו בחשבון גם הדירוג המחושב של ' + adjN + ' שחקנים (התאמה קטנה, עד ±3 נקודות לשחקן, רק למי ששיחק 3 ערבים או יותר). הדירוג הרשמי לא משתנה.' : 'עדיין אין מספיק נתוני ביצועים לשילוב בחישוב (נדרשים 3 ערבים לשחקן). האיזון מבוסס על הדירוגים בלבד.') + '</div>';
  if (eng && eng.infeasible) h += '<div class="warn err">לא קיימת חלוקה שעומדת בכל המגבלות הקשיחות (נבדקו ' + eng.leaves.toLocaleString('he-IL') + ' חלוקות). ' + C.globalConflict((function () { var o = {}; res.ids.forEach(function (i) { o[i] = R(i); }); return o; })(), res.ids, D.k).map(esc).join(' ') + ' מוצגת החלוקה הקרובה ביותר, והחריגה מסומנת. אין שינוי אוטומטי בדירוגים. שמירה אפשרית רק באישור מפורש שלך.</div>';
  if (E.predGapPts != null) tr += '<div class="small muted" style="margin-top:6px">התאמה צפויה בין שחקנים הוכנסה לחישוב רק כשובר שוויון בין הרכבים שקולים באיזון הדירוגים: פער הכוח הצפוי ' + fx(E.predGapPts) + ' (פער הדירוגים ' + fx(E.gapPts) + '). היא חסומה ואינה מקרבת שילוב רק כי הצליח בעבר.</div>';
  h += '<div id="drawres" class="small muted center" style="margin-bottom:8px;scroll-margin-top:12px">טיוטה שעוד לא נשמרה</div>' + card('שקיפות ההגרלה', tr, 'chart');
  // השוואת מצב לפני ואחרי: החלפה ידנית או ביטול השתתפות, ממתינים לאישור
  if (D.pend) h += pendHtml();
  var sc = E.scores;
  h += '<div class="card"><div class="frow"><span>פער בין הקבוצה החזקה לחלשה</span><b>' + fx(E.gapPts) + ' מתוך 100</b></div>' + (D.swap ? '<div class="small" style="margin-top:6px">ההחלפה האחרונה: הפער ' + (D.swap.g1 < D.swap.g0 - 0.05 ? 'הצטמצם' : D.swap.g1 > D.swap.g0 + 0.05 ? 'גדל' : 'כמעט לא השתנה') + ' (' + fx(D.swap.g0) + ' ← ' + fx(D.swap.g1) + ').</div>' : '') + '</div>';
  var rows = constraintRows(ctx, E, T);
  if (E.over.length) h += '<div class="warn">' + (eng && best && best.over.length ? (eng.method === 'exhaustive' ? 'לא קיימת חלוקה שעומדת בסף בכל המדדים (הוכח בחיפוש מלא). ' : 'לא נמצאה חלוקה שעומדת בסף בכל המדדים. ') + 'הסיבה: הרכב המשתתפים הערב אינו מתחלק שווה ב' + best.over.map(function (o) { return mname(o.metric); }).join(' וב') + '.' : 'ההרכב המוצג חורג מהסף. קיימת חלוקה מאוזנת יותר, ואפשר לחזור אליה באופטימיזציה מחדש.') + '</div>';
  h += card('מגבלות והעדפות', rows.map(function (r) { return '<div class="frow"><span>' + (r.ok ? '✅' : (r.hard ? '❌' : '⚠️')) + ' ' + esc(r.t) + '</span><span class="small muted">' + (r.hard ? 'קשיחה' : 'גמישה') + '</span></div>'; }).join(''), 'list');
  T.forEach(function (t, ti) {
    h += '<div class="team"><div class="th" style="background:' + tcol(D.colors[ti]) + '">' + jersey() + '<span class="grow">' + D.colors[ti] + '</span><span class="small">כוח ' + fx(sc[ti]) + '/100 · ' + t.length + ' שחקנים</span></div><div class="tb">' + t.map(function (i) { return '<div class="tp ' + (D.pick && D.pick.t === ti && D.pick.id === i ? 'sel' : '') + '" data-act="pick" data-t="' + ti + '" data-id="' + i + '" style="cursor:pointer">' + avatar(pl(i)) + '<span class="grow" style="font-weight:700">' + esc(pn(i)) + (isPartial(i) ? ' 🟡' : '') + '</span>' + stars(R(i).general) + '<button class="chipbtn" style="margin-inline-start:8px" data-act="dropP" data-t="' + ti + '" data-id="' + i + '" aria-label="ביטול השתתפות">✕</button></div>'; }).join('') + '<div class="small muted" style="padding:8px 0 2px">' + teamExplain(T, ti, Object.assign({}, (function () { var o = {}; S.players.forEach(function (p) { o[p.id] = R(p.id); }); return o; })())) + '</div></div></div>';
  });
  h += '<div class="small muted center" style="margin:-4px 0 10px">להחלפה ידנית: לחץ על שחקן ואז על שחקן בקבוצה אחרת. ✕ מבטל השתתפות. כל שינוי מוצג לפני ואחרי ונשמר רק באישורך.</div>';
  var out0 = S.players.filter(function (p) { return p.active && res.ids.indexOf(p.id) < 0; });
  if (out0.length) h += card('הוספת משתתף', '<div class="grid2"><select data-chg="addP"><option value="">בחר שחקן</option>' + out0.map(function (p) { return '<option value="' + p.id + '"' + (U.f.addP === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select><select data-chg="addT">' + D.colors.slice(0, T.length).map(function (c, i) { return '<option value="' + i + '"' + (String(U.f.addT || 0) === String(i) ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div><button class="btn sec block" style="margin-top:8px" data-act="addToTeam">הצגת לפני ואחרי</button>', 'users');
  h += predCard(T, D.colors);
  // חלופות
  if (eng && eng.alts && eng.alts.length > 1) {
    h += card('חלופות להחלטתך', eng.alts.map(function (a, i) {
      var cur = EN.keyOf(a.teams) === EN.keyOf(T), dg = a.ev.gapPts - eng.eval.gapPts, di = a.ev.imb - eng.eval.imb, eq = dg < 0.13 && di < 0.2;
      return '<div style="padding:8px 0;border-bottom:1px solid var(--bd)"><div class="row sp"><b>' + esc(a.title) + '</b>' + (cur ? '<span class="small">מוצגת עכשיו</span>' : '<button class="chipbtn" data-act="altPick" data-i="' + i + '">בחירה</button>') + '</div><div class="small muted">פער כוח ' + fx(a.ev.gapPts) + ' · אי-איזון מדדים ' + fx(a.ev.imb) + (a.ev.soft ? ' · קנס סגנון ' + a.ev.soft : '') + '</div>' + (i ? '<div class="small">' + (eq ? 'איזון דומה לטובה ביותר' : 'פחות מאוזנת: פער כוח גבוה ב-' + fx(Math.max(0, dg)) + ' נקודות מהחלופה הטובה ביותר') + '.</div>' : '<div class="small">נקודת הייחוס להשוואה.</div>') + '</div>';
    }).join(''), 'list');
  }
  // השוואת כוחות
  var cm = '<div class="legend">' + T.map(function (t, i) { return '<span><span class="dot" style="background:' + tcol(D.colors[i]) + '"></span> ' + D.colors[i] + '</span>'; }).join('') + '</div>';
  C.METRICS.forEach(function (m, mi) { var j = EN.MK.indexOf(m[0]); cm += '<div class="cmp"><div class="lab">' + m[1] + '</div>' + T.map(function (t, i) { var av = E.means[i][j]; return '<div class="b"><div class="bar"><i style="width:' + (av * 20) + '%;background:' + tcol(D.colors[i]) + '"></i></div><span>' + av.toFixed(1) + '</span></div>'; }).join('') + '</div>'; });
  cm = cm.replace('</div>', '</div>' + '<div class="cmp"><div class="lab">ציון כוח כולל (מתוך 100)</div>' + T.map(function (t, i) { return '<div class="b"><div class="bar"><i style="width:' + sc[i] + '%;background:' + tcol(D.colors[i]) + '"></i></div><span>' + fx(sc[i]) + '</span></div>'; }).join('') + '</div>');
  h += card('השוואת כוחות (ממוצע לשחקן)', cm, 'chart');
  h += '<div class="grid2"><button class="btn sec" data-act="reColors">הגרלת צבעים מחדש</button><button class="btn sec" data-act="doShuffle">ערבוב חוזר (הרכב שונה)</button></div><div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="doDraw">אופטימיזציה מחדש לכולם</button>' + (D.flex ? '<button class="btn sec" data-act="flexOff">חזרה לאופטימלי בלבד</button>' : '<button class="btn sec" data-act="flexOn">אישור חלוקה קרובה לאופטימלית</button>') + '</div><div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="copyDraw">העתקה</button><button class="btn sec" data-act="shareDraw">שיתוף בוואטסאפ</button></div><div class="grid2" style="margin-top:8px"><button class="btn" data-act="saveDraw">' + (ev.pub && ev.pub.state === 'published' ? 'שמירת התיקון' : 'שמירה והמשך לאישור') + '</button><button class="btn sec" data-act="drawDrop">סגירה בלי שמירה</button></div><div class="small muted center" style="margin-top:8px">בשיתוף לא נחשפים דירוגים.</div>';
  return h;
}
function pendHtml() {
  var D = U.draw, P = D.pend, ctxA = drawCtx(P.ids, D.k), Eb = EN.evaluate(D.res.ctx, D.res.teams), Ea = EN.evaluate(ctxA, P.teams), h = '';
  h += '<div class="frow"><span>ציון כוח' + '</span><b class="small">לפני ← אחרי</b></div>';
  P.teams.forEach(function (t, i) { h += '<div class="frow"><span>' + D.colors[i] + '</span><b>' + fx(Eb.scores[i]) + ' ← ' + fx(Ea.scores[i]) + '</b></div>'; });
  h += '<div class="frow"><span>פער חזק-חלש</span><b>' + fx(Eb.gapPts) + ' ← ' + fx(Ea.gapPts) + '</b></div><div class="frow"><span>אי-איזון מדדים</span><b>' + fx(Eb.imb) + ' ← ' + fx(Ea.imb) + '</b></div>';
  var w = [];
  if (Ea.hv45 > Eb.hv45) w.push('ההחלפה מפרה את מגבלת שחקן אחד בדירוג 5 ושחקן אחד בדירוג 4 או 4.5 בקבוצה');
  Ea.over.forEach(function (o) { var was = Eb.over.filter(function (q) { return q.metric === o.metric; })[0]; if (!was || o.diff > was.diff) w.push('חריגה מסף האיזון ב' + mname(o.metric) + ': פער מצטבר ' + o.diff); });
  if (Ea.sizeViol && !Eb.sizeViol) w.push('גודל הקבוצות לא שווה ככל האפשר');
  if (Ea.hvStyle > Eb.hvStyle) w.push('העדפה קשיחה שהוגדרה אינה מתקיימת');
  if (Ea.soft > Eb.soft) w.push('קנס ההעדפות הגמישות עולה (' + Eb.soft + ' ← ' + Ea.soft + ')');
  h += w.map(function (x) { return '<div class="warn err">' + x + '</div>'; }).join('');
  h += (Ea.cost < Eb.cost ? '<div class="small" style="margin-top:6px">השינוי משפר את האיזון.</div>' : Ea.cost > Eb.cost ? '<div class="small" style="margin-top:6px">השינוי מקטין את האיזון.</div>' : '');
  if (P.sugg) h += '<div class="small" style="margin-top:8px"><b>החלפה מינימלית מוצעת:</b> ' + esc(pn(P.sugg.a)) + ' ↔ ' + esc(pn(P.sugg.b)) + ': הפער ' + fx(Ea.gapPts) + ' ← ' + fx(P.sugg.ev.gapPts) + '. <button class="chipbtn" data-act="pendSuggApply">החלה</button></div>';
  else if (P.suggTried) h += '<div class="small muted" style="margin-top:8px">לא נמצאה החלפה בודדת שמשפרת את האיזון.</div>';
  h += '<div class="grid2" style="margin-top:10px"><button class="btn" data-act="pendOk">אישור השינוי</button><button class="btn sec" data-act="pendNo">ביטול</button></div><div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="pendSugg">הצעת החלפה מינימלית</button><button class="btn sec" data-act="doDraw">אופטימיזציה מחדש לכולם</button></div>';
  return card(P.title, h, 'alert');
}

/* ---------- חדשות השכונה: כתבות, מדור השבוע וארכיון ---------- */
var LVL = [['mild', 'קליל'], ['hood', 'מצחיק'], ['wild', 'עקיצות חבריות']];
var NST = { draft: 'ממתינה לאישור', approved: 'מאושרת, טרם פורסמה', scheduled: 'מתוזמנת לפרסום', published: 'מפורסמת' };
var NTYPE = { pre: 'כתבת טרום־משחק', post: 'סיכום הערב' };
function newsEvs() { return sortEv(S.evenings.filter(function (e) { return e.teams.length; }), true); }
function newsOf(ev) { // ערב ישן מגיע עם כותרת בלבד. הטקסט המלא נטען לפי בקשה
  var n = ev.news || {}, c = U.news.cache[ev.id], need = ['pre', 'post'].some(function (t) { return n[t] && !n[t].blocks; });
  if (!need) return n; if (c && c.rev === S.rev) return c.news;
  if (U.news.busy !== ev.id) { U.news.busy = ev.id; call('GET', '/api/evenings/' + ev.id + '/news').then(function (r) { U.news.busy = null; if (r.status === 200) { U.news.cache[ev.id] = { rev: S.rev, news: r.data.news }; render(); } }); }
  return null;
}
function vNews() {
  var tabs = [['articles', 'כתבות'], ['week', 'מדור השבוע'], ['archive', 'ארכיון']], cur = U.sub.news || 'articles';
  return seg(tabs, cur, 'news') + ({ articles: vArticles, week: vWeek, archive: vArchive })[cur]();
}
function vArticles() {
  var evs = newsEvs(), h = ''; if (!evs.length) return card('חדשות השכונה', '<p class="muted">הכתבה הראשונה תופיע אחרי שיפורסמו הרכבים.</p>', 'news');
  var ev = evOf(U.news.ev); if (!ev || !ev.teams.length) { ev = evs.filter(function (e) { return e.status === 'upcoming'; }).pop() || evs[0]; U.news.ev = ev.id; }
  if (evs.length > 1) h += '<select data-chg="newsEv" aria-label="בחירת ערב" style="margin-bottom:10px">' + evs.map(function (e) { return '<option value="' + e.id + '"' + (e.id === ev.id ? ' selected' : '') + '>יום ' + dname(e.date) + ', ' + fdate(e.date) + (e.status === 'played' ? '' : ' (קרוב)') + '</option>'; }).join('') + '</select>';
  var n = newsOf(ev); if (!n) return h + card('', '<p class="muted">טוען את הכתבות…</p>');
  var order = ev.status === 'played' ? ['post', 'pre'] : ['pre'];
  order.forEach(function (t) { h += n[t] ? articleCard(ev, t, n[t]) : isAdmin() ? card(NTYPE[t], '<p class="muted small">' + (t === 'pre' ? 'לא נכתבה כתבת טרום־משחק לערב הזה.' : 'עדיין לא נכתב סיכום לערב הזה.') + '</p>' + (t === 'post' || ev.status !== 'played' ? '<button class="btn block" data-act="nDo" data-t="' + t + '" data-a="generate">כתיבה עכשיו</button>' : ''), 'news') : ''; });
  if (!isAdmin() && !n.pre && !n.post) h += card('', '<p class="muted">לערב הזה עדיין לא פורסמה כתבה.</p>');
  return h + card('ההרכבים', ev.status === 'played' ? lastBlock(ev) + teamsBlock(ev) : publishedBlock(ev), 'users');
}
function artHtml(a, mode) {
  return window.ShareFormatter.sections(a, mode).map(function (s) {
    if (s.kind === 'title') return '<h3 class="nt">' + esc(s.text) + '</h3>'; if (s.kind === 'text') return '<p class="np">' + esc(s.text) + '</p>';
    if (s.kind === 'list') return '<div class="ng"><b>' + esc(s.head) + '</b>' + s.lines.map(function (l) { return '<div class="nl">' + esc(l) + '</div>'; }).join('') + '</div>';
    var p = function (x, c) { return x ? '<p class="np' + (c ? ' ' + c : '') + '">' + esc(x) + '</p>' : ''; };
    return '<div class="nteam" style="border-inline-start-color:' + tcol(s.color) + '"><div class="nth"><b style="color:' + tcol(s.color) + '">' + esc(s.color) + '</b>' + (s.title ? ' · ' + esc(s.title) : '') + '</div><div class="small muted">' + s.pids.map(pn).map(esc).join(', ') + '</div>' + p(s.pro, 'pro') + p(s.hum) + p(s.challenge) + s.players.map(function (l) { return '<div class="nl">' + esc(l) + '</div>'; }).join('') + p(s.combos.concat(s.facts).join(' ')) + p(s.close) + '</div>';
  }).join('');
}
var KIND = { title: 'כותרת', intro: 'פתיחה', teamtitle: 'כותרת הקבוצה', teampro: 'ניתוח מקצועי', teamhum: 'תיאור הומוריסטי', challenge: 'האתגר', combo: 'שילוב', fact: 'עובדה מהרישום', teamclose: 'משפט סיום לקבוצה', balance: 'הסבר האיזון', balhum: 'על האיזון, בהומור', close: 'סיום', line: 'שורה' };
function editHtml(a, mode) {
  var last = null;
  return '<p class="small muted">אפשר לערוך כל משפט, או לבקש ניסוח אחר למשפט אחד. משפט שאינו של שחקן אפשר לרוקן, והוא לא יופיע.</p>' + a.blocks.filter(function (b) { return a.type === 'pre' || b.s === mode; }).map(function (b) {
    var hd = b.color && b.color !== last && a.type === 'pre' ? '<div class="nth" style="color:' + tcol(b.color) + ';margin-top:12px">' + esc(b.color) + '</div>' : ''; last = b.color || last;
    var v = U.news.ed[b.id] != null ? U.news.ed[b.id] : b.text;
    return hd + '<div class="ned"><div class="row sp"><span class="small muted">' + (b.pid ? esc(pn(b.pid)) : esc(b.group || KIND[b.k] || '')) + (b.edited ? ' · נערך' : '') + '</span>' + (b.s === 'hum' && b.id !== 'when' && !/^s\d/.test(b.id) ? '<button class="chipbtn" data-act="nRoll" data-t="' + a.type + '" data-b="' + esc(b.id) + '">ניסוח אחר</button>' : '') + '</div><textarea data-ned="' + esc(b.id) + '" rows="2">' + esc(v) + '</textarea></div>';
  }).join('') + '<div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="nEditOff">סגירה בלי שמירה</button><button class="btn" data-act="nSave" data-t="' + a.type + '">שמירת השינויים</button></div>';
}
function articleCard(ev, t, a) {
  var adm = isAdmin(), mode = t === 'post' ? (U.news.mode || 'hum') : null, h = '', b = function (act, label, cls, x) { return '<button class="btn ' + (cls || 'sec') + '" data-act="nDo" data-t="' + t + '" data-a="' + act + '"' + (x || '') + '>' + label + '</button>'; };
  var editing = adm && U.news.edit === t, modeSeg = t === 'post' ? '<div class="seg"><button class="' + (mode === 'hum' ? 'on' : '') + '" data-act="nMode" data-m="hum">סיכום הומוריסטי</button><button class="' + (mode === 'pro' ? 'on' : '') + '" data-act="nMode" data-m="pro">סיכום מקצועי</button></div>' : '';
  if (!adm) return card(NTYPE[t], modeSeg + artHtml(a, mode) + '<div class="small muted" style="margin:8px 0">פורסמה ב-' + fil(a.publishedAt) + (a.updatedAt ? ' · עודכנה ב-' + fil(a.updatedAt) : '') + '</div>' + shareRow(t), 'news');
  h += '<div class="frow"><span>מצב</span><b>' + NST[a.state] + (a.state === 'scheduled' ? ' · ' + fil(a.publishAt) : '') + '</b></div><div class="small muted">גרסה ' + a.version + ' · הרכב מספר ' + a.drawVersion + ' · נכתבה ב-' + fil(a.updatedAt) + (a.isLive ? (a.liveVersion === a.version ? ' · גלויה לשחקנים' : ' · השחקנים רואים עדיין את גרסה ' + a.liveVersion) : ' · לא גלויה לשחקנים') + '</div>';
  if (a.stale) h += '<div class="warn" style="margin-top:8px">' + (t === 'pre' ? 'ההרכב השתנה מאז שהכתבה נכתבה.' : 'הנתונים או ההצבעות השתנו מאז שהסיכום נכתב.') + ' יש ליצור גרסה מעודכנת.<button class="btn sm block" style="margin-top:8px" data-act="nDo" data-t="' + t + '" data-a="generate">כתיבה מחדש לפי הנתונים</button></div>';
  if (editing) return card(NTYPE[t], h + modeSeg + editHtml(a, mode), 'news');
  var lv = U.news.level || a.level; h += '<label class="f">רמת ההומור</label><div class="seg">' + LVL.map(function (l) { return '<button class="' + (lv === l[0] ? 'on' : '') + '" data-act="nLevel" data-v="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div>';
  h += '<button class="btn block" data-act="nDo" data-t="' + t + '" data-a="generate" data-more="1">תצחיק אותי יותר</button><div class="small muted center" style="margin:6px 0 10px">ניסוח חדש לכל הכתבה. ההרכבים והנתונים לא משתנים.</div>';
  h += modeSeg + '<div class="art">' + artHtml(a, mode) + '</div><div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="nEdit" data-t="' + t + '">עריכת הטקסט</button>' + (a.canBack ? b('back', 'לגרסה הקודמת') : '<span></span>') + '</div>';
  h += '<div style="margin-top:8px">';
  if (a.state === 'draft' && !a.stale) h += b('approve', 'אישור הכתבה', 'block');
  if (a.state === 'approved' || a.state === 'scheduled') {
    if (t === 'pre' && ev.pub && ev.pub.state !== 'published') h += '<p class="small muted">הכתבה מאושרת ותיחשף יחד עם ההרכבים.</p>';
    else h += b('publish', 'פרסום עכשיו', 'block');
    if (t === 'post') h += '<label class="f">פרסום במועד אחר</label><div class="grid2"><input type="date" data-chg="nd" value="' + esc(U.f.nd || ev.date) + '"><input type="time" data-chg="nt" value="' + esc(U.f.nt || '') + '"></div><button class="btn sec block" style="margin-top:8px" data-act="nSched">קביעת מועד</button>';
    h += b('unapprove', 'ביטול האישור', 'sec block', ' style="margin-top:8px"');
  }
  if (a.isLive) h += b('hide', 'הסתרה מהשחקנים', 'danger block', ' style="margin-top:8px"');
  return card(NTYPE[t], h + '</div>' + '<div style="margin-top:10px">' + shareRow(t) + '</div>', 'news');
}
function shareRow(t) { return '<button class="btn sec block" data-act="nShare" data-t="' + t + '">שיתוף: וואטסאפ, העתקה או תמונה</button>'; }
// מדור השבוע: רק ממה שנרשם. לכל פריט מצוין גודל המדגם
function vWeek() {
  var ev = lastPlayed(), h = '', arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights; });
  if (!ev || !arr.length) return card('מדור השבוע', '<p class="muted">המדור יתמלא אחרי הערב הראשון בעונה.</p>', 'trophy');
  var c = ev.mvpCounts || {}, mx = Math.max.apply(0, Object.keys(c).map(function (i) { return c[i]; }).concat([0])), pw = Object.keys(c).filter(function (i) { return mx && c[i] === mx; }), why = mx + ' קולות של חברים';
  if (!pw.length) { var rs = [].concat.apply([], ev.teams.map(function (t) { return t.pids.map(function (i) { var s = ev.stats[i] || {}; return { id: i, v: (s.goals || 0) + (s.assists || 0) }; }); })), mv = Math.max.apply(0, rs.map(function (r) { return r.v; })); if (mv) { pw = rs.filter(function (r) { return r.v === mv; }).map(function (r) { return r.id; }); why = mv + ' שערים ובישולים. עדיין אין הצבעות'; } }
  h += card('שחקן השבוע', pw.length ? pw.map(function (i) { return '<div class="pl" data-act="player" data-id="' + i + '">' + avatar(pl(i)) + '<div class="grow"><div class="nm">' + esc(pn(i)) + '</div></div></div>'; }).join('') + '<p class="small muted">' + why + ' · ערב ' + fdate(ev.date) + '</p>' : '<p class="muted small">עדיין אין הצבעות או נתונים לערב האחרון.</p>', 'trophy');
  var up = arr.filter(function (x) { var p = S.perf && S.perf.players[x.pid]; return (x.form && x.form.state === 'up') || (p && p.trend && p.trend.status === 'ok' && p.trend.value === 'up'); });
  h += card('במגמת שיפור', up.length ? up.map(function (x) { return '<div class="frow" data-act="player" data-id="' + x.pid + '"><span>' + esc(x.name) + '</span><span class="small muted">' + x.nights + ' ערבים</span></div>'; }).join('') : '<p class="muted small">מגמה מוצגת רק אחרי ארבעה ערבים לשחקן. ' + (Math.max.apply(0, arr.map(function (x) { return x.nights; })) < 4 ? 'עדיין אין מספיק נתונים.' : 'כרגע אין שחקן עם עלייה ברורה.') + '</p>', 'chart');
  var best = function (k) { var m = 0, o = []; arr.forEach(function (x) { x.history.forEach(function (q) { if (q[k] > m) { m = q[k]; o = [x.name + ' (' + fdate(q.date).slice(0, 5) + ')']; } else if (m && q[k] === m) o.push(x.name + ' (' + fdate(q.date).slice(0, 5) + ')'); }); }); return m ? '<b>' + m + '</b> · ' + o.map(esc).join(', ') : '<span class="muted small">אין עדיין</span>'; };
  var pe = seasonEvs().filter(function (e) { return e.status === 'played' && e.teams.length; }), gs = pe.map(function (e) { return { d: e.date, g: Object.keys(e.stats).reduce(function (z, i) { return z + (e.stats[i].goals || 0); }, 0) }; }).sort(function (a, b) { return b.g - a.g; })[0];
  h += card('שיאי העונה' + seasonTag(), fr('הכי הרבה שערים לשחקן בערב', best('g')) + fr('הכי הרבה בישולים לשחקן בערב', best('a')) + fr('הערב עם הכי הרבה שערים', gs && gs.g ? '<b>' + gs.g + '</b> · ' + fdate(gs.d) : '<span class="muted small">אין עדיין</span>') + '<p class="small muted">מתוך ' + pe.length + (pe.length === 1 ? ' ערב. כל שיא הוא עדיין שיא ראשון.' : ' ערבים.') + '</p>', 'trophy');
  var seen = {}, ps = []; Object.keys(S.perf ? S.perf.players : {}).forEach(function (id) { var bp = S.perf.players[id].bestPartners; if (bp && bp.status === 'ok') bp.list.forEach(function (x) { var k = [id, x.pid].sort().join('|'); if (!seen[k]) { seen[k] = 1; ps.push({ a: id, b: x.pid, n: x.nights, s: x.score, c: x.certainty }); } }); }); ps.sort(function (a, b) { return b.s - a.s; });
  var tg = ALL.pairs.filter(function (q) { return q.nights >= 2; }).sort(function (a, b) { return b.nights - a.nights || b.wins - a.wins; }).slice(0, 5);
  h += card('צמדים מעניינים', ps.length ? ps.slice(0, 5).map(function (q) { return '<div class="frow"><span>' + esc(pn(q.a)) + ' + ' + esc(pn(q.b)) + '</span><span class="small muted">' + q.n + ' ערבים · ' + CERT[q.c] + '</span></div>'; }).join('') + '<p class="small muted">צמדים שהקבוצות שלהם הצליחו מעל הצפוי לפי כוחן.</p>' : tg.length ? tg.map(function (q) { return '<div class="frow"><span>' + esc(pn(q.a)) + ' + ' + esc(pn(q.b)) + '</span><span class="small muted">' + q.nights + ' ערבים יחד</span></div>'; }).join('') + '<p class="small muted">אלה הצמדים ששיחקו יחד הכי הרבה. עדיין אין מספיק ערבים כדי לומר אילו מהם מצליחים.</p>' : '<p class="muted small">עדיין אין צמדים ששיחקו יחד יותר מערב אחד.</p>', 'users');
  return h + card('מלכי השערים והבישולים' + seasonTag(), kingsBlock() + '<button class="btn sec sm block" style="margin-top:10px" data-act="shareKings">שיתוף הטבלה</button>', 'trophy');
}
function vArchive() {
  var evs = newsEvs(), r = evs.map(function (e) { var n = e.news || {}, l = []; ['post', 'pre'].forEach(function (t) { if (n[t]) l.push('<div class="small"><span class="muted">' + NTYPE[t] + (isAdmin() && !n[t].isLive ? ' (' + NST[n[t].state] + ')' : '') + ':</span> ' + esc(n[t].title) + '</div>'); });
    return '<div style="padding:10px 0;border-bottom:1px solid var(--bd);cursor:pointer" data-act="nGo" data-ev="' + e.id + '"><b>יום ' + dname(e.date) + ', ' + fdate(e.date) + '</b>' + (l.join('') || '<div class="small muted">הרכבים בלבד</div>') + '</div>'; }).join('');
  return card('כתבות והרכבים לפי תאריך', r || '<p class="muted">הארכיון ריק.</p>', 'cal');
}
function newsTeaser() {
  var l = null; S.evenings.forEach(function (e) { ['pre', 'post'].forEach(function (t) { var a = e.news && e.news[t], at = a && a.publishedAt; if (a && (isAdmin() ? a.isLive : true) && at && (!l || at > l.at)) l = { at: at, ev: e.id, t: t, title: a.title }; }); });
  return l ? card('חדשות השכונה', '<div style="font-weight:700;margin-bottom:8px">' + esc(l.title) + '</div><button class="btn sec sm block" data-act="nGo" data-ev="' + l.ev + '">לכתבה המלאה</button>', 'news') : '';
}
// תמונה לשיתוף: כל טקסט, בעיצוב האתר. שורה בין כוכביות מוצגת כמודגשת
function textImage(sub, txt, file) {
  var W = 1080, pad = 70, c = document.createElement('canvas'), x = c.getContext('2d'), N = '38px Heebo, Arial, sans-serif', B = '800 42px Heebo, Arial, sans-serif', lines = []; c.width = W; x.direction = 'rtl';
  txt.split('\n').forEach(function (par) {
    if (/^הליגה:|^https?:/.test(par.trim())) return; if (!par.trim()) { lines.push({ t: '', b: 0 }); return; }
    var bold = /\*[^*]+\*/.test(par) && par.trim().length < 90; x.font = bold ? B : N; var cur = ''; par.replace(/\*/g, '').split(' ').forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > W - 2 * pad && cur) { lines.push({ t: cur, b: bold }); cur = w; } else cur = t; }); lines.push({ t: cur, b: bold });
  });
  while (lines.length && !lines[lines.length - 1].t) lines.pop();
  var H = Math.max(900, 330 + lines.length * 56 + 120); c.height = H; x = c.getContext('2d');
  var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1a12'); g.addColorStop(1, '#14452a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#4ADE80'; x.fillRect(0, 0, W, 14); x.direction = 'rtl'; x.textAlign = 'right';
  x.font = '800 74px Heebo, Arial, sans-serif'; x.fillStyle = '#fff'; x.fillText('התקפה אחרונה זון', W - pad, 150);
  x.font = '600 40px Heebo, Arial, sans-serif'; x.fillStyle = '#4ADE80'; x.fillText(sub, W - pad, 222); x.fillStyle = '#2f6f4a'; x.fillRect(pad, 258, W - 2 * pad, 3);
  lines.forEach(function (l, i) { x.font = l.b ? B : N; x.fillStyle = l.b ? '#4ADE80' : '#EAF6EE'; x.fillText(l.t, W - pad, 330 + i * 56); });
  return c;
}
function shareImage(sub, txt, file) {
  textImage(sub, txt).toBlob(function (bl) {
    if (!bl) { toast('הטקסט ארוך מדי לתמונה אחת', true); return; } var f = new File([bl], file + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () { });
    else { var u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = file + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
    toast('התמונה מוכנה');
  }, 'image/png');
}
function openShare(title, sub, text, file) { U.modal = { t: 'share', title: title, sub: sub, text: text, file: file }; render(); }

/* ---------- מאפיינים אישיים, תמונות ודירוג מחושב ---------- */
var PHOTOS = {}, PHSIG = '';
function syncPhotos() { var sig = S ? S.players.map(function (p) { return p.photoV ? p.id + p.photoV : ''; }).join('') : ''; if (sig === PHSIG) return; PHSIG = sig; if (!sig) { PHOTOS = {}; return; } call('GET', '/api/photos').then(function (r) { if (r.status === 200) { PHOTOS = r.data.photos; if (!U.news.edit) render(); } }); }
function traitChips(l) { return l.map(function (t) { return '<span class="chipbtn" style="cursor:default">' + esc(t.text) + (t.pub === false ? ' (פרטי)' : '') + '</span>'; }).join(''); }
function profileCard(p) {
  var f = p.profile || {}, tr = isAdmin() ? p.auto || [] : f.traits || [], h = '', r = function (l, v) { return v ? fr(l, '<b>' + esc(v) + '</b>') : ''; };
  h += r('כינוי', f.nick) + r('עמדה', f.position) + r('סגנון משחק', f.style) + r('נקודות חוזק', f.strengths) + (isAdmin() ? r('נקודות לשיפור (פרטי)', f.weaknesses) + r('הערה פרטית', f.note) : '');
  if (tr.length) h += '<div style="margin-top:8px">' + traitChips(tr) + '</div>';
  if (isAdmin()) h += '<p class="small muted">' + (f.traits ? 'מאפיינים פרטיים אינם מופיעים בכתבות ואינם גלויים לשחקנים.' : 'המאפיינים זוהו מהתיאור הקיים ומהמדדים. אפשר לערוך, להוסיף ולסמן כפרטיים.') + ' המאפיינים אינם משפיעים על ההגרלה.</p><button class="btn sec block" data-act="prOpen" data-id="' + p.id + '">עריכת מאפיינים אישיים ותמונה</button>';
  return h ? card('מאפיינים אישיים', h, 'user') : '';
}
function profileModal(id) {
  var P = U.f.pr, cat = window.Personality, h = '', inp = function (k, l, max) { return '<label class="f">' + l + '</label><input type="text" data-pr="' + k + '" maxlength="' + max + '" value="' + esc(P[k] || '') + '">'; };
  h += '<div class="row">' + avatar(pl(id), 1) + '<div class="grow"><label class="btn sec sm block center" style="cursor:pointer">בחירת תמונה<input type="file" accept="image/*" data-photo="' + id + '" style="display:none"></label>' + (pl(id).photoV ? '<button class="btn sec sm block" style="margin-top:6px" data-act="photoDel" data-id="' + id + '">הסרת התמונה</button>' : '') + '</div></div>';
  h += inp('nick', 'כינוי בקבוצה (יופיע בכתבות ויזוהה ברשימת וואטסאפ)', 30) + '<label class="f">עמדה מועדפת</label><select data-pr="position"><option value="">לא נקבעה</option>' + cat.POSITIONS.map(function (x) { return '<option' + (P.position === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>';
  h += '<label class="f">מאפיינים מהרשימה</label><p class="small muted">לחיצה אחת: מופיע בכתבות. לחיצה שנייה: פרטי. שלישית: הסרה.</p>' + cat.CATALOG.map(function (c) { var t = P.traits.filter(function (x) { return x.id === c.id; })[0]; return '<button class="chipbtn ' + (t ? (t.pub ? 'on' : 'no on') : '') + '" data-act="prTrait" data-v="' + c.id + '">' + esc(c.label) + (t && !t.pub ? ' (פרטי)' : '') + '</button>'; }).join('');
  h += '<label class="f">מאפיין חופשי</label><div class="row"><input type="text" id="pr_free" maxlength="40" class="grow" placeholder="למשל: מגיע תמיד ראשון"><button class="btn sec sm" data-act="prFree">הוספה</button></div><div style="margin-top:8px">' + P.traits.map(function (t, i) { return t.id ? '' : '<span class="chipbtn ' + (t.pub ? 'on' : 'no on') + '"><span data-act="prFreeT" data-i="' + i + '">' + esc(t.text) + (t.pub ? '' : ' (פרטי)') + '</span><span data-act="prFreeX" data-i="' + i + '" aria-label="הסרה">✕</span></span>'; }).join('') + '</div>';
  h += inp('style', 'סגנון משחק', 120) + inp('strengths', 'נקודות חוזק', 160) + inp('weaknesses', 'נקודות לשיפור (גלוי למנהל בלבד)', 160) + '<label class="f">הערה פרטית (גלויה למנהל בלבד)</label><textarea data-pr="note" style="min-height:80px">' + esc(P.note || '') + '</textarea>';
  return h + '<div class="grid2" style="margin-top:12px"><button class="btn sec" data-act="player" data-id="' + id + '">ביטול</button><button class="btn" data-act="prSave" data-id="' + id + '">שמירה</button></div>';
}
function computedCard(id) {
  var c = S.perf && S.perf.players[id] && S.perf.players[id].computed; if (!c) return '';
  var h = fr('דירוג רשמי (ממוצע משוקלל)', '<b>' + fx(c.ability) + '</b>') + fr('דירוג מחושב', '<b>' + fx(c.value) + ' מתוך 100</b>') + fr('רמת הנתונים', '<b>' + c.levelText + '</b> <span class="muted small">(' + c.n + ' ערבים)</span>');
  h += '<details class="small" style="margin-top:8px"><summary>ממה זה מורכב</summary>' + c.components.map(function (q) { return '<div class="frow"><span>' + q.label + '<div class="small muted">' + esc(q.why) + '</div></span><span class="small">משקל ' + fx(q.weight) + '% (יעד ' + q.target + '%)' + (q.value == null ? '' : ' · ' + fx(q.value)) + '</span></div>'; }).join('') + '</details>';
  return card('דירוג מחושב (למנהל בלבד)', h + '<p class="small muted" style="margin-top:6px">מדד פנימי נפרד. הוא אינו משנה את הדירוג הרשמי, ומשפיע על ההגרלה רק מ-3 ערבים ועד 3 נקודות לכל היותר. התאמה בין שחקנים תלויה בהרכב, ולכן נספרת בהגרלה עצמה.</p>', 'chart');
}


/* ---------- מצטייני המחזור והיכל התהילה ---------- */
var AW_ORDER = ['topScorer', 'topAssists', 'defense', 'teamPlayer', 'improver', 'duo', 'surprise', 'team'];
function awNames(a, k) {
  if (!a || a.none || !(a.winners || []).length) return '<span class="muted small">' + esc((a && a.why) || 'לא הוענק: אין נתונים') + '</span>';
  if (k === 'team') return a.colors.map(function (c) { return '<span class="dot" style="background:' + tcol(c) + '"></span> ' + esc(c); }).join(' · ');
  if (k === 'duo') return a.pairs.map(function (p) { return esc(pn(p[0])) + ' + ' + esc(pn(p[1])); }).join(' · ');
  return a.winners.map(function (i) { return esc(pn(i)); }).join(' · ');
}
function awPlain(a, k) { return awNames(a, k).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim(); }
function awEvs() { return sortEv(seasonEvs(U.season).filter(function (e) { return e.status === 'played' && e.awards && e.awards.awards; }), true); }
function awText(ev) { // לשיתוף: זוכים בלבד. בלי ציונים, דירוגים או הערכות
  var A0 = ev.awards.awards, m = A0.mvp, fin = m.manual ? [m.manual.pid] : m.winners, t = 'מצטייני המחזור · ' + fdate(ev.date) + '\n';
  if (fin.length) t += '\n🏆 ' + m.title + ': ' + fin.map(pn).join(', ');
  AW_ORDER.forEach(function (k) { var a = A0[k]; if (a && !a.none && (a.winners || []).length) t += '\n' + a.title + ': ' + awPlain(a, k) + (a.value != null && (k === 'topScorer' || k === 'topAssists') ? ' (' + a.value + ')' : ''); });
  return t + '\n\nהתקפה אחרונה זון';
}
function vAwards() {
  var evs = awEvs(); if (!evs.length) return card('', '<p class="muted">המצטיינים יופיעו אחרי ערב אחד שהסתיים.</p>');
  var ev = evs.filter(function (e) { return e.id === U.f.awEv; })[0] || evs[0], R0 = ev.awards, A0 = R0.awards, m = A0.mvp, h = '', fin = m.manual ? [m.manual.pid] : m.winners;
  if (evs.length > 1) h += '<select data-chg="awEv" aria-label="בחירת ערב" style="margin-bottom:10px">' + evs.map(function (e) { return '<option value="' + e.id + '"' + (e.id === ev.id ? ' selected' : '') + '>יום ' + dname(e.date) + ', ' + fdate(e.date) + '</option>'; }).join('') + '</select>';
  var b = '<div class="row" style="margin-bottom:6px"><span class="pill">' + (R0.status === 'final' ? 'בחירה סופית' : 'בחירה ראשונית: ההצבעות עדיין פתוחות') + '</span></div>';
  if (fin.length) {
    b += '<div style="font-size:22px;font-weight:800">' + fin.map(function (i) { return esc(pn(i)); }).join(' · ') + (fin.length > 1 ? ' <span class="small muted">(זכייה משותפת)</span>' : '') + '</div>';
    if (m.manual) b += '<p class="small" style="margin-top:6px"><b>בחירת מנהל.</b> נימוק: ' + esc(m.manual.reason) + '</p><p class="small muted">בחירת האלגוריתם: ' + (m.manual.algorithm.length ? m.manual.algorithm.map(function (i) { return esc(pn(i)); }).join(' · ') : 'אין') + '</p>';
    else b += '<p class="small" style="margin-top:6px">' + esc(m.why) + '</p>' + (m.partial ? '<p class="small muted">בחירה על בסיס נתונים חלקיים (' + m.measured + '% מהמשקל נמדד).</p>' : '');
  } else b += '<p class="muted">' + esc(m.why) + '</p>';
  if (m.components && !m.manual) b += '<details class="small" style="margin-top:8px"><summary>ממה מורכב הציון' + (m.score != null ? ' (' + m.score + ' מתוך 100)' : '') + '</summary>' + m.components.map(function (c) { return '<div class="frow"><span>' + c.label + '<div class="small muted">' + esc(c.why) + '</div></span><span class="small">' + (c.weight ? 'משקל ' + c.weight + '%' : 'לא נמדד, המשקל חולק בין היתר') + '</span></div>'; }).join('') + '</details>';
  b += '<p class="small muted" style="margin-top:8px">' + R0.voters + ' מצביעים' + (R0.votesCounted ? '' : '. ההצבעות נספרות מ-3 מצביעים') + '. הדירוג בכוכבים אינו חלק מהציון, והתואר אינו משנה דירוג.</p>';
  h += card(m.title, b, 'trophy');
  h += card('מצטייני הערב', AW_ORDER.map(function (k) { var a = A0[k] || { none: true }; return '<div class="frow" style="align-items:flex-start"><span>' + (Awards.TITLE[k]) + (a.why && !a.none ? '<div class="small muted">' + esc(a.why) + '</div>' : a.basis ? '<div class="small muted">' + esc(a.basis) + '</div>' : '') + '</span><span style="text-align:left">' + awNames(a, k) + (a.value != null && !a.none && (k === 'topScorer' || k === 'topAssists') ? ' <b>(' + a.value + ')</b>' : '') + '</span></div>'; }).join('') + '<button class="btn sec block" style="margin-top:10px" data-act="awShare" data-ev="' + ev.id + '">שיתוף המצטיינים</button>', 'trophy');
  if (isAdmin()) {
    var part = C.participants(ev), a2 = '<button class="btn ' + (R0.status === 'final' ? 'sec' : '') + ' block" data-act="votesClose" data-ev="' + ev.id + '" data-c="' + (R0.status === 'final' ? 0 : 1) + '">' + (R0.status === 'final' ? 'פתיחת ההצבעות מחדש' : 'סגירת ההצבעות וקביעת מצטיין סופי') + '</button>';
    a2 += '<h3 style="margin-top:14px">בחירה ידנית של שחקן המחזור</h3><p class="small muted">נשמרת בנפרד מבחירת האלגוריתם, עם הנימוק שלך, ומוצגת כבחירת מנהל.</p><select data-chg="awPid"><option value="">בחר שחקן</option>' + part.map(function (i) { return '<option value="' + i + '"' + (U.f.awPid === i ? ' selected' : '') + '>' + esc(pn(i)) + '</option>'; }).join('') + '</select><label class="f">נימוק (חובה)</label><input type="text" id="aw_reason" maxlength="300"><div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="awardClear" data-ev="' + ev.id + '"' + (m.manual ? '' : ' disabled') + '>ביטול בחירה ידנית</button><button class="btn" data-act="awardSave" data-ev="' + ev.id + '">שמירה</button></div>';
    if (R0.table) a2 += '<details class="small" style="margin-top:12px"><summary>טבלת המועמדים המלאה (למנהל בלבד)</summary>' + R0.table.map(function (r) { return '<div class="frow"><span>' + esc(pn(r.pid)) + (r.defensive ? ' <span class="muted">(הגנתי)</span>' : '') + '</span><span>' + (r.score == null ? '—' : r.score) + ' <span class="muted">· ' + r.measured + '% נמדד</span></span></div>'; }).join('') + '</details>';
    h += card('ניהול המצטיינים', a2, 'cog');
  }
  return h;
}
function hallNames(w) { return w.map(function (x) { return Array.isArray(x) ? esc(pn(x[0])) + ' + ' + esc(pn(x[1])) : esc(pn(x)); }).join(' · '); }
function vHall() {
  var H = S.hall; if (!H) return '';
  var hs = U.season === 'all' ? H.all : H.seasons[U.season || H.current] || H.all, h = '';
  var ttl = U.season === 'all' ? 'היכל התהילה: כל התקופות' : 'היכל התהילה: עונה ' + (U.season || H.current);
  h += card(ttl, '<p class="small muted">' + hs.evenings + ' ערבים. תואר עונתי מוענק רק למי ששיחק ' + hs.minNights + ' ערבים לפחות. בשוויון: זכייה משותפת.</p>' + Object.keys(hs.titles).map(function (k) { var t = hs.titles[k]; return '<div class="frow" style="align-items:flex-start"><span>' + t.title + '</span><span style="text-align:left">' + (t.none ? '<span class="muted small">' + esc(t.why) + '</span>' : '<b>' + hallNames(t.winners) + '</b><div class="small muted">' + esc(String(t.value)) + '</div>') + '</span></div>'; }).join(''), 'trophy');
  h += card('זכיות בשחקן המחזור', hs.mvpTable.length ? hs.mvpTable.map(function (x) { return '<div class="frow" data-act="player" data-id="' + x.pid + '"><span>' + esc(pn(x.pid)) + '</span><b>' + x.count + '</b></div>'; }).join('') : '<p class="muted small">עדיין אין זכיות.</p>', 'trophy');
  h += card('שיאים', hs.records.length ? hs.records.map(function (r) { return '<div class="frow" style="align-items:flex-start"><span>' + r.title + '</span><span style="text-align:left"><b>' + r.value + '</b><div class="small muted">' + r.holders.slice(0, 4).map(function (x) { return esc(x.pid ? pn(x.pid) : x.color || '') + (x.date ? ' (' + fdate(x.date).slice(0, 5) + ')' : ''); }).join(' · ') + (r.holders.length > 4 ? ' ועוד ' + (r.holders.length - 4) : '') + '</div></span></div>'; }).join('') : '<p class="muted small">אין עדיין שיאים.</p>', 'chart');
  if (U.season !== 'all' && H.current > 1) h += '<p class="small muted">תארי העונות הקודמות נשמרים. אפשר לבחור עונה או את כל התקופות למעלה.</p>';
  return h;
}
/* ---------- התפתחות שחקן: גרפים עם סינון ---------- */
function devCard(id) {
  var cs = curSeason(), f = U.sub.dev || 'all', all = sortEv(S.evenings.filter(function (e) { return e.status === 'played' && C.participants(e).indexOf(id) >= 0; }));
  var sOf = function (e) { return e.season || cs; }, list = f === 'last5' ? all.slice(-5) : f === 'season' ? all.filter(function (e) { return sOf(e) === cs; }) : f === 'past' ? all.filter(function (e) { return sOf(e) < cs; }) : all;
  var tabs = [['last5', '5 אחרונים'], ['season', 'העונה'], ['past', 'עונות קודמות'], ['all', 'הכול']], h = seg(tabs, f, 'dev');
  if (!list.length) return card('התפתחות', h + '<p class="muted small">אין ערבים בטווח שנבחר.</p>', 'chart');
  var show = list.slice(-12), lbl = function (e) { return fdate(e.date).slice(0, 5); }, st = function (e) { return e.stats[id] || {}; }, tm = function (e) { return e.teams.filter(function (t) { return t.pids.indexOf(id) >= 0; })[0] || {}; };
  var g = 0, a = 0, w = 0, tit = {}; list.forEach(function (e) { g += st(e).goals || 0; a += st(e).assists || 0; w += tm(e).wins || 0; var A0 = e.awards && e.awards.awards; if (A0) Object.keys(A0).forEach(function (k) { var x = A0[k], win = k === 'mvp' && x.manual ? [x.manual.pid] : (x.winners || []); if (k !== 'team' && win.indexOf(id) >= 0) tit[k] = (tit[k] || 0) + 1; }); });
  h += '<div class="grid3" style="margin-top:8px"><div class="tile"><div class="big">' + list.length + '</div><div class="lbl">ערבים</div></div><div class="tile"><div class="big">' + (g / list.length).toFixed(1) + '</div><div class="lbl">שערים לערב</div></div><div class="tile"><div class="big">' + (a / list.length).toFixed(1) + '</div><div class="lbl">בישולים לערב</div></div></div>';
  h += '<h3 style="margin-top:12px">שערים בכל ערב</h3>' + line(show.map(function (e) { return { x: lbl(e), y: st(e).goals || 0 }; }));
  h += '<h3 style="margin-top:12px">בישולים בכל ערב</h3>' + line(show.map(function (e) { return { x: lbl(e), y: st(e).assists || 0 }; }), '#60A5FA');
  h += '<h3 style="margin-top:12px">ניצחונות הקבוצה בכל ערב</h3>' + line(show.map(function (e) { return { x: lbl(e), y: tm(e).wins || 0 }; }), '#EAB308');
  if (list.length > show.length) h += '<p class="small muted">הגרפים מציגים את 12 הערבים האחרונים בטווח. הממוצעים מחושבים על כל ' + list.length + ' הערבים.</p>';
  var tk = Object.keys(tit); h += '<h3 style="margin-top:12px">תארים בטווח</h3>' + (tk.length ? tk.map(function (k) { return '<span class="chipbtn" style="cursor:default">' + Awards.TITLE[k] + ' ×' + tit[k] + '</span>'; }).join('') : '<p class="muted small">אין תארים בטווח שנבחר.</p>');
  return card('התפתחות', h, 'chart');
}
function learnedCard(id) { // למנהל בלבד: רשמי מול מחושב לכל יכולת
  var L = S.learning && S.learning.players[id]; if (!L) return '';
  var h = '<div class="tbl"><div class="r h" style="grid-template-columns:1fr 52px 60px 60px"><span>יכולת</span><span class="num">רשמי</span><span class="num">מחושב</span><span class="num">ביטחון</span></div>' + C.METRICS.map(function (m) { var x = L.metrics[m[0]] || {}; return '<div class="r" style="grid-template-columns:1fr 52px 60px 60px"><span>' + m[1] + '</span><span class="num">' + (x.official == null ? '—' : x.official) + '</span><span class="num ' + (x.computed != null && Math.abs(x.shift) >= 0.25 ? 'hi' : '') + '">' + (x.computed == null ? '—' : x.computed.toFixed(2)) + '</span><span class="num muted">' + (x.computed == null ? '—' : Math.round(100 * x.confidence) + '%') + '</span></div>'; }).join('') + '</div>';
  h += '<details class="small" style="margin-top:8px"><summary>מקורות לכל יכולת</summary>' + C.METRICS.map(function (m) { var x = L.metrics[m[0]] || {}; return '<div style="padding:6px 0;border-bottom:1px solid var(--bd)"><b>' + m[1] + '</b>' + (x.components && x.components.length ? x.components.filter(function (c) { return c.weight > 0; }).map(function (c) { return '<div class="frow"><span>' + c.label + '<div class="small muted">' + esc(c.why) + '</div></span><span class="small">' + Math.round(c.weight) + '%</span></div>'; }).join('') : '<div class="small muted">' + esc(x.note || 'אין עדיין נתונים למדד הזה') + '</div>') + '</div>'; }).join('') + '</details>';
  return card('דירוג מחושב לכל יכולת (למנהל בלבד)', h + '<p class="small muted" style="margin-top:6px">' + L.nights + ' ערבים' + (L.games != null ? ', ' + L.games + ' משחקים' : '') + '. הדירוג הרשמי משתנה רק באישורך. בהגרלה המחושב חסום ל-' + S.learning.maxShift + ' כוכב מהרשמי.</p>', 'chart');
}
/* ---------- ניהול: למידה, המלצות והשלמת דירוגים ---------- */
function learnPanel() {
  var L = S.learning; if (!L) return '';
  var h = '', recs = L.recommendations, sel = U.lsel || (U.lsel = {}), n = recs.filter(function (r) { return sel[r.key]; }).length;
  h += card('דירוג לומד בהגרלה', fr('מצב', '<b>' + (L.on ? 'פעיל' : 'כבוי') + '</b>') + '<p class="small muted" style="margin:6px 0">כשהוא פעיל, האיזון מחושב מהדירוג המחושב לכל יכולת, חסום ל-' + L.maxShift + ' כוכב מהרשמי. מגבלות הכוכבים תמיד לפי הדירוג הרשמי. כבוי: ההגרלה לפי הרשמי בלבד.</p><button class="btn sec block" data-act="lrnToggle" data-on="' + (L.on ? 0 : 1) + '">' + (L.on ? 'כיבוי' : 'הפעלה') + '</button>', 'cog');
  var rb = recs.length ? '<p class="small muted">כל המלצה היא חצי כוכב בלבד. שום דירוג אינו משתנה בלי אישורך. המלצה שנדחתה לא תחזור על סמך אותם נתונים.</p>' + recs.map(function (r) {
    return '<div style="padding:10px 0;border-bottom:1px solid var(--bd)"><label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" data-lsel="' + esc(r.key) + '"' + (sel[r.key] ? ' checked' : '') + '><span class="grow"><b>' + esc(pn(r.pid)) + '</b> · ' + r.label + ': ' + r.current + ' ← <span style="color:var(--accent);font-weight:800">' + r.suggested + '</span> <span class="pill">' + (r.direction > 0 ? 'העלאה' : 'הורדה') + '</span><div class="small muted" style="margin-top:4px">' + esc(r.reason) + '</div><div class="small" style="margin-top:4px">מחושב ' + r.computed + ' · ' + r.nights + ' ערבים' + (r.games != null ? ' · ' + r.games + ' משחקים' : '') + ' · ביטחון ' + Math.round(100 * r.confidence) + '%</div></span></label></div>'; }).join('') +
    '<div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="lrnAll">' + (n === recs.length ? 'ניקוי הבחירה' : 'בחירת הכול') + '</button><button class="btn sec" data-act="lrnDecide" data-a="reject"' + (n ? '' : ' disabled') + '>דחיית הנבחרות (' + n + ')</button></div><button class="btn block" style="margin-top:8px" data-act="lrnDecide" data-a="approve"' + (n ? '' : ' disabled') + '>אישור הנבחרות (' + n + ')</button>'
    : '<p class="muted">אין כרגע המלצות. המלצה נוצרת רק כשיש מספיק ערבים, פער עקבי ומובהק, ונתונים חדשים מאז השינוי האחרון.</p>';
  if (L.held && L.held.length) rb += '<p class="small muted" style="margin-top:10px">המלצות שממתינות: ' + L.held.map(function (x) { return esc(pn(x.pid)) + ' (' + x.label + ', ' + (x.direction > 0 ? 'העלאה' : 'הורדה') + ', ממתין ל' + esc(pn(x.waitingFor)) + ')'; }).join(', ') + '. לשחקן אחר באותה רמה יש חריגה ברורה לכיוון ההפוך, וייתכן שהוא זה שמושך את רף הרמה. ההמלצה תיבדק שוב אחרי שהדירוג שלו יוכרע.</p>';
  h += card('המלצות דירוג' + (recs.length ? ' (' + recs.length + ')' : ''), rb, 'chart');
  var ms = L.missing, mb = ms.length ? '<p class="small muted">מדד שלא דורג נשאר לא ידוע ואינו נחשב אפס. בהגרלה הוא מוחלף באומדן זהיר, ולכן כדאי להשלים.</p>' + ms.map(function (x) {
    return '<div style="padding:8px 0;border-bottom:1px solid var(--bd)"><b>' + esc(pn(x.pid)) + '</b>' + (x.temp ? ' <span class="pill">דירוג זמני</span>' : '') + (x.missing.length ? '<div class="small muted">חסר: ' + x.missing.map(mname).join(', ') + '</div>' : '') + (x.legacyPassing ? '<div class="small muted">מסירות: מקור משולב קודם ("מסירות ומשחק קבוצתי"). יש לאשר או לעדכן.</div>' : '') +
      '<div class="row" style="gap:8px;margin-top:6px">' + (x.missing.length ? '<button class="btn sec sm grow" data-act="cmplOpen" data-id="' + x.pid + '">השלמת מדדים</button>' : '') + (x.legacyPassing ? '<button class="btn sec sm grow" data-act="passOk" data-id="' + x.pid + '">אישור המסירות כפי שהן</button>' : '') + '<button class="btn sec sm grow" data-act="editRating" data-id="' + x.pid + '">עריכת דירוג</button></div></div>'; }).join('')
    : '<p class="muted">כל הדירוגים מלאים.</p>';
  h += card('השלמת דירוגים' + (ms.length ? ' (' + ms.length + ')' : ''), mb, 'users');
  return h;
}

/* ---------- השוואת שיטות חלוקה ---------- */
function comparePanel() {
  var K = U.cmpR, h = '<p class="small muted">אותם משתתפים, כמה שיטות חלוקה, אותו סרגל מדידה (הדירוג הרשמי). ההשוואה אינה משנה דבר.</p>';
  if (K) h += '<div class="small" style="margin-bottom:6px">' + esc(K.who) + '</div><div class="tbl"><div class="r h" style="grid-template-columns:1fr 46px 54px 54px 46px"><span>שיטה</span><span class="num">פער כוח</span><span class="num">סך פערים</span><span class="num">מדד גרוע</span><span class="num">חריגות</span></div>' + K.rows.map(function (r) { return '<div class="r" style="grid-template-columns:1fr 46px 54px 54px 46px"><span class="nmc" style="white-space:normal">' + esc(r.label) + '</span><span class="num hi">' + r.gap + '</span><span class="num">' + r.imbalance + '</span><span class="num">' + r.worstMetric + '</span><span class="num">' + r.violations + '</span></div>'; }).join('') + '</div><p class="small muted">פער כוח: בין הקבוצה החזקה לחלשה, מתוך 100. סך פערים: סכום פערי הממוצעים בששת המדדים. מדד גרוע: הפער המצטבר הגדול ביותר במדד אחד, לחמישה שחקנים. חריגות: מעל שחקן אחד בדירוג 5 או בדירוג 4 עד 4.5 בקבוצה. נמוך יותר הוא מאוזן יותר.</p>';
  if (K && K.rows.some(function (r) { return r.learnedGap != null; })) h += '<div class="small muted" style="margin:8px 0">פער הכוח בסרגל הדירוג הלומד: ' + K.rows.map(function (r) { return esc(r.label.split(':')[0].split(' (')[0]) + ' ' + fx(r.learnedGap); }).join(' · ') + '. המנוע הלומד ממזער את הפער בסרגל הזה, ולכן בסרגל הרשמי הוא עשוי להיראות מאוזן פחות.</div>';
  h += '<button class="btn ' + (K ? 'sec ' : '') + 'block" data-act="cmpRun">' + (U.cmpBusy ? 'מחשב…' : K ? 'חישוב מחדש' : 'הרצת ההשוואה') + '</button>';
  var H = window.DrawCompare.history(S.evenings), t = H.length ? '<div class="tbl"><div class="r h" style="grid-template-columns:54px 1fr 1fr 1fr"><span>ערב</span><span class="num">פער חזוי</span><span class="num">ניצחונות</span><span class="num">הפרש</span></div>' + H.map(function (x) { return '<div class="r" style="grid-template-columns:54px 1fr 1fr 1fr"><span>' + fdate(x.date).slice(0, 5) + '</span><span class="num">' + (x.predictedGap == null ? '—' : fx(x.predictedGap)) + '</span><span class="num">' + x.wins.join(' / ') + '</span><span class="num hi">' + x.winSpread + '</span></div>'; }).join('') + '</div>' : '<p class="muted small">אין עדיין ערבים שהסתיימו.</p>';
  return card('השוואת שיטות חלוקה', h, 'chart') + card('חזוי מול בפועל, לפי סדר הערבים', t + '<p class="small muted">הפער החזוי נשמר בעת ההגרלה ואינו מחושב בדיעבד. "—" פירושו שהערב לא הוגרל במערכת. אי אפשר לדעת איך היה נגמר אותו ערב עם חלוקה אחרת, ולכן ההשוואה בין השיטות היא של איזון לפני המשחק ולא של תוצאות.</p>', 'chart');
}
var AHE = { yes: 'מגיע', no: 'לא מגיע', maybe: 'אולי', pre: 'טרום־משחק', post: 'סיכום', generate: 'גרסה חדשה', edit: 'עריכה', reroll: 'ניסוח אחר', back: 'גרסה קודמת', approve: 'אישור', unapprove: 'ביטול אישור', schedule: 'תזמון', unschedule: 'ביטול תזמון', publish: 'פרסום', hide: 'הסתרה', cancel: 'ביטול', add: 'הוספה', score: 'תוצאה', apply: 'עדכון מונים', del: 'מחיקה', create: 'יצירה', revoke: 'ביטול', goals: 'שערים', assists: 'בישולים', wins: 'ניצחונות', losses: 'הפסדים', draws: 'תיקו', steals: 'חטיפות', stops: 'עצירות', saves: 'הצלות', played: 'הסתיים', upcoming: 'פתוח' };
function auditHe(d) { return String(d).split(' ').map(function (w) { return AHE[w] || w; }).join(' '); }
function accessPanel() {
  var vk = S.settings.viewKey, hr = S.settings.hideRatings, h = '';
  h += card('קוד כניסה לכולם (צפייה בלבד)', '<p class="small muted">קוד אחד שכל החברים מקלידים במסך הכניסה. מי שנכנס איתו רואה הרכבים שפורסמו, כתבות וסטטיסטיקה. הוא אינו רואה דירוגים ואינו יכול לשנות דבר.</p>' + (vk ? '<div class="frow"><span>הקוד הנוכחי</span><b style="direction:ltr">' + esc(vk) + '</b></div>' : '<p class="small muted">עדיין לא נקבע קוד.</p>') + '<label class="f">' + (vk ? 'החלפת הקוד' : 'קוד חדש') + ' (4 עד 30 אותיות באנגלית וספרות)</label><div class="row"><input type="text" id="vk_code" class="grow" maxlength="30" autocapitalize="off" autocomplete="off" style="direction:ltr"><button class="btn sm" data-act="viewSet">שמירה</button></div>' + (vk ? '<div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="viewCopy">העתקת קישור ישיר</button><button class="btn danger" data-act="viewDo" data-a="revoke">ביטול הקוד</button></div>' : '<button class="btn sec block" style="margin-top:8px" data-act="viewDo" data-a="create">יצירת קוד אקראי ארוך</button>'), 'users');
  h += card('דירוגים מספריים', '<p class="small muted">' + (hr ? 'מוסתרים: כל שחקן רואה רק את הדירוג של עצמו.' : 'גלויים: כל שחקן רואה את הדירוגים של כולם.') + ' בכתבות ובשיתופים לא מופיעים דירוגים בשום מצב.</p><button class="btn sec block" data-act="privacy" data-v="' + (hr ? 0 : 1) + '">' + (hr ? 'הצגת הדירוגים לכל השחקנים' : 'הסתרת הדירוגים משחקנים אחרים') + '</button>', 'cog');
  var L = U.audit, AL = [[/\/teams$/, 'שמירת הרכבים'], [/\/publication$/, 'פרסום הרכבים'], [/\/news$/, 'כתבה'], [/\/substitute$/, 'החלפת שחקן'], [/\/(stat|result|undo|events.*)$/, 'רישום תוצאות'], [/\/matches$/, 'תוצאות משחקים'], [/\/status$/, 'סיום או פתיחה של ערב'], [/\/rsvp$/, 'אישור הגעה'], [/\/mvp$/, 'הצבעת מצטיין'], [/\/rating$/, 'עדכון דירוג רשמי'], [/\/complete$/, 'השלמת מדדים'], [/\/rekey$/, 'הנפקת קישור'], [/\/photo$/, 'תמונת שחקן'], [/api\/players/, 'פרטי שחקן'], [/api\/ratings/, 'הערכה'], [/api\/settings/, 'הגדרות איזון'], [/api\/restore/, 'שחזור מגיבוי'], [/api\/season/, 'מעבר עונה'], [/api\/evenings/, 'פרטי ערב']];
  return h + card('יומן פעולות', L ? (L.length ? L.map(function (x) { var n = AL.filter(function (q) { return q[0].test(x.path); })[0]; return '<div class="frow"><span>' + (n ? n[1] : esc(x.path)) + '<div class="small muted">' + (x.role === 'admin' ? 'מנהל' : esc(pn(x.pid))) + (x.detail ? ' · ' + esc(auditHe(x.detail)) : '') + '</div></span><span class="small muted">' + fil(x.ts) + '</span></div>'; }).join('') : '<p class="muted">היומן ריק.</p>') : '<button class="btn sec block" data-act="auditLoad">הצגת היומן</button>', 'cal');
}

/* ---------- סטטיסטיקה ---------- */
function leaders(arr, key, min) { var mx = 0; arr.forEach(function (x) { if (x[key] > mx) mx = x[key]; }); return mx >= (min || 1) ? { v: mx, who: arr.filter(function (x) { return x[key] === mx; }) } : null; }
function titleRow(t, l, unit) { return '<div class="frow"><span>' + t + '</span><span>' + (l ? l.who.map(function (x) { return esc(x.name); }).join(', ') + ' <b>(' + l.v + (unit ? ' ' + unit : '') + ')</b>' : '<span class="muted small">אין עדיין</span>') + '</span></div>'; }
// תארים והישגים: מחושבים רק מנתונים שנרשמו בפועל, ובתיקו מוצגים כולם
function vTitles() {
  var arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights > 0; }), h = '';
  var played = sortEv(seasonEvs(U.season).filter(function (e) { return e.status === 'played' && e.teams.length; }), true), ev = played[0];
  if (!ev) return card('', '<p class="muted">התארים יופיעו אחרי ערב אחד שהסתיים.</p>');
  var wk = ev.teams.reduce(function (o, t) { t.pids.forEach(function (i) { var st = ev.stats[i] || {}; o.push({ name: pn(i), g: st.goals || 0, a: st.assists || 0, inv: (st.goals || 0) + (st.assists || 0), wins: t.wins || 0 }); }); return o; }, []);
  var mc = ev.mvpCounts || C.tally(ev.mvp), mv = Object.keys(mc).map(function (i) { return { name: pn(i), v: mc[i] }; });
  var bt = 0; ev.teams.forEach(function (t) { if ((t.wins || 0) > bt) bt = t.wins || 0; });
  h += card('תארי הערב: ' + fdate(ev.date).slice(0, 5), titleRow('מלך השערים', leaders(wk, 'g'), 'שערים') + titleRow('מלך הבישולים', leaders(wk, 'a'), 'בישולים') + titleRow('הכי מעורב (שערים + בישולים)', leaders(wk, 'inv')) + titleRow('השחקן המצטיין (הצבעות)', leaders(mv, 'v', 1), 'הצבעות') + '<div class="frow"><span>קבוצת הערב</span><span>' + (bt > 0 ? ev.teams.filter(function (t) { return (t.wins || 0) === bt; }).map(function (t) { return t.color; }).join(', ') + ' <b>(' + bt + ' ניצחונות)</b>' : '<span class="muted small">לא נרשמו ניצחונות</span>') + '</span></div>', 'trophy');
  h += card(U.season === 'all' ? 'תארי כל העונות' : 'תארי העונה', titleRow('מלך השערים', leaders(arr, 'goals'), 'שערים') + titleRow('מלך הבישולים', leaders(arr, 'assists'), 'בישולים') + titleRow('הכי מעורב', leaders(arr, 'involvement')) + titleRow('הכי הרבה ניצחונות', leaders(arr, 'wins'), 'ניצחונות') + titleRow('מוביל ההצבעות (ערבים)', leaders(arr, 'mvpTitles'), 'ערבים') + titleRow('הכי נוכח', leaders(arr, 'nights'), 'ערבים'), 'trophy');
  var ach = [];
  arr.forEach(function (x) { if (x.nights >= 3 && x.history.every(function (z) { return true; })) { var streak = 0, best = 0; x.history.forEach(function (z) { if (z.g + z.a > 0) { streak++; best = Math.max(best, streak); } else streak = 0; }); if (best >= 3) ach.push(x.name + ': מעורבות בשער ב-' + best + ' ערבים ברצף'); } if (x.goals >= 10) ach.push(x.name + ': ' + x.goals + ' שערים בעונה'); var hat = x.history.filter(function (z) { return z.g >= 3; }).length; if (hat) ach.push(x.name + ': ' + (hat > 1 ? hat + ' פעמים ' : 'פעם אחת ') + '3 שערים או יותר בערב'); });
  h += card('הישגים', ach.length ? ach.map(function (t) { return '<div class="frow"><span>🏅 ' + esc(t) + '</span></div>'; }).join('') : '<p class="muted small">הישגים (רצף מעורבות, 3 שערים בערב, 10 שערים בעונה) יופיעו כשיהיו נתונים. לא מוצגים הישגים שלא נרשמו.</p>');
  return h;
}
// בחירת עונה במסך הסטטיסטיקה. U.season: ריק = נוכחית, מספר = עונה מהארכיון, 'all' = כל העונות
function vStats() {
  var cs = curSeason(); if (U.season && U.season !== 'all' && U.season >= cs) U.season = null;
  if (cs === 1) { U.season = null; return vStatsOf(); }
  var o = '<option value="">עונה ' + cs + ' (נוכחית)</option>'; for (var n = cs - 1; n >= 1; n--) o += '<option value="' + n + '"' + (U.season === n ? ' selected' : '') + '>עונה ' + n + '</option>';
  o += '<option value="all"' + (U.season === 'all' ? ' selected' : '') + '>כל העונות</option>';
  var keep = ST; ST = U.season === 'all' ? ALL : U.season ? C.computeStats(C.seasonView(S, U.season)) : ST;
  try { return '<select data-chg="season" aria-label="בחירת עונה" style="margin-bottom:10px">' + o + '</select>' + (!U.season && !seasonEvs().some(function (e) { return e.status === 'played'; }) ? '<p class="muted small">עדיין לא הסתיים ערב בעונה ' + cs + '. אפשר לבחור עונה קודמת למעלה.</p>' : '') + vStatsOf(); } finally { ST = keep; }
}
function vStatsOf() {
  var tabs = [['goals', 'מלכי שערים'], ['assists', 'מלכי בישולים'], ['wins', 'ניצחונות'], ['pairs', 'שילובים'], ['awards', 'מצטיינים'], ['hall', 'היכל התהילה'], ['titles', 'תארים'], ['cmp', 'השוואה']];
  var h = seg(tabs, U.sub.stats, 'stats'), arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights > 0; });
  var s = U.sub.stats;
  if (s === 'goals' || s === 'assists') {
    var key = s; arr.sort(function (a, b) { return b[key] - a[key] || b.involvement - a.involvement; });
    var g = '<div class="tbl"><div class="r h" style="grid-template-columns:26px 1fr 52px 52px 52px"><span></span><span>שחקן</span><span class="num">' + (s === 'goals' ? 'שערים' : 'בישולים') + '</span><span class="num">ערבים</span><span class="num">ממוצע</span></div>', rk = 0, pv = null;
    arr.forEach(function (x, i) { if (x[key] !== pv) rk = i + 1; pv = x[key]; var avg = s === 'goals' ? x.avgGoals : x.avgAssists; g += '<div class="r ' + (rk === 1 && x[key] > 0 ? 'r1' : '') + '" style="grid-template-columns:26px 1fr 52px 52px 52px" data-act="player" data-id="' + x.pid + '"><span class="rank">' + rk + '</span><span class="nmc">' + esc(x.name) + '</span><span class="num hi">' + x[key] + '</span><span class="num">' + x.nights + '</span><span class="num muted">' + avg.toFixed(2) + '</span></div>'; });
    return h + card(s === 'goals' ? 'טבלת מלכי השערים' : 'טבלת מלכי הבישולים', g + '</div>', 'trophy');
  }
  if (s === 'wins') {
    arr.sort(function (a, b) { return b.wins - a.wins || b.goals - a.goals; });
    var w = '<div class="tbl"><div class="r h" style="grid-template-columns:22px minmax(0,1fr) 34px 38px 30px 34px 42px"><span></span><span>שחקן</span><span class="num">ערבים</span><span class="num">נצ׳</span><span class="num">הפ׳</span><span class="num">תיקו</span><span class="num">הצלחה</span></div>', rk2 = 0, pv2 = null;
    arr.forEach(function (x, i) { if (x.wins !== pv2) rk2 = i + 1; pv2 = x.wins; w += '<div class="r ' + (rk2 === 1 ? 'r1' : '') + '" style="grid-template-columns:22px minmax(0,1fr) 34px 38px 30px 34px 42px" data-act="player" data-id="' + x.pid + '"><span class="rank">' + rk2 + '</span><span class="nmc">' + esc(x.name) + '</span><span class="num">' + x.nights + '</span><span class="num hi">' + x.wins + '</span><span class="num muted">' + (x.mNights ? x.losses : '—') + '</span><span class="num muted">' + (x.mNights ? x.draws : '—') + '</span><span class="num muted">' + (x.successPct == null ? '—' : x.successPct + '%') + '</span></div>'; });
    return h + card('טבלת ניצחונות אישית', w + '</div><p class="small muted">הפסדים, תיקו ואחוז הצלחה מוצגים רק מערבים שבהם נמדדו. "—" פירושו לא נמדד, לא אפס.</p>', 'chart');
  }
  if (s === 'titles') return h + vTitles();
  if (s === 'awards') return h + vAwards();
  if (s === 'hall') return h + vHall();
  if (s === 'pairs') {
    var pc = '';
    if (isAdmin() && S.perf && S.perf.pairs) pc = S.perf.pairs.map(function (q) { return '<div class="frow"><span>' + esc(pn(q.a)) + ' + ' + esc(pn(q.b)) + '</span><span class="small">' + (q.score != null ? '<b>' + q.score + '/100</b> · ' : '<span class="muted">' + esc(PF.INSUFFICIENT) + '</span> · ') + q.nights + ' ערבים · ' + q.winsPerNight + ' נצ׳ לערב' + (q.winPct != null ? ' · ' + q.winPct + '%' : '') + (q.score != null ? ' · ' + CERT[q.certainty] : '') + '</span></div>'; }).join('');
    else { var seenP = {}; Object.keys(S.perf ? S.perf.players : {}).forEach(function (id) { var bp = S.perf.players[id].bestPartners; if (bp && bp.status === 'ok') bp.list.forEach(function (x) { var k = [id, x.pid].sort().join('|'); if (!seenP[k]) seenP[k] = { a: id, b: x.pid, score: x.score, nights: x.nights, certainty: x.certainty, w: x.winsPerNight }; }); }); pc = Object.keys(seenP).map(function (k) { return seenP[k]; }).sort(function (x, y) { return y.score - x.score; }).slice(0, 15).map(function (q) { return '<div class="frow"><span>' + esc(pn(q.a)) + ' + ' + esc(pn(q.b)) + '</span><span class="small"><b>' + q.score + '/100</b> · ' + q.nights + ' ערבים · ' + CERT[q.certainty] + '</span></div>'; }).join(''); }
    var pt = (pc || '<p class="muted small">' + esc(PF.INSUFFICIENT) + '. נדרשים לפחות ' + PF.MIN.pairNights + ' ערבים משותפים לצמד.</p>') + '<p class="small muted" style="margin-top:8px">ציון ההתאמה משוער ומבוסס על תוצאות הקבוצות מול כוחן הצפוי (לא על ניצחונות גולמיים) ועל התאמת סגנונות. נתונים ראשוניים = מעט ערבים. אין להסיק ממנו מסקנה נחרצת.</p>';
    var tl = sortEv(seasonEvs(U.season).filter(function (e) { return e.status === 'played' && e.teams.length; }), true).map(function (ev) { return '<div class="small" style="margin:8px 0"><b>' + fdate(ev.date) + '</b>' + ev.teams.map(function (t) { return '<div><span class="dot" style="background:' + tcol(t.color) + '"></span> ' + t.color + ' (' + (t.wins || 0) + ' נצ׳): ' + t.pids.map(function (i) { return esc(pn(i)); }).join(', ') + '</div>'; }).join('') + '</div>'; }).join('');
    return h + card('שילובי שחקנים', pt || '<p class="muted">אין עדיין נתונים.</p>', 'users') + card('הרכבי הקבוצות לפי ערב', tl);
  }
  var act = S.players.filter(function (p) { return p.active; }), A = U.f.cmpA, B = U.f.cmpB;
  var opt = function (sel) { return '<option value="">בחר שחקן</option>' + act.map(function (p) { return '<option value="' + p.id + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); };
  var c = '<div class="grid2"><select data-chg="cmpA">' + opt(A) + '</select><select data-chg="cmpB">' + opt(B) + '</select></div>';
  if (A && B) {
    var sa = ST.players[A], sb = ST.players[B], row = function (l, a, b) { return '<div class="frow"><b style="width:70px;text-align:center;color:#4ADE80">' + a + '</b><span class="muted">' + l + '</span><b style="width:70px;text-align:center;color:#60A5FA">' + b + '</b></div>'; };
    c += (!hasR(A) || !hasR(B) ? '' : radar([{ vals: vals(A), color: '#4ADE80' }, { vals: vals(B), color: '#60A5FA' }])) + '<div class="legend"><span><span class="dot" style="background:#4ADE80"></span> ' + esc(pn(A)) + '</span><span><span class="dot" style="background:#60A5FA"></span> ' + esc(pn(B)) + '</span></div>' + (hasR(A) && hasR(B) ? row('דירוג כללי', R(A).general, R(B).general) : '') + row('ערבים', sa.nights, sb.nights) + row('שערים', sa.goals, sb.goals) + row('בישולים', sa.assists, sb.assists) + row('ניצחונות', sa.wins, sb.wins) + row('מעורבות', sa.involvement, sb.involvement) + (!hasR(A) || !hasR(B) ? [] : C.METRICS).map(function (m) { return row(m[1], RAW(A)[m[0]] == null ? '—' : R(A)[m[0]], RAW(B)[m[0]] == null ? '—' : R(B)[m[0]]); }).join('');
  } else c += '<p class="muted small" style="margin-top:10px">בחר שני שחקנים להשוואה.</p>';
  return h + card('השוואת שחקנים', c, 'users');
}

/* ---------- הדבקת רשימת משתתפים ---------- */
function ntok(x) { return String(x).replace(/['׳"״]/g, '').split(/[\s\-]+/).filter(Boolean); }
function lev1(a, b) { if (Math.abs(a.length - b.length) > 1) return false; var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1); }
function parseNames(text) {
  var out = [];
  String(text).split(/\r?\n/).forEach(function (line) {
    line = line.replace(/^\[[^\]]*\]\s*[^:]{0,30}:\s*/, '').replace(/^\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4},?\s*\d{1,2}:\d{2}\s*-\s*[^:]{0,30}:\s*/, '');
    if (/:\s*$/.test(line) || /רשימ|משתתפ/.test(line)) return;
    line.split(/[,،]/).forEach(function (part) {
      var n = part.replace(/^\s*[(\[]?\d{1,2}\s*[.)\]:\-]+\s*/, '').replace(/^\s*[-•*·]\s*/, '').replace(/[^\u0590-\u05FFa-zA-Z'׳"״\- ]/g, ' ').replace(/\s+/g, ' ').trim();
      if (n && ntok(n).length <= 4) out.push(n);
    });
  });
  return out;
}
function matchName(raw) {
  var it = ntok(raw), full = [], sub = [], fz = [];
  S.players.forEach(function (p) {
    var pt = ntok(p.name), nk = p.profile && p.profile.nick ? ntok(p.profile.nick).join(' ') : '';
    if (pt.join(' ') === it.join(' ') || (nk && nk === it.join(' '))) { full.push(p.id); return; }
    var sh = pt.length <= it.length ? pt : it, lo = pt.length <= it.length ? it : pt;
    if (sh.every(function (t) { return lo.some(function (u) { return u === t || (t.length >= 3 && (u.indexOf(t) === 0 || t.indexOf(u) === 0) && u.length >= 3); }); })) sub.push(p.id);
    else if (it[0].length >= 4 && pt[0].length >= 4 && lev1(it[0], pt[0])) fz.push(p.id);
  });
  if (full.length === 1) return { pid: full[0], status: 'ok', cands: [] };
  if (sub.length === 1) return { pid: sub[0], status: 'ok', cands: [] };
  var c = sub.concat(fz); return c.length ? { pid: null, status: 'amb', cands: c } : { pid: null, status: 'new', cands: [] };
}
function pasteState() {
  var seen = {}, ok = 0, un = 0, part = 0;
  U.paste.rows.forEach(function (r) { r.dup = false; if (r.status === 'skip') return; if (!r.pid) { un++; return; } if (seen[r.pid]) { r.dup = true; return; } seen[r.pid] = 1; ok++; if (isPartial(r.pid)) part++; });
  return { ok: ok, un: un, part: part, ids: Object.keys(seen) };
}
function pasteHtml() {
  var P = U.paste;
  if (!P.rows) return '<p class="small muted">הדבק את הרשימה מוואטסאפ: אפשר ממוספרת או בשורות נפרדות. אפשר לכלול שמות מקוצרים.</p><textarea id="pst_text" style="min-height:220px" placeholder="1. אלירן\n2. אביב\n3. שי">' + esc(P.text) + '</textarea><button class="btn block" style="margin-top:12px" data-act="pasteParse">זיהוי שחקנים</button>';
  var st = pasteState(), h = '<p class="small muted">🟢 מוכר, הדירוג נטען מהמאגר · 🟡 חסרים מדדים · 🔴 שחקן חדש · ⚪ יש לבחור</p>';
  P.rows.forEach(function (r, i) {
    var dot = r.status === 'skip' ? '✖' : r.dup ? '↩' : !r.pid ? (r.status === 'amb' ? '⚪' : '🔴') : isPartial(r.pid) ? '🟡' : '🟢';
    var opts = '<option value="">בחר שחקן</option>' + (r.cands.length ? '<optgroup label="התאמות אפשריות">' + r.cands.map(function (c) { return '<option value="' + c + '"' + (r.pid === c ? ' selected' : '') + '>' + esc(pn(c)) + '</option>'; }).join('') + '</optgroup>' : '') + '<optgroup label="כל השחקנים">' + S.players.filter(function (p) { return p.active || p.id === r.pid; }).map(function (p) { return '<option value="' + p.id + '"' + (r.pid === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</optgroup><option value="__new"' + (r.status === 'new' && !r.pid ? ' selected' : '') + '>שחקן חדש</option><option value="__skip"' + (r.status === 'skip' ? ' selected' : '') + '>הסרה מהרשימה</option>';
    var note = r.status === 'skip' ? 'הוסר מהרשימה' : r.dup ? 'כפילות: תיספר פעם אחת' : !r.pid ? (r.status === 'amb' ? 'זיהוי לא ודאי, בחר את השחקן' : 'לא נמצא במאגר') : isPartial(r.pid) ? 'חסרים: ' + missing(r.pid).map(mname).join(', ') : 'דירוג נטען מהמאגר';
    h += '<div style="padding:8px 0;border-bottom:1px solid var(--bd)"><div class="row sp"><b>' + dot + ' ' + esc(r.raw) + (r.pid ? ' ← ' + esc(pn(r.pid)) : '') + '</b></div><div class="small muted" style="margin:2px 0 6px">' + note + '</div><select data-pst="' + i + '" style="width:100%">' + opts + '</select>' +
      (r.pid && !r.dup && isPartial(r.pid) && r.status !== 'skip' ? '<button class="btn sec sm block" style="margin-top:6px" data-act="cmplOpen" data-id="' + r.pid + '" data-back="paste">השלמת מדדים חסרים</button>' : '') +
      (!r.pid && r.status === 'new' ? '<button class="btn sm block" style="margin-top:6px" data-act="newpOpen" data-i="' + i + '">פתיחת כרטיס שחקן חדש</button>' : '') + '</div>';
  });
  h += '<div class="small" style="margin:10px 0">' + st.ok + ' משתתפים מאושרים' + (st.part ? ', מהם ' + st.part + ' עם דירוג חלקי (האיזון יהיה משוער)' : '') + (st.un ? '. נותרו ' + st.un + ' שורות לא מסודרות' : '') + '.</div><div class="grid2"><button class="btn sec" data-act="pasteBack">עריכת הטקסט</button><button class="btn" data-act="pasteApply"' + (st.un || !st.ok ? ' disabled' : '') + '>אישור והעברה להגרלה</button></div>';
  return h;
}

/* ---------- אזור אישי / ניהול ---------- */
function starBtns(k, v) { return [1, 2, 3, 4, 5].map(function (i) { return '<button type="button" class="' + (v >= i ? 'on' : v === i - 0.5 ? 'half' : '') + '" data-act="star" data-k="' + k + '" data-v="' + i + '" aria-label="' + i + '">★</button>'; }).join('') + '<b class="sv">' + (v || '—') + '</b>'; }
function starForm(m, keys) {
  return '<p class="small muted">לחיצה על כוכב קובעת דירוג מלא. לחיצה נוספת על אותו כוכב מורידה חצי.</p>' + C.METRICS.filter(function (x) { return !keys || keys.indexOf(x[0]) >= 0; }).map(function (x) { return '<div class="frow starrow"><span>' + x[1] + '</span><div class="starin" data-k="' + x[0] + '">' + starBtns(x[0], m[x[0]] || 0) + '</div></div>'; }).join('');
}
function emptyM(v) { var o = {}; C.MKEYS.forEach(function (k) { o[k] = v || 0; }); return o; }
function mySub(target) { var a = (S.mySubmissions || []).filter(function (s) { return s.target === target; })[0]; return a ? a.metrics : null; }
function vMe() { return isAdmin() ? vAdmin() : S.me.role === 'viewer' ? card('צפייה בלבד', '<p class="muted">הקישור הזה מאפשר צפייה בהרכבים שפורסמו, בכתבות ובסטטיסטיקה.</p><button class="btn sec block" data-act="logout">יציאה</button>', 'user') : vPlayerMe(); }
function vPlayerMe() {
  var me = S.me.pid, p = pl(me), h = '', ev = nextEv();
  h += '<div class="card"><div class="row">' + avatar(p, 1) + '<div class="grow"><div style="font-size:20px;font-weight:800">' + esc(p.name) + '</div>' + stars(R(me).general) + '</div></div><button class="btn sec block" style="margin-top:12px" data-act="player" data-id="' + me + '">הסטטיסטיקה והיכולות שלי</button></div>';
  if (ev) h += card('אישור הגעה: ' + fdate(ev.date), '<div class="row"><button class="btn grow ' + (ev.attendance[me] === 'yes' ? '' : 'sec') + '" data-act="rsvp" data-ev="' + ev.id + '" data-s="yes">אני מגיע</button><button class="btn grow ' + (ev.attendance[me] === 'no' ? 'danger' : 'sec') + '" data-act="rsvp" data-ev="' + ev.id + '" data-s="no">לא מגיע</button></div>', 'cal');
  var pe = sortEv(S.evenings.filter(function (e) { return e.status === 'played' && C.participants(e).indexOf(me) >= 0; }), true)[0];
  if (pe) h += card('השחקן המצטיין של ' + fdate(pe.date), (pe.votesClosed ? '<p class="small muted">ההצבעה נסגרה. התוצאה בלשונית סטטיסטיקה, מצטיינים.</p>' : '<p class="small muted">בחירה אחת לערב. אפשר לשנות עד שהמנהל סוגר את ההצבעה.</p>') + (pe.votesClosed ? [] : C.participants(pe)).filter(function (i) { return i !== me; }).map(function (i) { return '<button class="chipbtn ' + (pe.myVote === i ? 'on' : '') + '" data-act="mvp" data-ev="' + pe.id + '" data-id="' + i + '">' + esc(pn(i)) + '</button>'; }).join(''), 'trophy');
  if (!U.f.m) { U.f.m = mySub(me) || emptyM(0); U.f.target = me; }
  var others = S.players.filter(function (x) { return x.active; });
  h += card('הערכה: ' + (U.f.target === me ? 'עצמית' : esc(pn(U.f.target))), '<div class="row wrap" style="margin-bottom:8px"><button class="chipbtn ' + (U.f.target === me ? 'on' : '') + '" data-act="rateT" data-id="' + me + '">אני</button>' + others.filter(function (x) { return x.id !== me; }).map(function (x) { return '<button class="chipbtn ' + (U.f.target === x.id ? 'on' : '') + '" data-act="rateT" data-id="' + x.id + '">' + esc(x.name) + (mySub(x.id) ? ' ✓' : '') + '</button>'; }).join('') + '</div><p class="small muted">דרג כל מדד בכוכבים. ההערכה נשלחת למנהל ואינה משנה את הדירוג הרשמי.</p>' + starForm(U.f.m) + '<button class="btn block" style="margin-top:12px" data-act="sendRating">שליחת הערכה</button>', 'user');
  h += '<button class="btn sec block" data-act="logout">יציאה / החלפת משתמש</button>';
  return h;
}

function modelPanel() {
  var Pf = S.perf, M = U.model, h = '';
  h += card('פרמטרים', fr('τ (רגישות לפער כוח)', '<b>' + Pf.params.tau + '</b>') + fr('ν (נטיית תיקו)', '<b>' + Pf.params.nu + '</b>') + fr('מודל תיקו', '<b>' + (Pf.drawModel.basis === 'measured' ? 'נמדד' : 'הנחה') + '</b>') + '<p class="small muted" style="margin-top:6px">' + esc(Pf.drawModel.note) + '</p><p class="small muted" style="margin-top:6px">' + esc(Pf.formula) + '</p>', 'chart');
  h += card('היקף הנתונים', fr('ערבים שנספרו', '<b>' + Pf.meta.evenings + '</b>') + fr('קבוצות-ערב', '<b>' + Pf.meta.teamNights + '</b>') + fr('משחקים שנמדדו (כולל הפסד/תיקו)', '<b>' + Pf.meta.measuredGames + '</b>'), 'list');
  if (!M) { h += '<div class="card"><button class="btn block" data-act="loadModel">בדיקת דיוק המודל מול תוצאות בפועל</button></div>'; return h; }
  var ev = M.evaluation, b = '';
  if (ev.status !== 'ok') b = '<p class="muted">' + esc(ev.text) + '</p>';
  else {
    b = fr('ערבים שנבדקו', '<b>' + ev.evenings + '</b>') + fr('שגיאה: הנחת שוויון', ev.models.equalSplit.mse) + fr('שגיאה: דירוגים בלבד', ev.models.rating.mse + ' (שיפור ' + Math.round(100 * ev.models.rating.skill) + '%)') + fr('שגיאה: דירוגים + כושר + התאמה', ev.models.full.mse + ' (שיפור ' + Math.round(100 * ev.models.full.skill) + '%)') + (ev.topHit ? fr('הקבוצה החזקה לפי המודל גם ניצחה הכי הרבה', '<b>' + ev.topHit.ratingPct + '%</b> מתוך ' + ev.topHit.n) : '');
    b += '<p style="margin-top:8px"><b>' + esc(ev.verdict.text) + '</b></p>';
    if (ev.suggestedTau != null) b += '<p class="small" style="margin-top:8px">כיול מוצע: τ = ' + ev.suggestedTau + ' (שגיאה ' + ev.suggestedTauMse + ' במקום ' + ev.currentTauMse + '). לא יוחל בלי אישורך.</p><button class="btn block" data-act="applyTau" data-tau="' + ev.suggestedTau + '">אישור והחלת הכיול</button>';
    else b += '<p class="small muted" style="margin-top:8px">אין הצעת כיול: אין שיפור משמעותי בשגיאה.</p>';
  }
  return h + card('דיוק המודל', b, 'chart');
}
function seasonPanel() {
  var cs = curSeason(), done = seasonEvs().filter(function (e) { return e.status === 'played'; }).length, h = '';
  h += fr('עונה נוכחית', '<b>עונה ' + cs + '</b>') + fr('ערבים שהסתיימו בעונה', '<b>' + done + '</b>');
  if (done) h += '<p class="small muted" style="margin:10px 0">בלחיצה, הערבים שהסתיימו עוברים לארכיון של עונה ' + cs + ', והשערים, הבישולים, הניצחונות והתארים נספרים מחדש מאפס. השחקנים, הדירוגים, הקישורים האישיים והמשחק הקרוב נשארים. שום נתון לא נמחק, ומנוע ההגרלה ממשיך ללמוד מכל העונות.</p>';
  h += done ? '<button class="btn block" data-act="seasonStart">עונה חדשה</button>' : '<p class="muted">אפשר לפתוח עונה חדשה אחרי שהסתיים לפחות ערב אחד בעונה הנוכחית.</p>';
  if (cs > 1 && !done) h += '<button class="btn sec block" style="margin-top:10px" data-act="seasonUndo">ביטול המעבר וחזרה לעונה ' + (cs - 1) + '</button>';
  return card('עונה חדשה', h, 'trophy');
}
function vAdmin() {
  var lc = S.learning ? S.learning.recommendations.length + S.learning.missing.length : 0, tabs = [['players', 'שחקנים'], ['learn', 'למידה והשלמה' + (lc ? ' (' + lc + ')' : '')], ['season', 'עונה'], ['sugg', 'הצעות דירוג' + (S.suggestions.length ? ' (' + S.suggestions.length + ')' : '')], ['subs', 'שאלונים (' + S.submissions.length + ')'], ['model', 'מודל והשוואה'], ['access', 'גישה ויומן'], ['backup', 'גיבוי']], h = seg(tabs, U.sub.admin, 'admin');
  if (U.sub.admin === 'players') {
    h += '<div class="card">' + S.players.map(function (p) { return '<div class="pl" style="' + (p.active ? '' : 'opacity:.5') + '">' + '<div class="grow" data-act="player" data-id="' + p.id + '"><div class="nm">' + esc(p.name) + (isPartial(p.id) ? ' 🟡' : '') + (p.temp ? ' <span class="pill">זמני</span>' : '') + '</div>' + stars(R(p.id).general) + '</div><button class="btn sec sm" data-act="rateAdmin" data-id="' + p.id + '">דירוג</button><button class="btn sec sm" data-act="link" data-id="' + p.id + '">קישור</button></div>'; }).join('') + '</div><button class="btn block" data-act="addPlayer">הוספת שחקן</button>';
    h += card('קישור מנהל', '<p class="small muted">הקישור שלך. לא לשתף.</p><button class="btn sec block" data-act="adminLink">העתקת קישור מנהל</button>');
  } else if (U.sub.admin === 'sugg') {
    h += S.suggestions.length ? S.suggestions.map(function (x) { var m = C.METRICS.filter(function (z) { return z[0] === x.metric; })[0][1]; return '<div class="card"><b>' + esc(pn(x.pid)) + '</b> · ' + m + ': ' + x.current + ' ← <span style="color:var(--accent);font-weight:800">' + x.suggested + '</span><div class="small muted" style="margin:6px 0">' + x.why.map(esc).join(' · ') + ' · ממוצע משוקלל ' + x.blended + '</div><details class="small muted" style="margin:0 0 8px"><summary>נתונים ונוסחה · ' + (CERT[x.certainty] || '') + '</summary>' + (x.inputs || []).map(function (q) { return '<div>' + esc(q.label) + ': ' + q.value + ' (משקל ' + Math.round(q.weight * 100) + '%' + (q.n ? ', ' + q.n + ' מדידות' : '') + ')</div>'; }).join('') + '<div style="margin-top:4px">' + esc(x.formula || '') + '</div>' + (x.sample ? '<div>מדגם: ' + x.sample.peerRaters + ' חברים ב-' + x.sample.peerEvenings + ' ערבים · ' + x.sample.nights + ' ערבי נתונים · הערכת מנהל: ' + (x.sample.adminAssessments ? 'יש' : 'אין') + '</div>' : '') + '<div>הדירוג הרשמי ישתנה רק באישור שלך.</div></details><div class="row"><button class="btn grow" data-act="applySugg" data-i="' + S.suggestions.indexOf(x) + '">אישור</button><button class="btn sec grow" data-act="dismissSugg" data-i="' + S.suggestions.indexOf(x) + '">דחייה</button></div></div>'; }).join('') : card('', '<p class="muted">אין הצעות כרגע. הצעה נבנית רק מנתונים מצטברים: לפחות שלוש הערכות של חברים, הערכת מנהל, או שלושה ערבי משחק. שינוי לא נקבע על סמך ערב אחד, ושחקן לא יורד בדירוג בגלל שלא כבש.</p>');
  } else if (U.sub.admin === 'subs') {
    h += card('', S.submissions.length ? S.submissions.slice().reverse().map(function (s) { var who = s.rater === 'admin' ? 'מנהל' : pn(s.rater); return '<div style="padding:8px 0;border-bottom:1px solid var(--bd)"><b>' + esc(who) + '</b> ← ' + (s.rater === s.target ? 'הערכה עצמית' : esc(pn(s.target))) + ' <span class="small muted">' + (evOf(s.evening) ? 'ערב ' + fdate(evOf(s.evening).date) : (s.date ? fdate(s.date) : '')) + ' · ' + s.ts.slice(0, 16).replace('T', ' ') + '</span><div class="small">' + C.METRICS.map(function (m) { return m[1] + ' ' + s.metrics[m[0]]; }).join(' · ') + '</div></div>'; }).join('') : '<p class="muted">עדיין לא התקבלו שאלונים.</p>');
  } else if (U.sub.admin === 'learn') {
    h += learnPanel();
  } else if (U.sub.admin === 'model') {
    h += modelPanel() + comparePanel();
  } else if (U.sub.admin === 'access') {
    h += accessPanel();
  } else if (U.sub.admin === 'season') {
    h += seasonPanel();
  } else {
    h += card('גיבוי ושחזור', '<button class="btn block" data-act="backup">הורדת גיבוי (JSON)</button><label class="f">שחזור מקובץ גיבוי (מחליף את כל הנתונים)</label><input type="file" id="restoreFile" accept=".json"><button class="btn danger block" style="margin-top:10px" data-act="restore">שחזור</button>');
  }
  h += '<button class="btn sec block" style="margin-top:12px" data-act="logout">יציאה / החלפת משתמש</button>';
  return h;
}

/* ---------- חלונות ---------- */
function modal(title, body) { return '<div class="modal" data-act="mbg"><div class="box"><div class="hd"><h3>' + title + '</h3><button class="x" data-act="close">×</button></div>' + body + '</div></div>'; }
function modalHtml() {
  var M = U.modal; if (!M) return '';
  if (M.t === 'player') return modal('כרטיס שחקן', playerModal(M.id));
  if (M.t === 'ev') { var e = M.id ? evOf(M.id) : { date: '', time: '', place: '', note: '' }; return modal(M.id ? 'עריכת משחק' : 'משחק חדש', '<label class="f">תאריך</label><input type="date" id="f_date" value="' + e.date + '"><label class="f">שעה</label><input type="time" id="f_time" value="' + esc(e.time) + '"><label class="f">מקום</label><input type="text" id="f_place" value="' + esc(e.place) + '"><label class="f">הערה</label><input type="text" id="f_note" value="' + esc(e.note) + '"><button class="btn block" style="margin-top:14px" data-act="saveEv">שמירה</button>'); }
  if (M.t === 'evlog') { var le = evOf(M.id), evs = (le.events || []).slice().reverse();
    return modal('יומן אירועים', '<p class="small muted">כל שער, בישול ותוצאה נרשמו כאירוע עם מזהה. אפשר לבטל או לשחזר כל אירוע, או להעביר שער/בישול לשחקן אחר. הסיכומים מחושבים מהאירועים, ולכן אין ספירה כפולה.</p>' +
      (evs.length ? evs.map(function (a) { var what = a.kind === 'stat' ? esc(pn(a.pid)) + ' · ' + FL[a.field] + ' ' + (a.delta < 0 ? '(−1)' : '(+1)') : esc((le.teams[a.team] || {}).color || '') + ' · ' + { wins: 'ניצחון', losses: 'הפסד', draws: 'תיקו' }[a.field] + ' ' + (a.delta < 0 ? '(−1)' : '(+1)');
        return '<div class="frow" style="align-items:flex-start;gap:6px"><div class="grow" style="' + (a.undone ? 'text-decoration:line-through;opacity:.55' : '') + '"><div>' + what + '</div><div class="small muted">#' + a.id + ' · ' + esc((a.ts || '').slice(11, 16)) + (a.correctedFrom ? ' · תיקון של #' + a.correctedFrom : '') + (a.correctedBy ? ' · הועבר ב-#' + a.correctedBy : '') + (a.undone ? ' · מבוטל' : '') + '</div></div>' +
          '<button class="btn sec sm" data-act="evUndo" data-ev="' + le.id + '" data-id="' + a.id + '" data-u="' + (a.undone ? 0 : 1) + '">' + (a.undone ? 'שחזר' : 'בטל') + '</button>' + (a.kind === 'stat' && !a.undone ? '<button class="btn sec sm" data-act="evFix" data-ev="' + le.id + '" data-id="' + a.id + '">העבר</button>' : '') + '</div>'; }).join('') : '<p class="muted">עדיין לא נרשמו אירועים.</p>') +
      '<div class="row" style="margin-top:10px"><button class="btn sec grow" data-act="evCheck" data-ev="' + le.id + '">בדיקת עקביות</button><button class="btn grow" data-act="close">סגור</button></div>');
  }
  if (M.t === 'addPlayer') return modal('שחקן חדש', '<label class="f">שם</label><input type="text" id="f_name"><label class="f">מאפיינים (אופציונלי)</label><input type="text" id="f_traits"><p class="small muted">דירוג הפתיחה נקבע על ידך. ברירת המחדל 3 בכל מדד.</p>' + starForm(U.f.m) + '<label class="row" style="gap:8px;margin-top:10px"><input type="checkbox" id="f_temp"><span>דירוג זמני, לאישור בהמשך</span></label><button class="btn block" style="margin-top:14px" data-act="saveAdd">הוספה</button>');
  if (M.t === 'editPlayer') { var p = pl(M.id); return modal('עריכת שחקן', '<label class="f">שם</label><input type="text" id="f_name" value="' + esc(p.name) + '"><label class="f">מאפיינים</label><textarea id="f_traits" style="min-height:90px">' + esc(p.traits || '') + '</textarea><button class="btn block" style="margin-top:14px" data-act="saveEdit" data-id="' + p.id + '">שמירה</button>'); }
  if (M.t === 'rating') return modal('דירוג: ' + esc(pn(M.id)), '<p class="small muted">שינוי דירוג רשמי נשמר בהיסטוריה עם תאריך ומקור.</p>' + starForm(U.f.m) + '<label class="f">הערה להיסטוריה (אופציונלי)</label><input type="text" id="f_note"><button class="btn block" style="margin-top:14px" data-act="saveRating" data-id="' + M.id + '">עדכון דירוג רשמי</button><button class="btn sec block" style="margin-top:8px" data-act="saveAdminEval" data-id="' + M.id + '">שמירה כהערכת מנהל בלבד</button>');
  if (M.t === 'link') { var q = pl(M.id), txt = 'שלום ' + q.name + ', הקישור האישי שלך להתקפה אחרונה זון: ' + baseUrl() + '?k=' + q.key + '\nהקישור אישי, נא לא להעביר הלאה.'; return modal('קישור אישי: ' + esc(q.name), '<textarea readonly style="min-height:120px">' + esc(txt) + '</textarea><div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="copyTxt" data-t="' + esc(txt) + '">העתקה</button><button class="btn" data-act="waTxt" data-t="' + esc(txt) + '">וואטסאפ</button></div><button class="btn danger block" style="margin-top:10px" data-act="rekey" data-id="' + q.id + '">הנפקת קישור חדש (מבטל את הישן)</button>'); }
  if (M.t === 'share') return modal(esc(M.title), '<textarea id="shtxt" style="min-height:300px">' + esc(M.text) + '</textarea><p class="small muted">אפשר לערוך לפני השיתוף. אין בטקסט דירוגים, הערות פרטיות או קישורים אישיים, ושום דבר לא נשלח אוטומטית.</p><div class="grid2" style="margin-top:10px"><button class="btn" data-act="shWa">וואטסאפ</button><button class="btn sec" data-act="shCopy">העתקה</button><button class="btn sec" data-act="shImg">תמונה</button></div>');
  if (M.t === 'profile') return modal('מאפיינים: ' + esc(pn(M.id)), profileModal(M.id));
  if (M.t === 'sub') { var se = evOf(M.ev), inn = C.participants(se), free = S.players.filter(function (p) { return p.active && inn.indexOf(p.id) < 0 && hasR(p.id); }); return modal('החלפת ' + esc(pn(M.out)), free.length ? '<p class="small muted">שאר ההרכב, התוצאות וההיסטוריה נשמרים. הכתבה תתעדכן לפי ההרכב החדש ותחכה לאישורך.</p><label class="f">מי נכנס במקומו</label><select id="sub_in">' + free.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('') + '</select><button class="btn block" style="margin-top:14px" data-act="subDo">אישור ההחלפה</button>' : '<p class="muted">אין שחקן פעיל שאינו בהרכב. אפשר להוסיף שחקן במסך השחקנים.</p>'); }
  if (M.t === 'bset') {
    var st = U.f.set, sum = EN.MK.reduce(function (z, k) { return z + Number(st.weights[k] || 0); }, 0), ok = Math.abs(sum - 100) < 1e-6;
    var bias = EN.colorBias(S.evenings.filter(function (e) { return e.draw && e.draw.strength && e.teams.length === e.draw.strength.length; }).map(function (e) { return { teams: e.teams, strength: e.draw.strength }; }));
    var bh = bias.length ? bias.map(function (b) { return '<div class="frow"><span>' + esc(b.color) + '</span><span class="small">' + b.n + ' הגרלות' + (b.enough ? ': דירוג חוזק ממוצע ' + b.avg.toFixed(2) + ' (0 = החזקה, 1 = החלשה)' : ': עדיין מעט נתונים למסקנה') + '</span></div>'; }).join('') : '<div class="small muted">עדיין לא נשמרו הרכבים עם נתוני חוזק.</div>';
    return modal('הגדרות איזון', '<p class="small muted">משקלי המדדים לחישוב ציון הכוח (חייבים להסתכם ב-100%). שינוי כאן משפיע רק על הגרלות עתידיות, ולא על דירוגי השחקנים.</p>' +
      C.METRICS.map(function (m) { return '<div class="frow"><span>' + m[1] + '</span><input type="number" min="0" max="100" step="1" style="width:80px" data-set="w:' + m[0] + '" value="' + st.weights[m[0]] + '"></div>'; }).join('') +
      '<div class="frow"><b>סכום</b><b style="color:' + (ok ? 'inherit' : '#e5484d') + '">' + sum + '%' + (ok ? '' : ' (חייב להיות 100)') + '</b></div>' +
      '<h3 style="margin-top:14px">סף איזון בכל מדד</h3><div class="frow"><span class="small">פער מצטבר מותר בין שתי קבוצות במדד אחד, לחמישה שחקנים (0 = בלי סף)</span><input type="number" min="0" max="20" step="0.5" style="width:80px" data-set="cap" value="' + st.metricCap + '"></div>' +
      '<h3 style="margin-top:14px">העדפות סגנון משחק</h3><p class="small muted">כל העדפה יכולה להיות גמישה (שיקול באופטימיזציה) או קשיחה (חריגה מחייבת אישור מפורש).</p>' +
      st.styles.map(function (x) { return '<div style="padding:6px 0;border-bottom:1px solid var(--bd)"><label class="row" style="gap:8px"><input type="checkbox" data-set="se:' + x.id + '"' + (x.enabled ? ' checked' : '') + '><span class="grow">' + esc(x.label) + '</span></label><div class="row" style="gap:8px;margin-top:4px"><select data-set="sm:' + x.id + '"><option value="soft"' + (x.mode === 'soft' ? ' selected' : '') + '>גמישה</option><option value="hard"' + (x.mode === 'hard' ? ' selected' : '') + '>קשיחה</option></select><span class="small muted">משקל</span><input type="number" min="0" max="10" step="1" style="width:64px" data-set="sw:' + x.id + '" value="' + x.weight + '"></div></div>'; }).join('') +
      '<h3 style="margin-top:14px">גמישות ביחס לפתרון האופטימלי</h3><select data-set="flex"><option value="0"' + (st.flex ? '' : ' selected') + '>רק חלוקות אופטימליות (ברירת מחדל)</option><option value="1"' + (st.flex ? ' selected' : '') + '>גם חלוקות קרובות לאופטימלי</option></select>' +
      '<h3 style="margin-top:14px">בדיקת הטיית צבעים לאורך זמן</h3>' + bh +
      '<div class="grid2" style="margin-top:12px"><button class="btn sec" data-act="setReset">איפוס לברירת מחדל</button><button class="btn" data-act="setSave"' + (ok ? '' : ' disabled') + '>שמירה</button></div>');
  }
  if (M.t === 'paste') return modal('הדבקת רשימת משתתפים', pasteHtml());
  if (M.t === 'cmpl') { var ms = missing(M.id); return modal('השלמת מדדים: ' + esc(pn(M.id)), '<p class="small muted">המדדים הבאים לא ידועים (לא אפס). סמן את מה שידוע לך, ואת השאר אפשר להשלים בהמשך. דירוגים קיימים לא משתנים.</p>' + starForm(U.f.m, ms) + '<div class="grid2" style="margin-top:12px"><button class="btn sec" data-act="cmplClose">השלמה בהמשך</button><button class="btn" data-act="cmplSave" data-id="' + M.id + '">שמירה</button></div>'); }
  if (M.t === 'newp') return modal('שחקן חדש', '<label class="f">שם</label><input type="text" id="pst_name" value="' + esc(M.name) + '"><p class="small muted">דירוג כללי הוא חובה. שאר המדדים אופציונליים, מה שלא יסומן יישמר כ״לא ידוע״ ואפשר להשלים בהמשך.</p>' + starForm(U.f.m, ['general']) + '<label class="f">מדדים נוספים (אופציונלי)</label>' + starForm(U.f.m, ['attack', 'defense', 'fitness', 'control', 'passing']) + '<div class="grid2" style="margin-top:12px"><button class="btn sec" data-act="newpSave" data-q="1">שמירה עם דירוג כללי בלבד</button><button class="btn" data-act="newpSave">שמירת שחקן</button></div><button class="btn sec block" style="margin-top:8px" data-act="newpBack">חזרה</button>');
  if (M.t === 'drawHist') return modal('היסטוריית הגרלות', drawHistHtml());
  if (M.t === 'exc') return modal('חריגה מהכללים', '<p>ההרכב שהוגרל חורג מהמגבלות, ולא נמצאה חלוקה חוקית. אין שינוי בדירוגים. לשמירה נדרש אישור מפורש שלך לכל חריגה:</p>' + M.viol.map(function (x) { return '<div class="warn err">' + esc(x.text) + '</div>'; }).join('') + '<div class="grid2" style="margin-top:12px"><button class="btn sec" data-act="close">חזרה להגרלה</button><button class="btn danger" data-act="approveExc">אישור חריגה ושמירה</button></div>');
  return '';
}

/* ---------- רינדור ---------- */
function loginHtml() {
  if (DEMO) { var db = demoDb(); return '<div class="login"><h2>התקפה אחרונה זון: גרסת דמו</h2><p class="muted">נתוני הדמו נשמרים רק במכשיר הזה. בחר כניסה:</p><button class="btn block" style="margin-bottom:10px" data-act="demoLogin" data-k="' + db.adminKey + '">כניסה כמנהל</button><div>' + db.players.map(function (p) { return '<button class="chipbtn" data-act="demoLogin" data-k="' + p.key + '">' + esc(p.name) + '</button>'; }).join('') + '</div></div>'; }
  return '<div class="login"><h2>התקפה אחרונה זון</h2><p class="muted">' + esc(LOGIN_ERR || 'יש להקליד את קוד הכניסה, או לפתוח את הקישור האישי שנשלח בוואטסאפ.') + '</p><input type="text" id="lg_code" placeholder="קוד כניסה" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="300" style="direction:ltr;text-align:center;max-width:280px;margin:10px auto;display:block"><button class="btn" data-act="loginCode" style="min-width:160px">כניסה</button></div>';
}
function render() {
  if (!S) { $.innerHTML = loginHtml(); return; }
  var tabs = [['home', 'בית', 'home'], ['players', 'שחקנים', 'users'], ['games', 'משחקים', 'ball'], ['stats', 'סטטיסטיקה', 'chart'], ['news', 'חדשות', 'news'], ['me', isAdmin() ? 'ניהול' : 'אישי', isAdmin() ? 'cog' : 'user']];
  var me = isAdmin() ? 'מנהל' : S.me.role === 'viewer' ? 'צפייה' : pn(S.me.pid);
  var body = ({ home: vHome, players: vPlayers, games: vGames, stats: vStats, news: vNews, me: vMe })[U.tab]();
  var h = '<header class="top"><h1>התקפה אחרונה <span>זון</span></h1><span class="chip-me">' + esc(me) + '</span></header>' + (PEND.length ? '<div class="warn">ממתין לחיבור: ' + PEND.length + ' פעולות. הן יישלחו אוטומטית כשהחיבור יחזור, בלי לספור פעמיים.</div>' : '') + body + '<nav class="bottom"><div class="in">' + tabs.map(function (t) { return '<button class="' + (U.tab === t[0] ? 'on' : '') + '" data-act="tab" data-v="' + t[0] + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</div></nav>' + modalHtml();
  var y = window.scrollY, bx = document.querySelector('.modal .box'), by = bx ? bx.scrollTop : 0;
  $.innerHTML = h; window.scrollTo(0, y); bx = document.querySelector('.modal .box'); if (bx) bx.scrollTop = by;
}

/* ---------- פעולות ---------- */
function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
function optimistic(fn) { fn(); render(); }
var A = {
  tab: function (d) { U.tab = d.v; U.modal = null; window.scrollTo(0, 0); render(); },
  sub: function (d) { U.sub[d.k] = d.v; render(); },
  loadModel: function () { call('GET', '/api/performance').then(function (r) { if (r.status !== 200) return toast('שגיאה בטעינה', true); U.model = r.data; render(); }); },
  applyTau: function (d) {
    if (!confirm('להחיל כיול τ = ' + d.tau + ' על מודל התחזית? זה משנה רק את התחזיות, לא דירוגים.')) return;
    mut('POST', '/api/performance/calibrate', { apply: true, tau: +d.tau }, 'הכיול הוחל').then(function () { U.model = null; });
  },
  close: function () { U.modal = null; render(); },
  mbg: function (d, e) { if (e.target.classList.contains('modal')) { U.modal = null; render(); } },
  demoLogin: function (d) { KEY = d.k; load(); },
  player: function (d) { U.modal = { t: 'player', id: d.id }; render(); },
  rsvp: function (d) { mut('POST', '/api/evenings/' + d.ev + '/rsvp', { status: d.s }); },
  newEv: function () { U.modal = { t: 'ev' }; render(); },
  editEv: function (d) { U.modal = { t: 'ev', id: d.ev }; render(); },
  saveEv: function () {
    var b = { date: val('f_date'), time: val('f_time'), place: val('f_place'), note: val('f_note') }, id = U.modal.id;
    U.modal = null; mut(id ? 'PUT' : 'POST', id ? '/api/evenings/' + id : '/api/evenings', b, 'נשמר');
  },
  toggleEv: function (d) { U.open[d.ev] = !U.open[d.ev]; render(); },
  goDraw: function (d) { U.draw.evId = d.ev; U.draw.sel = null; U.draw.res = null; U.tab = 'games'; U.sub.games = 'draw'; window.scrollTo(0, 0); render(); },
  goStats: function (d) { U.tab = 'stats'; U.sub.stats = d.s; window.scrollTo(0, 0); render(); },
  openRec: function (d) { U.rec.evId = d.ev; U.sub.games = 'record'; window.scrollTo(0, 0); render(); },
  recEv: function (d) { U.rec.evId = d.ev; render(); },
  drawEv: function (d) { U.draw.evId = d.ev; U.draw.sel = null; U.draw.res = null; render(); },
  selP: function (d) { U.draw.sel[d.id] = U.draw.sel[d.id] ? 0 : 1; U.draw.res = null; render(); },
  selYes: function () { var ev = evOf(U.draw.evId); U.draw.sel = {}; S.players.forEach(function (p) { if (p.active && ev.attendance[p.id] === 'yes') U.draw.sel[p.id] = 1; }); U.draw.res = null; render(); },
  selAll: function () { U.draw.sel = {}; S.players.forEach(function (p) { if (p.active) U.draw.sel[p.id] = 1; }); U.draw.res = null; render(); },
  selNone: function () { U.draw.sel = {}; U.draw.res = null; render(); },
  kk: function (d) { U.draw.k = Math.max(2, Math.min(6, U.draw.k + (+d.d))); U.draw.res = null; render(); },
  doDraw: function () { A.runDraw(false); },
  runDraw: function (keep) {
    var D = U.draw; if (!D.sel) return;
    var ids = S.players.filter(function (p) { return p.active && D.sel[p.id]; }).map(function (p) { return p.id; });
    if (ids.length < D.k) return;
    if (D.flex == null) D.flex = S.settings.flex;
    D.busy = true; D.pend = null; D.note = null; render();
    setTimeout(function () {
      var ctx = drawCtx(ids, D.k), eng = EN.search(ctx, { flex: D.flex });
      D.res = { teams: eng.best, ctx: ctx, eng: eng, ids: ids }; D.used = keep && D.used ? D.used : []; D.used.push(EN.keyOf(eng.best));
      D.colors = C.drawColors(D.k); D.pick = null; D.swap = null; D.touched = false; D.busy = false; render();
    }, 30);
  },
  doShuffle: function () {
    var D = U.draw, r = D.res; if (!r) return; if (!r.eng) { A.doDraw(); return; }
    var nt = EN.reshuffle(r.eng, D.used || []);
    if (!nt) { D.note = 'לא נותרה חלוקה אחרת ברמת האיזון הנוכחית: קיימת רק חלוקה מיטבית אחת, או שכל החלוקות השוות לה כבר הוצגו. אפשר לערבב צבעים בלבד, או לאשר חלוקה מעט פחות מאוזנת (קרובה לאופטימלית).'; render(); return; }
    D.note = null; D.used.push(EN.keyOf(nt)); r.teams = nt.map(function (t) { return t.slice(); }); D.colors = C.drawColors(D.k); D.pick = null; D.swap = null; D.touched = false; D.pend = null; render();
  },
  flexOn: function () { var D = U.draw; D.flex = 1; A.runDraw(true); setTimeout(function () { A.doShuffle(); }, 120); },
  flexOff: function () { U.draw.flex = 0; A.runDraw(true); },
  altPick: function (d) { var D = U.draw, a = D.res.eng.alts[+d.i]; if (!a) return; D.res.teams = a.teams.map(function (t) { return t.slice(); }); D.used.push(EN.keyOf(a.teams)); D.touched = false; D.pend = null; D.pick = null; D.swap = null; D.note = null; render(); },
  reColors: function () { U.draw.colors = C.drawColors(U.draw.k); render(); },
  pick: function (d) {
    var D = U.draw, t = +d.t;
    if (!D.pick) { D.pick = { t: t, id: d.id }; render(); return; }
    if (D.pick.t === t) { D.pick = D.pick.id === d.id ? null : { t: t, id: d.id }; render(); return; }
    var nt = D.res.teams.map(function (x) { return x.slice(); }), i = nt[D.pick.t].indexOf(D.pick.id), j = nt[t].indexOf(d.id);
    nt[D.pick.t][i] = d.id; nt[t][j] = D.pick.id;
    D.pend = { kind: 'swap', title: 'החלפה ידנית: ' + pn(D.pick.id) + ' ↔ ' + pn(d.id), teams: nt, ids: D.res.ids.slice() }; D.pick = null; render();
  },
  dropP: function (d, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    var D = U.draw, nt = D.res.teams.map(function (x) { return x.filter(function (z) { return z !== d.id; }); });
    if (nt.some(function (x) { return !x.length; })) { D.note = 'אי אפשר לבטל: תישאר קבוצה ריקה.'; render(); return; }
    D.pend = { kind: 'drop', title: 'ביטול השתתפות: ' + pn(d.id), teams: nt, ids: D.res.ids.filter(function (z) { return z !== d.id; }), drop: d.id }; D.pick = null; render();
  },
  pendNo: function () { U.draw.pend = null; render(); },
  pendOk: function () {
    var D = U.draw, P = D.pend; if (!P) return;
    var g0 = EN.evaluate(D.res.ctx, D.res.teams).gapPts, ctxA = drawCtx(P.ids, D.k);
    D.res.teams = P.teams; D.res.ctx = ctxA; D.res.ids = P.ids; D.swap = { g0: g0, g1: EN.evaluate(ctxA, P.teams).gapPts };
    D.touched = true; if (P.kind === 'add') { D.sel[P.add] = 1; D.res.eng = null; } else if (P.kind === 'drop') { D.sel[P.drop] = 0; D.res.eng = null; } else if (D.res.eng) { /* אותם שחקנים: ההשוואה לפתרון האופטימלי נשארת תקפה */ }
    D.pend = null; render();
  },
  pendSugg: function () {
    var D = U.draw, P = D.pend; if (!P) return; var b = EN.bestSwap(drawCtx(P.ids, D.k), P.teams);
    if (b) { P.sugg = { a: b.a, b: b.b, teams: b.teams, ev: b.ev }; P.suggTried = false; } else { P.sugg = null; P.suggTried = true; } render();
  },
  pendSuggApply: function () { var P = U.draw.pend; if (!P || !P.sugg) return; P.teams = P.sugg.teams; P.sugg = null; P.suggTried = false; P.title += ' + תיקון מינימלי'; render(); },
  copyDraw: function () { var D = U.draw; copy(drawText(evOf(D.evId), D.res.teams, D.colors)); },
  shareDraw: function () { var D = U.draw; wa(drawText(evOf(D.evId), D.res.teams, D.colors)); },
  pubDo: function (d) {
    var ev = evOf(d.ev), a = d.a, pb = ev && ev.pub;
    if (a === 'cancel' && !confirm(pb && pb.state === 'published' ? 'לבטל את הפרסום? ההרכב יוסתר מהשחקנים.' : 'לבטל את ההגרלה?')) return;
    if (a === 'publish_now' && !confirm('לפרסם עכשיו את ההרכבים לכל השחקנים?')) return;
    if (a.indexOf('approve') === 0 && !confirm('לאשר סופית? אחרי האישור אפשר לתזמן או לפרסם. שינוי הרכב יחזיר לטיוטה.')) return;
    mut('POST', '/api/evenings/' + d.ev + '/publication', { action: a === 'approve_all' ? 'approve' : a, news: a === 'approve_all' }, { approve_all: 'ההרכב והכתבה אושרו', approve: 'ההגרלה אושרה סופית', publish_now: 'ההרכבים פורסמו', unschedule: 'הפרסום המתוזמן בוטל', cancel: 'בוטל' }[a]);
  },
  pubSched: function (d) {
    var date = U.f.pd || (evOf(d.ev).pub.publishAtLocal || {}).date || evOf(d.ev).date, time = U.f.pt || (evOf(d.ev).pub.publishAtLocal || {}).time;
    if (!date || !time) { toast('יש לבחור תאריך ושעה', true); return; }
    mut('POST', '/api/evenings/' + d.ev + '/publication', { action: 'schedule', date: date, time: time }, 'מועד הפרסום נקבע');
  },
  drawHist: function () { U.modal = { t: 'drawHist' }; render(); },
  shareTeams: function (d) { var ev = evOf(d.ev); openShare('שיתוף הקבוצות', 'ההרכבים · ' + fdate(ev.date), drawText(ev, ev.teams.map(function (t) { return t.pids; }), ev.teams.map(function (t) { return t.color; })) + '\n\nההרכבים נקבעו בהגרלה שוויונית לפי נתוני הליגה.', 'league-teams'); },
  saveDraw: function () {
    var D = U.draw, Rm = {}; S.players.forEach(function (p) { Rm[p.id] = R(p.id); });
    var viol = C.violations(Rm, D.res.teams).map(function (v) { return { code: D.colors[v.team] + ':' + v.level, text: 'בקבוצה ' + D.colors[v.team] + ' יש ' + v.count + ' שחקנים בדירוג ' + (v.level === 4 ? '4 או 4.5' : v.level) }; });
    var E = EN.evaluate(D.res.ctx, D.res.teams);
    if (E.sizeViol) viol.push({ code: 'size', text: 'פער גדול מדי בגודל הקבוצות' });
    D.res.ctx.styles.forEach(function (st) { if (st.mode === 'hard' && (E.pen[st.id] || 0) > 0) viol.push({ code: 'style:' + st.id, text: 'העדפה קשיחה לא מתקיימת: ' + st.label }); });
    if (viol.length) { U.modal = { t: 'exc', viol: viol }; render(); return; }
    A.doSave([]);
  },
  approveExc: function () { var codes = U.modal.viol.map(function (x) { return x.code; }); U.modal = null; A.doSave(codes); },
  doSave: function (codes) {
    var D = U.draw, e = D.touched ? null : D.res.eng, meta = e ? { method: e.method, complete: !!e.complete, leaves: e.leaves, legal: e.legal == null ? undefined : e.legal, ms: e.ms, estPartitions: e.estPartitions } : { manual: true };
    var body = { teams: D.res.teams.map(function (t, i) { return { color: D.colors[i], pids: t }; }), approvedExceptions: codes, meta: meta };
    var evS = evOf(D.evId), fixPub = !!(evS && evS.pub && evS.pub.state === 'published');
    if (fixPub) { if (!confirm('ההרכב כבר פורסם. השינוי יוצג לשחקנים מיד, בלי אישור נוסף. לשמור?')) return; body.keepPublished = true; }
    mut('POST', '/api/evenings/' + D.evId + '/teams', body, fixPub ? 'ההרכב המפורסם עודכן. השחקנים רואים את ההרכב החדש' : 'ההרכבים והכתבה נשמרו. ממתינים לאישור').then(function (r) {
      if (r && r.status === 200) { U.rec.evId = D.evId; D.res = null; D.pend = null; render(); }
    });
  },
  clkToggle: function () { if (CLK.run) { CLK.left = Math.max(0, Math.round((CLK.end - Date.now()) / 1000)); CLK.run = false; } else { if (CLK.left <= 0) { CLK.left = CLK.total; CLK.extra = 0; } CLK.end = Date.now() + CLK.left * 1000; CLK.run = true; } clkSave(); render(); },
  clkReset: function () { CLK.run = false; CLK.left = CLK.total; CLK.extra = 0; clkSave(); render(); },
  // דקת הארכה: מוסיפה דקה לזמן שנותר. בזמן ריצה השעון ממשיך, בעצירה הוא נשאר עצור, ואחרי שהזמן נגמר הדקה מתחילה לרוץ מיד
  clkExtra: function () {
    if ((CLK.extra || 0) >= 10) return;
    if (CLK.run) { CLK.end += 60000; CLK.left = Math.max(0, Math.round((CLK.end - Date.now()) / 1000)); }
    else if (CLK.left <= 0) { CLK.left = 60; CLK.end = Date.now() + 60000; CLK.run = true; }
    else CLK.left += 60;
    CLK.extra = (CLK.extra || 0) + 1; clkSave(); render();
  },
  clkLen: function (d) { if (CLK.run) return; CLK.total = Math.max(60, Math.min(3600, CLK.total + 60 * (+d.d))); CLK.left = CLK.total; CLK.extra = 0; clkSave(); render(); },
  mCur: function (d) { U.rec.cur = +d.i; render(); },
  mGen: function (d) { var ev = evOf(U.rec.evId); if (d.force && !confirm('ליצור מחדש את סדר המשחקים? תוצאות משחקים שנרשמו יימחקו.')) return; mut('POST', '/api/evenings/' + ev.id + '/matches', { op: 'gen', rounds: 1, force: !!d.force }, 'סדר המשחקים נקבע').then(function () { U.rec.cur = 0; render(); }); },
  mScore: function (d) {
    var ev = evOf(U.rec.evId), m = ev.matches[+d.i], a = prompt('שערים ל' + ev.teams[m.a].color + ' (ריק למחיקה)', m.ga == null ? '' : m.ga); if (a === null) return;
    if (a === '') { mut('POST', '/api/evenings/' + ev.id + '/matches', { op: 'score', i: +d.i, ga: null, gb: null }, 'התוצאה נמחקה'); return; }
    var b = prompt('שערים ל' + ev.teams[m.b].color, m.gb == null ? '' : m.gb); if (b === null) return;
    var na = parseInt(a, 10), nb = parseInt(b, 10); if (!(na >= 0) || !(nb >= 0)) return;
    mut('POST', '/api/evenings/' + ev.id + '/matches', { op: 'score', i: +d.i, ga: na, gb: nb }, 'התוצאה נשמרה').then(function () { U.rec.cur = Math.min((+d.i) + 1, ev.matches.length - 1); render(); });
  },
  setOpen: function () { U.f.set = JSON.parse(JSON.stringify(S.settings)); U.modal = { t: 'bset' }; render(); },
  setSave: function () {
    var st = U.f.set, sum = EN.MK.reduce(function (z, k) { return z + Number(st.weights[k] || 0); }, 0);
    if (Math.abs(sum - 100) > 1e-6) return;
    mut('POST', '/api/settings', st, 'הגדרות האיזון נשמרו').then(function (r) { if (r && r.status === 200) { U.modal = null; U.draw.flex = null; render(); } });
  },
  setReset: function () { U.f.set = EN.defaultSettings(); render(); },
  stat: function (d) {
    var ev = evOf(d.ev), s = ev.stats[d.p] || (ev.stats[d.p] = { goals: 0, assists: 0 }); s[d.f] = Math.max(0, (s[d.f] || 0) + (+d.d));
    enqueue('/api/evenings/' + d.ev + '/stat', { pid: d.p, field: d.f, delta: +d.d }); render();
  },
  res: function (d) {
    var t = evOf(d.ev).teams[+d.t], pv = t[d.f]; if (pv == null && d.f !== 'wins') return; t[d.f] = Math.max(0, (pv || 0) + (+d.d));
    enqueue('/api/evenings/' + d.ev + '/result', { team: +d.t, field: d.f, delta: +d.d }); render();
  },
  evLog: function (d) { U.modal = { t: 'evlog', id: d.ev }; render(); },
  evUndo: function (d) { mut('POST', '/api/evenings/' + d.ev + '/events/' + d.id + '/' + (d.u === '1' ? 'undo' : 'redo'), { reqId: rid() }, d.u === '1' ? 'האירוע בוטל' : 'האירוע שוחזר'); },
  evFix: function (d) { var e = evOf(d.ev), names = C.participants(e).map(function (x, i) { return (i + 1) + '. ' + pn(x); }), v = prompt('להעביר לאיזה שחקן? הקלד מספר:\n' + names.join('\n')); if (!v) return; var pid = C.participants(e)[parseInt(v, 10) - 1]; if (!pid) { toast('בחירה לא תקינה', true); return; } mut('POST', '/api/evenings/' + d.ev + '/events/' + d.id + '/correct', { pid: pid, reqId: rid() }, 'האירוע הועבר'); },
  evCheck: function (d) { call('POST', '/api/evenings/' + d.ev + '/recompute', {}).then(function (r) { if (r.status !== 200) return toast('שגיאה', true); if (r.data.consistent) return toast('הכול עקבי: הסיכומים שווים לסכום האירועים'); if (confirm('נמצאו ' + r.data.diffs.length + ' פערים בין הסיכום לאירועים. לתקן לפי יומן האירועים?')) mut('POST', '/api/evenings/' + d.ev + '/recompute', { fix: true }, 'הסיכומים עודכנו לפי האירועים'); }); },
  undo: function (d) { enqueue('/api/evenings/' + d.ev + '/undo', {}); render(); },
  measure: function (d) {
    if (d.on === '0' && !confirm('לסמן הפסדים ותיקו כלא נמדדים בערב הזה?')) return;
    enqueue('/api/evenings/' + d.ev + '/measure', { on: d.on === '1' }); render();
  },
  seasonStart: function () {
    if (PEND.length) { toast('יש פעולות שעדיין לא נשלחו. יש להמתין לחיבור', true); return; }
    var cs = curSeason(); if (!confirm('לסיים את עונה ' + cs + ' ולפתוח את עונה ' + (cs + 1) + '?\nהטבלאות יתחילו מאפס. עונה ' + cs + ' תישמר בארכיון.')) return;
    U.season = null; mut('POST', '/api/season', { action: 'start' }, 'עונה ' + (cs + 1) + ' התחילה');
  },
  seasonUndo: function () { var cs = curSeason(); if (!confirm('לבטל את המעבר ולחזור לעונה ' + (cs - 1) + '?')) return; U.season = null; mut('POST', '/api/season', { action: 'undo' }, 'חזרנו לעונה ' + (cs - 1)); },
  seasonGo: function (d) { U.season = +d.v; U.tab = 'stats'; U.sub.stats = 'wins'; window.scrollTo(0, 0); render(); },
  status: function (d) { mut('POST', '/api/evenings/' + d.ev + '/status', { status: d.s }, d.s === 'played' ? 'הערב נסגר. אפשר עדיין לתקן' : 'הערב נפתח'); },
  summary: function (d) { A.nGo(d); },
  nGo: function (d) { U.news.ev = d.ev; U.news.edit = null; U.news.level = null; U.sub.news = 'articles'; U.tab = 'news'; U.modal = null; window.scrollTo(0, 0); render(); },
  nMode: function (d) { U.news.mode = d.m; render(); },
  nLevel: function (d) { U.news.level = d.v; render(); },
  nDo: function (d) {
    var ev = U.news.ev, b = { type: d.t, action: d.a }, a = ((evOf(ev).news || {})[d.t]) || {};
    if (d.a === 'generate') { if ((a.state === 'approved' || a.state === 'scheduled') && !confirm('הכתבה כבר אושרה. גרסה חדשה תחזיר אותה לאישור. להמשיך?')) return; b.level = U.news.level || a.level || 'hood'; }
    if (d.a === 'publish' && !confirm('לפרסם את הכתבה לכל השחקנים?')) return; if (d.a === 'hide' && !confirm('להסתיר את הכתבה מהשחקנים?')) return;
    U.news.cache = {}; mut('POST', '/api/evenings/' + ev + '/news', b, { generate: 'גרסה חדשה מוכנה', approve: 'הכתבה אושרה', publish: 'הכתבה פורסמה', hide: 'הכתבה הוסתרה', back: 'חזרנו לגרסה הקודמת', unapprove: 'האישור בוטל' }[d.a]);
  },
  nSched: function () { var dt = U.f.nd || evOf(U.news.ev).date; if (!U.f.nt) { toast('יש לבחור שעה', true); return; } mut('POST', '/api/evenings/' + U.news.ev + '/news', { type: 'post', action: 'schedule', date: dt, time: U.f.nt }, 'מועד הפרסום נקבע'); },
  nEdit: function (d) { U.news.edit = d.t; U.news.ed = {}; render(); },
  nEditOff: function () { if (Object.keys(U.news.ed).length && !confirm('לסגור בלי לשמור את השינויים?')) return; U.news.edit = null; U.news.ed = {}; render(); },
  nSave: function (d) { if (!Object.keys(U.news.ed).length) { U.news.edit = null; render(); return; } mut('POST', '/api/evenings/' + U.news.ev + '/news', { type: d.t, action: 'edit', blocks: U.news.ed }, 'השינויים נשמרו. הכתבה ממתינה לאישור').then(function (r) { if (r && r.status === 200) { U.news.edit = null; U.news.ed = {}; U.news.cache = {}; render(); } }); },
  nRoll: function (d) { delete U.news.ed[d.b]; U.news.cache = {}; mut('POST', '/api/evenings/' + U.news.ev + '/news', { type: d.t, action: 'reroll', block: d.b }, 'ניסוח חדש'); },
  nShare: function (d) { var ev = evOf(U.news.ev), a = newsOf(ev)[d.t], m = d.t === 'post' ? U.news.mode : null; openShare('שיתוף: ' + NTYPE[d.t], (d.t === 'pre' ? 'לפני המשחק' : 'סיכום הערב') + ' · ' + fdate(ev.date), window.ShareFormatter.whatsapp(a, m, pn, baseUrl()), 'league-' + d.t); },
  shWa: function () { wa(val('shtxt')); }, // נפתח רק בלחיצה, והמשתף בוחר לאן לשלוח
  shCopy: function () { copy(val('shtxt')); },
  shImg: function () { shareImage(U.modal.sub, val('shtxt'), U.modal.file); },
  shareInv: function (d) { var ev = evOf(d.ev); openShare('הזמנה למשחק', 'הזמנה למשחק', '⚽ *משחקים ביום ' + dname(ev.date) + ', ' + fdate(ev.date) + '*\n' + [ev.time ? 'שעה: ' + ev.time : '', ev.place ? 'מקום: ' + ev.place : '', ev.note || ''].filter(Boolean).join('\n') + '\n\nמי מגיע? מאשרים הגעה בקישור האישי שקיבלתם, או כאן בקבוצה.', 'league-invite'); },
  shareList: function (d) { var ev = evOf(d.ev), inT = ev.teams.length && ev.pub && ev.pub.state === 'published' ? C.participants(ev) : null, y = S.players.filter(function (p) { return inT ? inT.indexOf(p.id) >= 0 : p.active && ev.attendance[p.id] === 'yes'; }); openShare('רשימת משתתפים', 'רשימת משתתפים · ' + fdate(ev.date), '⚽ *משתתפים ביום ' + dname(ev.date) + ', ' + fdate(ev.date) + ' (' + y.length + ')*\n' + (y.map(function (p, i) { return (i + 1) + '. ' + p.name; }).join('\n') || 'עדיין אין מאשרים'), 'league-players'); },
  shareKings: function () { var arr = Object.keys(ST.players).map(function (k) { return ST.players[k]; }).filter(function (x) { return x.nights; }), tb = function (t, k) { return '*' + t + '*\n' + (arr.filter(function (x) { return x[k] > 0; }).sort(function (a, b) { return b[k] - a[k]; }).slice(0, 8).map(function (x, i) { return (i + 1) + '. ' + x.name + ': ' + x[k] + ' (' + (x.nights === 1 ? 'ערב אחד' : x.nights + ' ערבים') + ')'; }).join('\n') || 'אין עדיין'); }; openShare('שיתוף טבלת המלכים', 'מלכי השערים והבישולים' + seasonTag(), tb('מלכי השערים', 'goals') + '\n\n' + tb('מלכי הבישולים', 'assists') + '\n\n' + tb('ניצחונות', 'wins'), 'league-kings'); },
  prOpen: function (d) { var p = pl(d.id); U.f.pr = Object.assign({}, p.profile || {}); U.f.pr.traits = (p.auto || []).map(function (t) { return t.id ? { id: t.id, pub: t.pub !== false } : { text: t.text, pub: t.pub !== false }; }); U.modal = { t: 'profile', id: d.id }; render(); },
  prTrait: function (d) { var T = U.f.pr.traits, t = T.filter(function (x) { return x.id === d.v; })[0]; if (!t) T.push({ id: d.v, pub: true }); else if (t.pub) t.pub = false; else T.splice(T.indexOf(t), 1); render(); },
  prFree: function () { var v = val('pr_free').trim(); if (!v) return; U.f.pr.traits.push({ text: v, pub: true }); render(); },
  prFreeT: function (d) { var t = U.f.pr.traits[+d.i]; t.pub = !t.pub; render(); },
  prFreeX: function (d) { U.f.pr.traits.splice(+d.i, 1); render(); },
  prSave: function (d) { mut('PUT', '/api/players/' + d.id, { profile: U.f.pr }, 'המאפיינים נשמרו').then(function (r) { if (r && r.status === 200) { U.modal = { t: 'player', id: d.id }; render(); } }); },
  photoDel: function (d) { mut('PUT', '/api/players/' + d.id + '/photo', { photo: null }, 'התמונה הוסרה'); },
  linesLoad: function (d) { call('GET', '/api/players/' + d.id + '/lines').then(function (r) { if (r.status === 200) { U.lines = { id: d.id, l: r.data.lines }; render(); } }); },
  tempOk: function (d) { mut('PUT', '/api/players/' + d.id + '/rating', { metrics: RAW(d.id), source: 'אישור דירוג זמני' }, 'הדירוג אושר'); },
  subOpen: function (d) { U.modal = { t: 'sub', ev: d.ev, out: d.id }; render(); },
  subDo: function () {
    var M = U.modal, b = { out: M.out, 'in': val('sub_in'), reqId: rid() }, url = '/api/evenings/' + M.ev + '/substitute'; if (!b['in']) return;
    var go = function () { call('POST', url, b).then(function (r) {
      if (r.status === 200) { S = r.data.state; recompute(); U.modal = null; U.news.cache = {}; render(); toast('ההחלפה נשמרה'); return; }
      if (r.status === 422 && !b.approvedExceptions && confirm(r.data.error + '\nלאשר את החריגה?')) { b.approvedExceptions = r.data.error.split(': ').slice(1).join(': ').split(', '); go(); return; }
      toast(r.data.error || 'שגיאה', true);
    }); }; go();
  },
  editLineup: function (d) {
    var ev = evOf(d.ev), D = U.draw, T = ev.teams.map(function (t) { return t.pids.slice(); }), ids = [].concat.apply([], T);
    if (ids.some(function (i) { return !hasR(i); })) return; D.evId = ev.id; D.k = T.length; D.sel = {}; ids.forEach(function (i) { D.sel[i] = 1; });
    D.colors = ev.teams.map(function (t) { return t.color; }); D.res = { teams: T, ctx: drawCtx(ids, D.k), eng: null, ids: ids }; D.pend = D.pick = D.swap = D.note = null; D.touched = true; U.tab = 'games'; U.sub.games = 'draw'; render(); var dr = document.getElementById('drawres'); if (dr) dr.scrollIntoView(); toast('ההרכב השמור פתוח לשינוי');
  },
  addToTeam: function () { var D = U.draw, id = U.f.addP, t = +(U.f.addT || 0); if (!id || D.res.ids.indexOf(id) >= 0) { toast('יש לבחור שחקן', true); return; } D.pend = { kind: 'add', add: id, title: 'הוספת ' + pn(id) + ' ל' + D.colors[t], teams: D.res.teams.map(function (x, i) { return i === t ? x.concat([id]) : x.slice(); }), ids: D.res.ids.concat([id]) }; D.pick = null; U.f.addP = ''; render(); },
  drawDrop: function () { U.draw.res = null; U.draw.pend = null; render(); },
  mApply: function () { if (confirm('לעדכן את הניצחונות, ההפסדים והתיקו של כל קבוצה לפי תוצאות המשחקים? הערכים שבמונים יוחלפו.')) mut('POST', '/api/evenings/' + U.rec.evId + '/matches', { op: 'apply' }, 'המונים עודכנו'); },
  defTrack: function (d) { mut('POST', '/api/evenings/' + d.ev + '/deftrack', { on: d.on === '1' }, d.on === '1' ? 'המדידה הופעלה' : 'המדידה הופסקה'); },
  cmpRun: function () {
    var up = nextEv(), yes = up ? S.players.filter(function (p) { return p.active && up.attendance[p.id] === 'yes'; }).map(function (p) { return p.id; }) : [], lp = newsEvs()[0], ids = yes.length >= 6 ? yes : lp ? C.participants(lp) : [], k = yes.length >= 6 ? U.draw.k : lp ? lp.teams.length : 3; ids = ids.filter(hasR);
    if (ids.length < 2 * k) { toast('אין מספיק משתתפים להשוואה', true); return; } U.cmpBusy = true; render();
    setTimeout(function () { var Rm = {}, tr = {}, prev = []; ids.forEach(function (i) { Rm[i] = R(i); tr[i] = pl(i).traits || ''; }); U.cmpR = { who: ids.length + ' משתתפים ל-' + k + ' קבוצות (' + (yes.length >= 6 ? 'המאשרים למשחק הקרוב' : 'משתתפי הערב האחרון') + ')', rows: window.DrawCompare.methods({ ids: ids, k: k, ratings: Rm, traits: tr, settings: S.settings, adj: drawAdj(ids), chem: (S.perf && S.perf.chem) || null, chemCap: PF.DEFAULTS.teamChemCapPts, prevTeams: prev, learned: (S.learning && S.learning.draw) || null }) }; U.cmpBusy = false; render(); }, 30);
  },
  viewDo: function (d) { if (d.a === 'revoke' && !confirm('לבטל את קישור הצפייה? מי שמחזיק בו לא יוכל להיכנס.')) return; mut('POST', '/api/view-link', { action: d.a }, d.a === 'create' ? 'הקישור נוצר' : 'הקישור בוטל'); },
  viewCopy: function () { copy(baseUrl() + '?k=' + S.settings.viewKey); },
  privacy: function (d) { mut('POST', '/api/privacy', { hideRatings: d.v === '1' }, 'נשמר'); },
  auditLoad: function () { call('GET', '/api/audit').then(function (r) { if (r.status === 200) { U.audit = r.data.entries; render(); } else toast('היומן אינו זמין', true); }); },
  pasteOpen: function () { U.paste = U.paste || { text: '', rows: null }; U.modal = { t: 'paste' }; render(); },
  pasteParse: function () {
    var P = U.paste; P.text = val('pst_text'); var names = parseNames(P.text);
    if (!names.length) { toast('לא זוהו שמות ברשימה', true); return; }
    P.rows = names.map(function (n) { var m = matchName(n); return { raw: n, pid: m.pid, status: m.status, cands: m.cands }; }); render();
  },
  pasteBack: function () { U.paste.rows = null; render(); },
  pstSet: function (i, v) { var r = U.paste.rows[+i]; if (v === '__skip') { r.pid = null; r.status = 'skip'; } else if (v === '__new' || !v) { r.pid = null; r.status = v ? 'new' : 'amb'; } else { r.pid = v; r.status = 'ok'; } render(); },
  pasteApply: function () {
    var st = pasteState(); U.draw.sel = {}; st.ids.forEach(function (i) { U.draw.sel[i] = 1; }); U.draw.res = null; U.modal = null; toast(st.ids.length + ' משתתפים נקלטו'); render();
  },
  cmplOpen: function (d) { U.f.m = emptyM(0); U.modal = { t: 'cmpl', id: d.id, back: d.back || null }; render(); },
  cmplClose: function () { U.modal = U.modal.back ? { t: 'paste' } : null; render(); },
  cmplSave: function (d) {
    var back = U.modal.back, m = U.f.m, ms = missing(d.id), b = {}; ms.forEach(function (k) { if (m[k]) b[k] = m[k]; });
    if (!Object.keys(b).length) { toast('לא סומן אף מדד', true); return; }
    U.modal = back ? { t: 'paste' } : null; mut('POST', '/api/players/' + d.id + '/complete', { metrics: b }, 'המדדים נשמרו במאגר');
  },
  newpOpen: function (d) { U.f.m = emptyM(0); U.modal = { t: 'newp', i: +d.i, name: U.paste.rows[+d.i].raw }; render(); },
  newpBack: function () { U.modal = { t: 'paste' }; render(); },
  newpSave: function (d) {
    var m = U.f.m, i = U.modal.i, name = val('pst_name').trim(); if (!name) { toast('חסר שם', true); return; } if (!m.general) { toast('יש לדרג לפחות דירוג כללי', true); return; }
    var metrics = d.q ? { general: m.general } : m;
    mut('POST', '/api/players', { name: name, traits: '', metrics: metrics, temp: true }, 'השחקן נשמר במאגר').then(function (r) {
      var np = r && r.status === 200 ? S.players.filter(function (p) { return p.name === name; })[0] : null;
      if (np) { var row = U.paste.rows[i]; row.pid = np.id; row.status = 'ok'; U.modal = { t: 'paste' }; render(); }
    });
  },
  copyTxt: function (d) { copy(d.t); }, waTxt: function (d) { wa(d.t); },
  rekey: function (d) { if (!confirm('להנפיק קישור חדש? הקישור הישן יפסיק לעבוד מיד.')) return; mut('POST', '/api/players/' + d.id + '/rekey', {}, 'הונפק קישור חדש. יש לשלוח אותו לשחקן'); },
  loginCode: function () { // כניסה בהקלדת קוד. מקבל גם קישור מלא שהודבק, ושולף ממנו את המפתח
    var v = val('lg_code').trim(), m = v.match(/[?&]k=([^&#\s]+)/); if (m) v = m[1];
    if (!v) { LOGIN_ERR = 'יש להקליד קוד כניסה.'; render(); return; }
    if (!/^[\x21-\x7e]+$/.test(v)) { LOGIN_ERR = 'הקוד מכיל רק אותיות באנגלית וספרות. יש לבדוק שהמקלדת באנגלית.'; render(); return; }
    KEY = v; try { localStorage.setItem('fl_key', v); } catch (e) { }
    load().then(function (r) { if (r.status === 401) { KEY = null; try { localStorage.removeItem('fl_key'); } catch (e) { } } else flush(); });
  },
  viewSet: function () { mut('POST', '/api/view-link', { action: 'set', code: val('vk_code') }, 'קוד הכניסה לכולם נשמר'); },
  logout: function () {
    if (PEND.length && !confirm('יש ' + PEND.length + ' פעולות שעדיין לא נשלחו ויאבדו. להמשיך?')) return;
    PEND = []; savePend(); try { localStorage.removeItem('fl_key'); history.replaceState(null, '', location.pathname); } catch (e) { }
    KEY = null; S = null; U.modal = null; U.f.m = null; U.tab = 'home'; LOGIN_ERR = DEMO ? '' : 'התנתקת. כדי להיכנס שוב יש לפתוח את הקישור האישי שלך.'; render();
  },
  mvp: function (d) { mut('POST', '/api/evenings/' + d.ev + '/mvp', { candidate: d.id }, 'ההצבעה נשמרה'); },
  rateT: function (d) { U.f.target = d.id; U.f.m = mySub(d.id) || emptyM(0); render(); },
  star: function (d, e, el) {
    var k = d.k, v = +d.v, cur; if (!U.f.m) U.f.m = emptyM(0); cur = U.f.m[k];
    U.f.m[k] = cur === v ? v - 0.5 : cur === 0.5 && v === 1 ? 0 : v; el.parentNode.innerHTML = starBtns(k, U.f.m[k]);
  },
  sendRating: function () {
    var m = U.f.m; if (C.MKEYS.some(function (k) { return !m[k]; })) { toast('יש לדרג את כל ששת המדדים', true); return; }
    mut('POST', '/api/ratings', { target: U.f.target, metrics: m }, 'נשלח למנהל').then(function (r) { if (r && r.status === 200) { U.f.m = mySub(U.f.target) || emptyM(0); render(); } });
  },
  addPlayer: function () { U.f.m = emptyM(3); U.modal = { t: 'addPlayer' }; render(); },
  saveAdd: function () { var b = { name: val('f_name'), traits: val('f_traits'), metrics: U.f.m, temp: !!(document.getElementById('f_temp') || {}).checked }; U.modal = null; mut('POST', '/api/players', b, 'השחקן נוסף'); },
  editPlayer: function (d) { U.modal = { t: 'editPlayer', id: d.id }; render(); },
  saveEdit: function (d) { var b = { name: val('f_name'), traits: val('f_traits') }; U.modal = { t: 'player', id: d.id }; mut('PUT', '/api/players/' + d.id, b, 'נשמר'); },
  toggleActive: function (d) { mut('PUT', '/api/players/' + d.id, { active: !pl(d.id).active }); },
  editRating: function (d) { U.f.m = Object.assign({}, RAW(d.id)); U.modal = { t: 'rating', id: d.id }; render(); },
  rateAdmin: function (d) { A.editRating(d); },
  lrnToggle: function (d) { mut('POST', '/api/learning/settings', { learnedDraw: d.on === '1' }, d.on === '1' ? 'הדירוג הלומד הופעל' : 'הדירוג הלומד כובה'); },
  lrnAll: function () { var r = S.learning.recommendations, sel = U.lsel || (U.lsel = {}), all = r.every(function (x) { return sel[x.key]; }); r.forEach(function (x) { sel[x.key] = !all; }); render(); },
  lrnDecide: function (d) {
    var sel = U.lsel || {}, items = S.learning.recommendations.filter(function (r) { return sel[r.key]; }).map(function (r) { return { key: r.key, action: d.a }; }); if (!items.length) return;
    if (d.a === 'approve' && !confirm('לאשר ' + items.length + ' שינויי דירוג רשמי של חצי כוכב?')) return;
    U.lsel = {}; mut('POST', '/api/learning/decide', { items: items }, d.a === 'approve' ? 'הדירוגים עודכנו ונרשמו בהיסטוריה' : 'ההמלצות נדחו');
  },
  passOk: function (d) { mut('POST', '/api/players/' + d.id + '/complete', { confirmPassing: true }, 'דירוג המסירות אושר'); },
  votesClose: function (d) { mut('POST', '/api/evenings/' + d.ev + '/votes', { closed: d.c === '1' }, d.c === '1' ? 'ההצבעות נסגרו' : 'ההצבעות נפתחו מחדש'); },
  awardSave: function (d) { var pid = U.f.awPid, rs = val('aw_reason').trim(); if (!pid) { toast('יש לבחור שחקן', true); return; } if (rs.length < 3) { toast('יש לכתוב נימוק', true); return; } U.f.awPid = ''; mut('POST', '/api/evenings/' + d.ev + '/award', { pid: pid, reason: rs }, 'הבחירה הידנית נשמרה'); },
  awardClear: function (d) { mut('POST', '/api/evenings/' + d.ev + '/award', { clear: true }, 'הבחירה הידנית בוטלה'); },
  awGo: function (d) { U.tab = 'stats'; U.sub.stats = 'awards'; U.f.awEv = d.ev; U.season = null; window.scrollTo(0, 0); render(); },
  awShare: function (d) { var ev = evOf(d.ev); openShare('מצטייני המחזור', fdate(ev.date), awText(ev), 'awards-' + ev.date); },
  saveRating: function (d) { var b = { metrics: U.f.m, note: val('f_note') }; U.modal = { t: 'player', id: d.id }; mut('PUT', '/api/players/' + d.id + '/rating', b, 'הדירוג עודכן'); },
  saveAdminEval: function (d) { var b = { target: d.id, metrics: U.f.m }; U.modal = null; mut('POST', '/api/ratings', b, 'הערכת מנהל נשמרה'); },
  link: function (d) { U.modal = { t: 'link', id: d.id }; render(); },
  adminLink: function () { copy(baseUrl() + '?k=' + KEY); },
  applySugg: function (d) {
    var x = S.suggestions[+d.i], m = Object.assign({}, RAW(x.pid)); m[x.metric] = x.suggested;
    mut('PUT', '/api/players/' + x.pid + '/rating', { metrics: m, source: 'הצעת מערכת שאושרה', note: x.why.join(' · ') }, 'הדירוג עודכן');
  },
  dismissSugg: function (d) { mut('POST', '/api/dismiss', { key: S.suggestions[+d.i].key }, 'ההצעה נדחתה'); },
  backup: function () {
    call('GET', '/api/backup').then(function (r) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r.data)], { type: 'application/json' })); a.download = 'league-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); });
  },
  restore: function () {
    var f = document.getElementById('restoreFile').files[0]; if (!f) { toast('בחר קובץ גיבוי', true); return; }
    if (!confirm('השחזור יחליף את כל הנתונים הקיימים. להמשיך?')) return;
    f.text().then(function (t) { mut('POST', '/api/restore', { db: JSON.parse(t) }, 'הנתונים שוחזרו'); });
  }
};
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-act]'); if (!el) return;
  var fn = A[el.dataset.act]; if (fn) fn(el.dataset, e, el);
});
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'lg_code') A.loginCode(); else if (e.key === 'Enter' && e.target.id === 'vk_code') A.viewSet(); });
document.addEventListener('change', function (e) {
  var k = e.target.dataset && e.target.dataset.chg; if (k === 'season') { var sv = e.target.value; U.season = sv === 'all' ? sv : sv ? +sv : null; render(); } else if (k === 'newsEv') { U.news.ev = e.target.value; U.news.edit = null; U.news.ed = {}; U.news.level = null; render(); } else if (k) { U.f[k] = e.target.value; render(); }
  var ph = e.target.dataset && e.target.dataset.photo; if (ph && e.target.files[0]) photoUp(ph, e.target.files[0]);
  var q = e.target.dataset && e.target.dataset.pst; if (q != null) A.pstSet(q, e.target.value);
  var ls = e.target.dataset && e.target.dataset.lsel; if (ls) { (U.lsel || (U.lsel = {}))[ls] = e.target.checked; render(); }
  var sf = e.target.dataset && e.target.dataset.set;
  if (sf && U.f.set) {
    var pr = sf.split(':'), t = e.target, st = U.f.set, v = t.type === 'checkbox' ? t.checked : t.value, sd = st.styles.filter(function (z) { return z.id === pr[1]; })[0];
    if (pr[0] === 'w') st.weights[pr[1]] = Number(v); else if (pr[0] === 'se' && sd) sd.enabled = !!v; else if (pr[0] === 'sm' && sd) sd.mode = v; else if (pr[0] === 'sw' && sd) sd.weight = Number(v); else if (pr[0] === 'flex') st.flex = Number(v); else if (pr[0] === 'cap') st.metricCap = Math.max(0, Math.min(20, Number(v) || 0));
    render();
  }
});

// טקסט שנכתב בשדות ארוכים נשמר תוך כדי הקלדה, כדי שרענון מסך לא ימחק אותו
document.addEventListener('input', function (e) {
  var d = e.target.dataset || {}; if (d.ned) U.news.ed[d.ned] = e.target.value; if (d.pr && U.f.pr) U.f.pr[d.pr] = e.target.value;
});
function photoUp(id, file) { // חיתוך לריבוע והקטנה במכשיר לפני השליחה
  var im = new Image(), u = URL.createObjectURL(file);
  im.onload = function () { var n = 192, c = document.createElement('canvas'), m = Math.min(im.width, im.height), q = 0.85, out; c.width = c.height = n; c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, n, n); do { out = c.toDataURL('image/jpeg', q); q -= 0.15; } while (out.length > 40000 && q > 0.1); URL.revokeObjectURL(u); mut('PUT', '/api/players/' + id + '/photo', { photo: out }, 'התמונה נשמרה'); };
  im.onerror = function () { URL.revokeObjectURL(u); toast('הקובץ אינו תמונה שאפשר לקרוא', true); }; im.src = u;
}

/* ---------- אתחול ---------- */
(function init() {
  if (!DEMO) {
    var m = location.search.match(/[?&]k=([^&]+)/);
    try { if (m) { localStorage.setItem('fl_key', m[1]); } KEY = localStorage.getItem('fl_key'); } catch (e) { KEY = m ? m[1] : null; }
    if (!KEY) render(); else load().then(flush);
    setInterval(function () {
      if (document.visibilityState !== 'visible' || !S || PEND.length) return;
      call('GET', '/api/state').then(function (r) {
        if (r.status === 401) { S = null; LOGIN_ERR = 'הקישור אינו מזוהה, בוטל, או שהשחקן אינו פעיל. יש לפנות למנהל לקבלת קישור חדש.'; render(); return; }
        if (r.status === 200 && S && r.data.rev !== S.rev && !U.modal && !U.news.edit && !PEND.length) { S = r.data; recompute(); render(); }
      });
    }, 8000);
  } else render();
})();
})();
