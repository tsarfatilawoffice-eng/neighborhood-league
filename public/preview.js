/* קובץ שנוצר אוטומטית מ-src/domain/commentary/preview.js באמצעות scripts/build.js. אין לערוך כאן. */
/* PreMatchPreview: כתבת טרום־משחק מההרכב שכבר נקבע. מחזיר גושי טקסט עם מזהה קבוע, כדי שאפשר יהיה לערוך ולהחליף כל משפט בנפרד. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, H = node ? require('./humor.js') : root.HumorEngine, T = node ? require('./templates.js') : root.TemplateLibrary, TA = node ? require('./team-analysis.js') : root.TeamAnalysis;
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  function dm(d) { var p = d.split('-'); return p[2] + '.' + p[1]; }
  /* inp: { ev, players, ratings (צילום מעת ההגרלה), strength:[כוח קבוצה], gap, draw (נתוני החיפוש, רק אם ההרכב לא שונה מאז), facts:{pid}, past:[ערבים קודמים], pairs:[שילובים שנמדדו], level, seed, usage } */
  function build(inp) {
    var ev = inp.ev, c = H.ctx(inp.seed, inp.level, inp.usage), blocks = [], teams = ev.teams.map(function (t) { return t.pids; }), pl = {}, tr = {}, n = [].concat.apply([], teams).length;
    inp.players.forEach(function (p) { pl[p.id] = p; });
    var nm = function (i) { return pl[i] ? pl[i].name : '?'; }, add = function (id, k, s, text, x) { blocks.push(Object.assign({ id: id, k: k, s: s, text: text }, x || {})); };
    var v = { day: DAYS[new Date(ev.date + 'T12:00:00').getDay()], date: dm(ev.date), count: n, k: teams.length };
    [].concat.apply([], teams).forEach(function (i) { tr[i] = H.traitsOf(pl[i], inp.ratings[i]); });
    var head = function (key, pool) { return H.fill(H.pick(c, '*', H.cands('HEADS.' + key, pool)).t, v); };
    add('title', 'title', 'hum', head('title', T.TITLE)); add('intro', 'intro', 'hum', head('intro', T.INTRO));
    var claims = { teams: [] };
    ev.teams.forEach(function (t, ti) {
      var ax = TA.axes(inp.ratings, teams, ti), cs = TA.combos(t.pids, (function () { var o = {}; t.pids.forEach(function (i) { o[i] = tr[i].ids; }); return o; })()), tm = { team: ti, color: t.color };
      var L = function (l) { return l.map(TA.axLabel).join(' וב'); };
      var tt = function (id, k, key, pool, w) { add('t' + ti + id, k, 'hum', H.fill(H.pick(c, '*', H.cands(key + '.' + w, pool[w])).t, { c: t.color }), tm); };
      tt('title', 'teamtitle', 'TEAMT', T.TEAMT, ax.strong[0] || 'even');
      add('t' + ti + 'pro', 'teampro', 'pro', (ax.strong.length ? 'בולטים ביחס לשאר ב' + L(ax.strong) + (ax.weak.length ? ', ופחות ב' + L(ax.weak) : '') : ax.weak.length ? 'מאוזנים ברוב התחומים, ופחות בולטים ב' + L(ax.weak) : 'מאוזנים ביחס לשאר בכל התחומים') + '.', tm);
      var key = ax.strong[0] || 'even'; add('t' + ti + 'hum', 'teamhum', 'hum', H.fill(H.pick(c, '*', H.cands('TEAM.' + key, T.TEAM[key])).t, { c: t.color }), tm);
      tt('ch', 'challenge', 'CHALL', T.CHALL, ax.weak[0] || 'even');
      t.pids.forEach(function (i) { add('p:' + i, 'player', 'hum', H.playerPre(c, i, { n: nm(i), traits: tr[i], facts: inp.facts[i] }), { team: ti, color: t.color, pid: i }); });
      // שילובים: עד שניים מהמאפיינים, ועובדה אחת מהרישום
      var left = cs.slice(), got = 0; while (left.length && got < 2) { var q = left.splice(Math.floor(c.rd() * left.length), 1)[0]; add('t' + ti + 'c' + got, 'combo', 'hum', H.fill(H.pick(c, '*', H.cands('COMBO.' + q.id, T.COMBO[q.id])).t, q.list ? { list: H.names(q.list.map(nm)) } : { a: nm(q.a), b: nm(q.b) }), Object.assign({ pids: q.list || [q.a, q.b] }, tm)); got++; }
      var ms = (inp.pairs || []).filter(function (q) { return t.pids.indexOf(q.a) >= 0 && t.pids.indexOf(q.b) >= 0; })[0], tg = TA.together(t.pids, inp.past);
      if (ms) add('t' + ti + 'f', 'fact', 'pro', nm(ms.a) + ' ו' + nm(ms.b) + ' כבר שיחקו יחד ב-' + ms.nights + ' ערבים, והקבוצות שלהם הצליחו מעל הצפוי.', tm);
      else if (tg) add('t' + ti + 'f', 'fact', 'pro', H.names(tg.ids.map(nm)) + ' היו באותה קבוצה גם ב-' + dm(tg.date) + (tg.wins ? ' (' + H.wt(tg.wins) + ')' : '') + '.', tm);
      else if (inp.past.length) add('t' + ti + 'f', 'fact', 'pro', 'הרכב חדש לגמרי: אף שניים מהם לא היו באותה קבוצה בערבים שנרשמו.', tm);
      tt('close', 'teamclose', 'TEAMC', { all: T.TEAMC }, 'all');
      var sup = cs.filter(function (q) { return q.id === 'supply'; })[0]; claims.teams.push({ color: t.color, strong: ax.strong, scorer: sup ? sup.b : (t.pids.filter(function (i) { return tr[i].ids.indexOf('finisher') >= 0 || tr[i].ids.indexOf('attacker') >= 0; })[0] || null) });
    });
    var g = Math.round(inp.gap * 10) / 10, tight = inp.gap <= 1.5, d = inp.draw && inp.draw.meta, mx = inp.strength.indexOf(Math.max.apply(0, inp.strength)); claims.tight = tight; claims.fav = tight ? null : ev.teams[mx].color;
    add('balance', 'balance', 'pro', (inp.draw ? 'ההרכבים נקבעו בהגרלה שוויונית לפי נתוני הליגה.' : 'ההרכבים נקבעו בהגרלה ועודכנו אחריה.') + ' פער הכוחות בין הקבוצה החזקה לחלשה: ' + g + ' מתוך 100.' + (d && d.leaves ? (d.method === 'exhaustive' ? ' נבדקו כל ' : ' נבדקו ') + d.leaves.toLocaleString('he-IL') + (d.method === 'exhaustive' ? ' החלוקות האפשריות.' : ' חלוקות.') : ''));
    add('balhum', 'balhum', 'hum', head(tight ? 'even' : 'uneven', tight ? T.EVEN : T.UNEVEN)); add('close', 'close', 'hum', head('close', T.CLOSE));
    return { blocks: blocks, picks: c.picks, claims: claims, power: inp.strength.map(function (x) { return Math.round(x * 10) / 10; }), traits: (function () { var o = {}; Object.keys(tr).forEach(function (i) { o[i] = tr[i].ids.concat(tr[i].custom); }); return o; })() };
  }
  var api = { build: build };
  if (node) module.exports = api; else root.PreMatchPreview = api;
})(typeof window !== 'undefined' ? window : {});
