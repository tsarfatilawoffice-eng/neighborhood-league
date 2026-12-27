/* קובץ שנוצר אוטומטית מ-src/domain/awards/awards.js באמצעות scripts/build.js. אין לערוך כאן. */
/* מצטייני המחזור והיכל התהילה (AwardsEngine, V3.2). עצמאי: בלי UI, בלי מסד נתונים ובלי שרת. פונקציות טהורות.
 *
 * מחזור = ערב משחקים שהסתיים. לכל מחזור: שחקן המחזור, מלך השערים, מלך הבישולים, מצטיין ההגנה, השחקן הקבוצתי,
 * השחקן המשתפר, הצמד המצטיין, הפתעת המחזור וקבוצת המחזור.
 *
 * שחקן המחזור, משקלי פתיחה: תרומה לניצחונות 25, ביצועים אישיים לפי תפקיד 25, מעבר לצפוי 20,
 * קבוצתיות ותרומה לחברים 15, הצבעות שחקנים 10, הערכת מנהל 5.
 *   רכיב שלא נמדד מוחרג ויתר המשקלים מנורמלים. פחות מ-50% מהמשקל נמדד: הבחירה מסומנת כחלקית. פחות מ-35%: אין תואר.
 *   מניעת ספירה כפולה: שערים נספרים כערך מוחלט רק ב"ביצועים אישיים", בישולים רק ב"קבוצתיות",
 *   ו"מעבר לצפוי" נמדד כהפרש מול הצפוי (לשחקן לפי ההיסטוריה שלו ולקבוצה לפי התחזית), לא כערך מוחלט.
 *   שחקן הגנתי (הגנה גבוהה מהתקפה בדירוג הרשמי) נמדד לפי פעולות הגנה ושערי החובה של קבוצתו ולא לפי שערים.
 *   הדירוג בכוכבים אינו נכנס לציון, ולכן אין עדיפות לשחקני חמישה כוכבים. מי שלא שיחק אינו מועמד.
 * שוויון: זכייה משותפת. תואר שנדרשים לו נתונים שלא נאספו אינו מוענק.
 * התארים אינם מזינים את הדירוג: אין בונוס דירוג על זכייה, כי אותם ביצועים כבר נספרים במנוע הלמידה.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Awards = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 1;
  var W = { wins: 25, personal: 25, expected: 20, teamwork: 15, votes: 10, admin: 5 };
  var WLABEL = { wins: 'תרומה לניצחונות', personal: 'ביצועים אישיים לפי תפקיד', expected: 'מעבר לרמה הצפויה', teamwork: 'קבוצתיות ותרומה לחברים', votes: 'הצבעות שחקנים', admin: 'הערכת מנהל' };
  var TITLE = { mvp: 'שחקן המחזור', topScorer: 'מלך השערים', topAssists: 'מלך הבישולים', defense: 'מצטיין ההגנה', teamPlayer: 'השחקן הקבוצתי', improver: 'השחקן המשתפר', duo: 'הצמד המצטיין', surprise: 'הפתעת המחזור', team: 'קבוצת המחזור' };
  var P = { FULL: 50, MIN: 35, MIN_VOTERS: 3, PRIOR_NIGHTS: 3, IMPROVE_MIN: 1, SURPRISE_MIN: 0.3, SEASON_MIN_NIGHTS: 3, SEASON_SHARE: 0.4, DUO_NIGHTS: 4, IMPROVE_NIGHTS: 6 };

  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function cnt(n, one, many) { return n === 1 ? one : n + ' ' + many; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function max(a) { return a.length ? Math.max.apply(0, a) : 0; }
  function isDef(o) { return !!o && o.defense != null && o.attack != null && o.defense > o.attack; }
  function tops(rows, val, minV) { // כל מי שבראש, כולל שוויון. בלי ערך חיובי: אין זוכה
    var mx = max(rows.map(val)); if (!(mx > (minV == null ? 0 : minV))) return null;
    return { winners: rows.filter(function (r) { return Math.abs(val(r) - mx) < 1e-9; }), value: mx };
  }
  function pct(vals, v) { var b = vals.filter(function (x) { return x < v; }).length, e = vals.filter(function (x) { return x === v; }).length; return vals.length ? (b + e / 2) / vals.length : 0.5; }

  /* inp: { ev, official: {pid: דירוג רשמי בעת הערב}, prior: {pid: { nights, perNight (שערים + 0.7 בישולים לערב, לפני הערב הזה) }},
            expectedShare: [חלק הניצחונות הצפוי לכל קבוצה] או null, submissions: [הערכות של הערב הזה], votesClosed, override } */
  function evening(inp) {
    var ev = inp.ev, off = inp.official || {}, teams = ev.teams || [], rows = [], st = ev.stats || {};
    var ms = (ev.matches || []).filter(function (m) { return m.ga != null && m.gb != null; });
    var tInfo = teams.map(function (t, ti) {
      var known = t.losses != null && t.draws != null, games = known ? (t.wins || 0) + t.losses + t.draws : null, ag = [], gf = 0;
      ms.forEach(function (m) { if (m.a === ti) { ag.push(m.gb); gf += m.ga; } else if (m.b === ti) { ag.push(m.ga); gf += m.gb; } });
      var goals = sum(t.pids.map(function (id) { return (st[id] || {}).goals || 0; }));
      return { idx: ti, color: t.color, wins: t.wins || 0, games: games, share: games ? ((t.wins || 0) + 0.5 * t.draws) / games : null, against: ag.length ? sum(ag) / ag.length : null, diff: ag.length ? gf - sum(ag) : null, goals: goals, matches: ag.length };
    });
    var anyResult = tInfo.some(function (t) { return t.wins > 0 || (t.games || 0) > 0; }), allGames = tInfo.every(function (t) { return t.games != null && t.games > 0; }), maxWins = max(tInfo.map(function (t) { return t.wins; }));
    teams.forEach(function (t, ti) { t.pids.forEach(function (id) { var s = st[id] || {}; rows.push({ pid: id, team: ti, g: s.goals || 0, a: s.assists || 0, act: ev.defTrack ? (s.steals || 0) + (s.stops || 0) + (s.saves || 0) : null, def: isDef(off[id]), rating: off[id] ? off[id].general : null }); }); });
    if (!rows.length) return { version: VERSION, status: 'none', awards: {}, table: [], note: 'אין הרכבים בערב הזה' };
    var votes = ev.mvp || {}, voters = Object.keys(votes).filter(function (v) { return rows.some(function (r) { return r.pid === v; }) && votes[v] !== v; }), vc = {}; voters.forEach(function (v) { vc[votes[v]] = (vc[votes[v]] || 0) + 1; });
    var votesOk = voters.length >= P.MIN_VOTERS, maxV = max(rows.map(function (r) { return vc[r.pid] || 0; }));
    var subs = (inp.submissions || []).filter(function (s) { return s.evening === ev.id || (!s.evening && s.date === ev.date); });
    var adm = {}, tw = {}; subs.forEach(function (s) { if (s.rater === 'admin') { if (s.metrics && s.metrics.general != null) adm[s.target] = s.metrics.general; } if (s.rater !== s.target && s.metrics && s.metrics.teamwork != null) (tw[s.target] = tw[s.target] || []).push(s.metrics.teamwork); });
    var maxG = max(rows.map(function (r) { return r.g; })), maxAct = max(rows.map(function (r) { return r.act || 0; })), agVals = tInfo.filter(function (t) { return t.against != null; }).map(function (t) { return t.against; });
    var outVals = rows.map(function (r) { return r.g + 0.7 * r.a; });
    rows.forEach(function (r) {
      var t = tInfo[r.team], C = {}, why = {};
      // תרומה לניצחונות: הישג הקבוצה. חלק מהציון בלבד, כדי לא לייחס את כל הצלחת הקבוצה לכל שחקן
      if (anyResult) { C.wins = allGames ? t.share : (maxWins ? t.wins / maxWins : 0); why.wins = t.wins + ' ניצחונות' + (t.games ? ' ב-' + t.games + ' משחקים' : ''); }
      // ביצועים אישיים לפי תפקיד
      if (r.def) {
        var parts = []; if (r.act != null && maxAct > 0) parts.push({ v: r.act / maxAct, w: 0.6 }); if (t.against != null && agVals.length > 1 && max(agVals) > Math.min.apply(0, agVals)) parts.push({ v: (max(agVals) - t.against) / (max(agVals) - Math.min.apply(0, agVals)), w: 0.4 });
        if (parts.length) { C.personal = sum(parts.map(function (p) { return p.v * p.w; })) / sum(parts.map(function (p) { return p.w; })); why.personal = 'שחקן הגנתי: ' + (r.act != null ? r.act + ' פעולות הגנה' : '') + (r.act != null && t.against != null ? ', ' : '') + (t.against != null ? r2(t.against) + ' שערי חובה למשחק לקבוצה' : ''); }
        else why.personal = 'שחקן הגנתי, ולא נמדדו נתוני הגנה. אינו נמדד לפי שערים';
      } else if (maxG > 0) { C.personal = r.g / maxG; why.personal = r.g + ' שערים'; }
      // מעבר לצפוי: השחקן מול הממוצע שלו עד כה, והקבוצה מול התחזית
      var ex = [], pr = inp.prior && inp.prior[r.pid];
      if (!r.def && pr && pr.nights >= P.PRIOR_NIGHTS) { var d = (r.g + 0.7 * r.a) - pr.perNight; ex.push(Math.max(0, Math.min(1, 0.5 + d / 4))); why.expected = Math.abs(d) < 0.05 ? 'כמו הממוצע האישי' : (d > 0 ? 'מעל הממוצע האישי ב-' : 'מתחת לממוצע האישי ב-') + r1(Math.abs(d)); }
      if (inp.expectedShare && inp.expectedShare[r.team] != null && allGames) { var totalShare = sum(tInfo.map(function (x) { return x.share; })), act = totalShare ? t.share / totalShare : 0, dv = act - inp.expectedShare[r.team]; ex.push(Math.max(0, Math.min(1, 0.5 + dv * 2))); why.expected = (why.expected ? why.expected + ', ' : '') + 'הקבוצה ' + (dv >= 0 ? 'מעל' : 'מתחת ל') + 'תחזית'; }
      if (ex.length) C.expected = sum(ex) / ex.length;
      // קבוצתיות: בישולים מתוך שערי הקבוצה, והערכות קבוצתיות של הערב
      var tp = []; if (t.goals > 0) tp.push(Math.min(1, r.a / t.goals * 2)); if (tw[r.pid]) tp.push(sum(tw[r.pid]) / tw[r.pid].length / 5);
      if (tp.length) { C.teamwork = sum(tp) / tp.length; why.teamwork = cnt(r.a, 'בישול אחד', 'בישולים') + (tw[r.pid] ? ', הערכת קבוצתיות ' + r1(sum(tw[r.pid]) / tw[r.pid].length) : ''); }
      if (votesOk && maxV > 0) { C.votes = (vc[r.pid] || 0) / maxV; why.votes = (vc[r.pid] || 0) + ' קולות'; }
      if (adm[r.pid] != null) { C.admin = adm[r.pid] / 5; why.admin = 'הערכת מנהל ' + adm[r.pid]; }
      var mw = 0, sc = 0; Object.keys(W).forEach(function (k) { if (C[k] != null) { mw += W[k]; sc += W[k] * C[k]; } });
      r.measured = mw; r.score = mw ? r1(100 * sc / mw) : null;
      r.components = Object.keys(W).map(function (k) { return { id: k, label: WLABEL[k], target: W[k], weight: C[k] != null && mw ? r1(100 * W[k] / mw) : 0, value: C[k] != null ? r2(C[k]) : null, why: why[k] || (C[k] != null ? '' : 'לא נמדד') }; });
    });
    var A = {}, pidOf = function (r) { return r.pid; };
    // שחקן המחזור
    var cand = rows.filter(function (r) { return r.score != null && r.measured >= P.MIN; }), best = tops(cand, function (r) { return r.score; });
    if (best) { var w0 = best.winners[0]; A.mvp = { winners: best.winners.map(pidOf), score: best.value, partial: w0.measured < P.FULL, measured: w0.measured, components: w0.components, why: w0.components.filter(function (c, ci, all) { return c.weight > 0 && (c.value >= 0.5 || !all.some(function (q) { return q.weight > 0 && q.value >= 0.5; })); }).sort(function (a, b) { return b.weight * b.value - a.weight * a.value; }).slice(0, 3).map(function (c) { return c.label + (c.why ? ' (' + c.why + ')' : ''); }).join(', ') }; }
    else A.mvp = { winners: [], none: true, why: 'אין מספיק נתונים לבחירה אמינה. יש להשלים תוצאות, שערים או הצבעות' };
    if (inp.override && inp.override.pid && rows.some(function (r) { return r.pid === inp.override.pid; })) A.mvp.manual = { pid: inp.override.pid, reason: inp.override.reason || '', by: inp.override.by || 'מנהל', ts: inp.override.ts || null, algorithm: (A.mvp.winners || []).slice() }; // בחירה ידנית מתועדת בנפרד ואינה מוצגת כבחירת האלגוריתם
    var ts = tops(rows, function (r) { return r.g; }); if (ts) A.topScorer = { winners: ts.winners.map(pidOf), value: ts.value };
    var ta = tops(rows, function (r) { return r.a; }); if (ta && (ta.value > 1 || ta.winners.length <= 3)) A.topAssists = { winners: ta.winners.map(pidOf), value: ta.value }; else if (ta) A.topAssists = { winners: [], none: true, why: 'אין מוביל: ' + ta.winners.length + ' שחקנים עם בישול אחד' };
    // מצטיין ההגנה: רק כשנמדדו פעולות הגנה או תוצאות משחקים
    if (maxAct > 0) { var da = tops(rows, function (r) { return r.act || 0; }); A.defense = { winners: da.winners.map(pidOf), value: da.value, basis: 'פעולות הגנה שנמדדו' }; }
    else if (agVals.length === tInfo.length && agVals.length > 1) { var bt = tInfo.filter(function (t) { return Math.abs(t.against - Math.min.apply(0, agVals)) < 1e-9; }); if (bt.length === 1) { var dw = rows.filter(function (r) { return r.team === bt[0].idx && r.def; }); if (dw.length) A.defense = { winners: dw.map(pidOf), value: r2(bt[0].against), basis: 'השחקנים ההגנתיים בקבוצה שספגה הכי מעט (' + r2(bt[0].against) + ' למשחק)' }; else A.defense = { winners: [], none: true, why: 'הקבוצה שספגה הכי מעט בלי שחקן הגנתי מובהק, ופעולות הגנה אישיות לא נמדדו' }; } else A.defense = { winners: [], none: true, why: 'שוויון בשערי החובה, ופעולות הגנה אישיות לא נמדדו' }; }
    else A.defense = { winners: [], none: true, why: 'לא נמדדו פעולות הגנה או תוצאות משחקים' };
    var tpB = tops(rows.filter(function (r) { return r.components[3].value != null; }), function (r) { return r.components[3].value; }); if (tpB) A.teamPlayer = { winners: tpB.winners.map(pidOf), value: tpB.value, why: tpB.winners[0].components[3].why };
    // המשתפר: מעל הממוצע האישי עד כה
    var imp = rows.filter(function (r) { var p = inp.prior && inp.prior[r.pid]; return p && p.nights >= P.PRIOR_NIGHTS; }).map(function (r) { return { pid: r.pid, d: (r.g + 0.7 * r.a) - inp.prior[r.pid].perNight }; }), ib = tops(imp, function (x) { return x.d; }, P.IMPROVE_MIN - 1e-9);
    if (ib) A.improver = { winners: ib.winners.map(pidOf), value: r1(ib.value), why: 'מעל הממוצע האישי ב-' + r1(ib.value) + ' (שערים ובישולים משוקללים)' };
    // הצמד: שני חברי קבוצה שכל אחד מהם מעורב בשער אחד לפחות
    var duos = []; teams.forEach(function (t, ti) { var rs = rows.filter(function (r) { return r.team === ti && r.g + r.a > 0; }); for (var i = 0; i < rs.length; i++) for (var j = i + 1; j < rs.length; j++) duos.push({ a: rs[i].pid, b: rs[j].pid, team: ti, v: rs[i].g + rs[i].a + rs[j].g + rs[j].a }); });
    var db = tops(duos, function (d) { return d.v; }, 2); if (db) A.duo = { pairs: db.winners.map(function (d) { return [d.a, d.b]; }), winners: [].concat.apply([], db.winners.map(function (d) { return [d.a, d.b]; })), value: db.value, why: db.value + ' מעורבויות בשערים יחד' };
    // הפתעה: תפוקה גבוהה ביחס לדירוג, רק למי שמדורג בחצי התחתון של המשתתפים
    var rated = rows.filter(function (r) { return r.rating != null; }), rv = rated.map(function (r) { return r.rating; }), sp = rated.filter(function (r) { return pct(rv, r.rating) <= 0.5 && r.g + r.a > 0; }).map(function (r) { return { pid: r.pid, d: pct(outVals, r.g + 0.7 * r.a) - pct(rv, r.rating) }; }), sb = tops(sp, function (x) { return x.d; }, P.SURPRISE_MIN);
    if (sb) A.surprise = { winners: sb.winners.map(pidOf), why: 'תפוקה גבוהה בהרבה מהצפוי ממנו בערב הזה' };
    A.team = teamOf(tInfo, inp.expectedShare, allGames);
    Object.keys(A).forEach(function (k) { A[k].title = TITLE[k]; });
    return { version: VERSION, status: inp.votesClosed ? 'final' : 'preliminary', voters: voters.length, votesCounted: votesOk, awards: A, table: rows.map(function (r) { return { pid: r.pid, team: r.team, score: r.score, measured: r.measured, defensive: r.def, components: r.components }; }).sort(function (a, b) { return (b.score || 0) - (a.score || 0); }), weights: W };
  }
  // קבוצת המחזור. מספר משחקים שווה: ניצחונות. מספר שונה: אחוז הצלחה, כדי שלא ייווצר יתרון מלאכותי. שוויון: הפרש שערים, ואז ביצוע מול התחזית
  function teamOf(tInfo, expected, allGames) {
    if (!tInfo.some(function (t) { return t.wins > 0 || (t.games || 0) > 0; })) return { winners: [], none: true, why: 'לא נרשמו תוצאות' };
    var games = tInfo.map(function (t) { return t.games; }), equal = games.every(function (g) { return g === games[0]; }), usePct = allGames && !equal;
    var key = function (t) { return usePct ? t.share : t.wins; }, lead = tInfo.filter(function (t) { return Math.abs(key(t) - max(tInfo.map(key))) < 1e-9; }), why = usePct ? 'אחוז ההצלחה הגבוה ביותר (מספר המשחקים לא היה שווה)' : 'הכי הרבה ניצחונות';
    if (lead.length > 1 && lead.every(function (t) { return t.diff != null; })) { var md = max(lead.map(function (t) { return t.diff; })), l2 = lead.filter(function (t) { return t.diff === md; }); if (l2.length < lead.length) { lead = l2; why += ', והפרש השערים הטוב ביותר'; } }
    if (lead.length > 1 && expected && allGames) { var tot = sum(tInfo.map(function (t) { return t.share; })), ov = function (t) { return (tot ? t.share / tot : 0) - (expected[t.idx] || 0); }, mo = max(lead.map(ov)), l3 = lead.filter(function (t) { return Math.abs(ov(t) - mo) < 1e-9; }); if (l3.length < lead.length) { lead = l3; why += ', ומעל התחזית'; } }
    return { winners: lead.map(function (t) { return t.idx; }), colors: lead.map(function (t) { return t.color; }), why: why + (lead.length > 1 ? '. שוויון: זכייה משותפת' : ''), basis: usePct ? 'pct' : 'wins' };
  }

  /* היכל התהילה. inp: { evenings: [{ ev, awards }] (ערבים ששוחקו, בסדר כרונולוגי, עם תוצאת evening לכל אחד), season: תווית }
     תנאי זכאות: לפחות 3 ערבים ולפחות 40% מערבי התקופה. בלי מדגם מספיק התואר אינו מוענק. */
  function hall(inp) {
    var list = inp.evenings || [], n = list.length, S = {}, pairs = {}, recs = [];
    var get = function (id) { return S[id] || (S[id] = { pid: id, nights: 0, goals: 0, assists: 0, wins: 0, mvp: 0, defense: 0, teamPlayer: 0, mvpScore: 0, mvpN: 0, series: [], streak: 0, bestStreak: 0, act: 0 }); };
    list.forEach(function (x) {
      var ev = x.ev, aw = (x.awards && x.awards.awards) || {}, st = ev.stats || {};
      (ev.teams || []).forEach(function (t) {
        t.pids.forEach(function (id) { var p = get(id), s = st[id] || {}; p.nights++; p.goals += s.goals || 0; p.assists += s.assists || 0; p.wins += t.wins || 0; p.series.push((s.goals || 0) + 0.7 * (s.assists || 0)); if ((s.goals || 0) > 0) { p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak); } else p.streak = 0; if (ev.defTrack) p.act += (s.steals || 0) + (s.stops || 0) + (s.saves || 0);
          recs.push({ kind: 'goals', pid: id, value: s.goals || 0, date: ev.date }, { kind: 'assists', pid: id, value: s.assists || 0, date: ev.date }); });
        for (var i = 0; i < t.pids.length; i++) for (var j = i + 1; j < t.pids.length; j++) { var k = [t.pids[i], t.pids[j]].sort().join('|'), q = pairs[k] || (pairs[k] = { a: k.split('|')[0], b: k.split('|')[1], nights: 0, wins: 0 }); q.nights++; q.wins += t.wins || 0; }
        recs.push({ kind: 'teamWins', color: t.color, value: t.wins || 0, date: ev.date });
      });
      var m = aw.mvp, mw = m ? (m.manual ? [m.manual.pid] : m.winners) : []; mw.forEach(function (id) { get(id).mvp++; });
      (x.awards && x.awards.table || []).forEach(function (r) { if (r.score != null && S[r.pid]) { S[r.pid].mvpScore += r.score; S[r.pid].mvpN++; } });
      ['defense', 'teamPlayer'].forEach(function (k) { ((aw[k] && aw[k].winners) || []).forEach(function (id) { get(id)[k]++; }); });
    });
    var need = Math.max(P.SEASON_MIN_NIGHTS, Math.ceil(n * P.SEASON_SHARE)), all = Object.keys(S).map(function (k) { return S[k]; }), elig = all.filter(function (p) { return p.nights >= need; });
    var T = {}, title = function (key, label, rows, val, fmt, minV) { var b = tops(rows, val, minV); T[key] = b ? { title: label, winners: b.winners.map(function (r) { return r.pid || [r.a, r.b]; }), value: fmt ? fmt(b.value, b.winners[0]) : b.value } : { title: label, winners: [], none: true, why: n ? 'אין עדיין מדגם מספיק (נדרשים ' + need + ' ערבים לפחות)' : 'אין ערבים בתקופה' }; };
    title('seasonPlayer', 'שחקן העונה', elig.filter(function (p) { return p.mvpN >= need; }), function (p) { return p.mvp * 1000 + p.mvpScore / p.mvpN; }, function (v, p) { return cnt(p.mvp, 'זכייה אחת', 'זכיות') + ' בשחקן המחזור, ציון ממוצע ' + r1(p.mvpScore / p.mvpN); });
    title('goldenBoot', 'נעל הזהב', elig, function (p) { return p.goals; }, function (v) { return v + ' שערים'; });
    title('assistKing', 'מלך הבישולים', elig, function (p) { return p.assists; }, function (v) { return v + ' בישולים'; });
    title('ironWall', 'חומת הברזל', elig, function (p) { return p.defense * 1000 + p.act; }, function (v, p) { return cnt(p.defense, 'זכייה אחת', 'זכיות') + ' במצטיין ההגנה' + (p.act ? ', ' + p.act + ' פעולות הגנה' : ''); }, 999);
    title('teamPlayer', 'השחקן הקבוצתי של העונה', elig, function (p) { return p.teamPlayer; }, function (v) { return cnt(v, 'זכייה אחת', 'זכיות') + ' בשחקן הקבוצתי'; });
    title('improved', 'השחקן המשתפר ביותר', all.filter(function (p) { return p.nights >= P.IMPROVE_NIGHTS; }).map(function (p) { var h = Math.floor(p.series.length / 2), a = sum(p.series.slice(0, h)) / h, b = sum(p.series.slice(h)) / (p.series.length - h); return { pid: p.pid, d: b - a }; }), function (x) { return x.d; }, function (v) { return '+' + r1(v) + ' לערב בין חצי התקופה הראשון לשני'; }, 0.5);
    title('winsKing', 'מלך הניצחונות', elig, function (p) { return p.wins; }, function (v) { return v + ' ניצחונות'; });
    title('duo', 'צמד העונה', Object.keys(pairs).map(function (k) { return pairs[k]; }).filter(function (q) { return q.nights >= P.DUO_NIGHTS; }), function (q) { return q.wins / q.nights; }, function (v, q) { return r1(v) + ' ניצחונות לערב ב-' + q.nights + ' ערבים יחד'; });
    var rec = function (kind, label, minV) { var b = tops(recs.filter(function (r) { return r.kind === kind; }), function (r) { return r.value; }, minV); return b ? { title: label, value: b.value, holders: b.winners.map(function (r) { return { pid: r.pid || null, color: r.color || null, date: r.date }; }) } : null; };
    var streak = tops(all, function (p) { return p.bestStreak; }, 1);
    return { version: VERSION, season: inp.season == null ? null : inp.season, evenings: n, minNights: need, titles: T,
      mvpTable: all.filter(function (p) { return p.mvp > 0; }).sort(function (a, b) { return b.mvp - a.mvp; }).map(function (p) { return { pid: p.pid, count: p.mvp }; }),
      records: [rec('goals', 'הכי הרבה שערים בערב אחד', 1), rec('assists', 'הכי הרבה בישולים בערב אחד', 1), rec('teamWins', 'הכי הרבה ניצחונות לקבוצה בערב אחד', 1), streak ? { title: 'רצף הערבים הארוך ביותר עם שער', value: streak.value, holders: streak.winners.map(function (p) { return { pid: p.pid }; }) } : null].filter(Boolean) };
  }
  return { VERSION: VERSION, W: W, WLABEL: WLABEL, TITLE: TITLE, P: P, evening: evening, hall: hall, teamOf: teamOf };
});
