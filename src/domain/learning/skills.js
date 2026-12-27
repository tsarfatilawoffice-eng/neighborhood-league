/* מנוע הלמידה לפי יכולות (V3). עצמאי: בלי UI, בלי מסד נתונים ובלי שרת. פונקציות טהורות שאינן משנות את הקלט.
 *
 * לכל שחקן ולכל אחד מששת המדדים נשמרים שני דירוגים נפרדים:
 *   official  הדירוג הרשמי בחצאי כוכבים. משתנה אך ורק באישור מנהל.
 *   computed  דירוג מחושב רציף (0.5 עד 5), שמתעדכן מהביצועים. computed = official + confidence × (evidence − official).
 *
 * כל מדד לומד רק מהנתונים שרלוונטיים לו:
 *   התקפה   שערים 45, בישולים 20, התקופה האחרונה 15, ערבים בקבוצה שאינה החזקה 10, הערכות מקצועיות 10.
 *   מסירות  בישולים 35, מעורבות בשערי הקבוצה 15, הערכות מקצועיות 35, הצלחת חברי הקבוצה 15.
 *   הגנה    שערי חובה של הקבוצה 25, משחקים בלי ספיגה 10, פעולות הגנה שנמדדו 20, הערכות 30, הצלחה מול הצפוי 15.
 *           נתוני קבוצה מיוחסים לשחקן רק בחצי (ATTRIB), כי ההישג ההגנתי שייך לכל הקבוצה.
 *   כושר, שליטה  הערכות תקופתיות בלבד. מה שלא נמדד נשאר לא ידוע.
 *   כללי    יכולות 40, תרומה להצלחת הקבוצה 20, שערים ובישולים 15, מגמה 10, הערכות 15.
 *           ההתאמה בין שחקנים תלויה בהרכב ולכן נשארת במנוע ההגרלה ואינה חלק מדירוג השחקן.
 *
 * מניעת ספירה כפולה: שערים ובישולים נכנסים לכללי פעם אחת בלבד. כשהם כבר נספרו במדדי ההתקפה והמסירות,
 * רכיב "שערים ובישולים" של הכללי מתבטל ומשקלו עובר ליכולות.
 * שחקן הגנתי (הגנה גבוהה מהתקפה) אינו נפגע בכללי ממיעוט שערים או בישולים.
 *
 * ריסון: confidence = min( n / (n + 20), ערבים / (ערבים + 3) ), כש-n הוא מספר המשחקים שנמדדו, מוקטן לפי גיוון חברי הקבוצה.
 * המלצה לשינוי: חצי כוכב בכל פעם, רק מ-5 ערבים, רק כשהראיה חוזרת (גם בלי הערב הטוב ביותר וגם בשני חצאי התקופה),
 * ורק אחרי 3 ערבים חדשים מאז השינוי הקודם באותו מדד. המודול רק ממליץ.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Skills = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 1, MK = ['general', 'attack', 'defense', 'fitness', 'control', 'passing'];
  var LABEL = { general: 'רמה כללית', attack: 'התקפה', defense: 'הגנה', fitness: 'כושר וריצה', control: 'שליטה בכדור', passing: 'מסירות ומשחק קבוצתי' };
  var W = {
    attack: { goals: 45, assists: 20, recent: 15, context: 10, assess: 10 },
    passing: { assists: 35, involvement: 15, assess: 35, mates: 15 },
    defense: { conceded: 25, clean: 10, actions: 20, assess: 30, success: 15 },
    general: { abilities: 40, team: 20, output: 15, trend: 10, assess: 15 }
  };
  var CLABEL = { goals: 'שערים', assists: 'בישולים', recent: 'התקופה האחרונה', context: 'ערבים בקבוצה שאינה החזקה', assess: 'הערכות מקצועיות', involvement: 'מעורבות בשערי הקבוצה', mates: 'הצלחת חברי הקבוצה', conceded: 'שערי חובה של הקבוצה', clean: 'משחקים בלי ספיגה', actions: 'פעולות הגנה שנמדדו', success: 'הצלחה מול הצפוי', abilities: 'שינוי ביכולות', team: 'תרומה להצלחת הקבוצה', output: 'שערים ובישולים', trend: 'מגמה אחרונה' };
  var P = { N0: 20, NIGHT0: 3, ATTRIB: 0.5, UNMEASURED_GAMES: 2, MIN_NIGHTS: 3, REC_NIGHTS: 5, STRONG_NIGHTS: 10, REC_GAP: 0.4, REC_CONF_UP: 0.5, REC_CONF_DOWN: 0.6, REC_NIGHTS_DOWN: 8, ROBUST_GAP: 0.25, NEW_NIGHTS: 3, RECENT: 5, MAX_ENGINE_SHIFT: 0.5, PEER_EVENINGS: 2, PEER_RATERS: 3, TREND_STEP: 0.25 };

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function avg(a) { return a.length ? sum(a) / a.length : null; }
  function half(x) { return Math.round(x * 2) / 2; }
  function power(o) { var g = o.general, w = { general: 0.30, fitness: 0.20, attack: 0.15, defense: 0.15, passing: 0.15, control: 0.05 }, s = 0; MK.forEach(function (k) { s += w[k] * (o[k] == null ? g : o[k]); }); return s * 20; }
  function isDef(o) { return o.defense != null && o.attack != null && o.defense > o.attack; }
  function confidence(n, nights) { return n > 0 && nights > 0 ? Math.min(n / (n + P.N0), nights / (nights + P.NIGHT0)) : 0; }

  /* מיפוי מקצב (שערים למשחק וכדומה) לכוכבים: מה הקצב האופייני לשחקנים בכל רמת דירוג רשמית, ואיפה השחקן ביחס אליהם.
     רגרסיה איזוטונית על ממוצעי הרמות. כשאין שתי רמות נפרדות, אחוזון בליגה. בלי מספיק שחקנים: אין מיפוי. */
  function levelMap(rows) { // rows: [{ level, rate, w }]
    rows = rows.filter(function (r) { return r.level != null && r.rate != null && r.w > 0; });
    var by = {}; rows.forEach(function (r) { var o = by[r.level] || (by[r.level] = { level: r.level, s: 0, w: 0 }); o.s += r.rate * r.w; o.w += r.w; });
    var pts = Object.keys(by).map(function (k) { var o = by[k]; return { level: o.level, lo: o.level, hi: o.level, rate: o.s / o.w, w: o.w }; }).sort(function (a, b) { return a.level - b.level; });
    for (var i = 0; i < pts.length - 1;) { // איחוד רמות שסדרן הפוך
      if (pts[i].rate > pts[i + 1].rate) { var a = pts[i], b = pts[i + 1]; pts.splice(i, 2, { lo: a.lo, hi: b.hi, level: (a.level * a.w + b.level * b.w) / (a.w + b.w), rate: (a.rate * a.w + b.rate * b.w) / (a.w + b.w), w: a.w + b.w }); if (i > 0) i--; } else i++;
    }
    var vals = rows.map(function (r) { return r.rate; });
    if (pts.length >= 2 && pts[pts.length - 1].rate - pts[0].rate > 1e-9) return { kind: 'levels', n: rows.length, at: function (v) {
      var f = pts[0], l = pts[pts.length - 1], slope = (l.level - f.level) / (l.rate - f.rate);
      if (v <= f.rate) return clamp(f.level + (v - f.rate) * slope, 0.5, 5);
      if (v >= l.rate) return clamp(l.level + (v - l.rate) * slope, 0.5, 5);
      for (var j = 0; j < pts.length - 1; j++) if (v <= pts[j + 1].rate) return pts[j].level + (pts[j + 1].level - pts[j].level) * (v - pts[j].rate) / (pts[j + 1].rate - pts[j].rate);
      return l.level;
    } };
    if (vals.length >= 4) return { kind: 'percentile', n: rows.length, at: function (v) { var b = vals.filter(function (x) { return x < v; }).length, e = vals.filter(function (x) { return x === v; }).length; return 1 + 4 * (b + e / 2) / vals.length; } };
    return null;
  }

  /* רשומת ערב לכל שחקן, מתוך ערבים ששוחקו בלבד. אין שימוש בנתון שלא נמדד */
  function collect(inp) {
    var rec = {}, evs = inp.evenings.filter(function (e) { return e.status === 'played' && e.teams && e.teams.length > 1 && (!inp.before || e.date < inp.before); }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    evs.forEach(function (ev) {
      var str = ev.teams.map(function (t) { var v = t.pids.map(function (id) { var o = (ev.ratingSnapshot && ev.ratingSnapshot[id] && ev.ratingSnapshot[id].general != null) ? ev.ratingSnapshot[id] : inp.official[id]; return o ? power(o) : null; }).filter(function (x) { return x != null; }); return v.length ? avg(v) : null; });
      var top = Math.max.apply(0, str.filter(function (x) { return x != null; })), ms = (ev.matches || []).filter(function (m) { return m.ga != null && m.gb != null; });
      ev.teams.forEach(function (t, ti) {
        var known = t.losses != null && t.draws != null, games = known ? (t.wins || 0) + t.losses + t.draws : null, tg = 0, against = [], scored = 0;
        t.pids.forEach(function (id) { var s = (ev.stats || {})[id] || {}; tg += s.goals || 0; });
        ms.forEach(function (m) { if (m.a === ti) { against.push(m.gb); scored += m.ga; } else if (m.b === ti) { against.push(m.ga); scored += m.gb; } });
        t.pids.forEach(function (id) {
          var s = (ev.stats || {})[id] || {}, r = { ev: ev.id, date: ev.date, g: s.goals || 0, a: s.assists || 0, games: games, wins: t.wins || 0, losses: t.losses, draws: t.draws, teamGoals: tg, mates: t.pids.filter(function (q) { return q !== id; }), weaker: str[ti] != null && str[ti] < top - 1e-9, against: against, act: ev.defTrack ? (s.steals || 0) + (s.stops || 0) + (s.saves || 0) : null };
          (rec[id] = rec[id] || []).push(r);
        });
      });
    });
    return rec;
  }
  function unit(r) { return r.games != null && r.games > 0 ? r.games : null; }
  // קצב למשחק כשמספר המשחקים נמדד בכל הערבים, אחרת קצב לערב. measured מסמן באיזה סרגל נמדד
  function rateOf(rows, f, measured) { if (!rows.length) return null; var num = sum(rows.map(f)); return measured ? num / sum(rows.map(unit)) : num / rows.length; }
  function allMeasured(rows) { return rows.length > 0 && rows.every(function (r) { return unit(r) != null; }); }

  /* הערכות מקצועיות למדד אחד: הערכת המנהל האחרונה, וממוצעי הערכות החברים לפי ערב (רק מ-2 ערבים ו-3 מעריכים) */
  function assessOf(inp, pid, k) {
    var subs = (inp.submissions || []).filter(function (x) { return x.target === pid && x.metrics && x.metrics[k] != null && (!inp.before || !x.date || x.date < inp.before); });
    var adm = subs.filter(function (x) { return x.rater === 'admin'; }).slice(-1)[0], peers = subs.filter(function (x) { return x.rater !== 'admin' && x.rater !== pid; }), byEv = {}, raters = {}, last = {};
    peers.forEach(function (x) { last[x.rater + '|' + (x.evening || x.date)] = x; }); // הערכה אחת לכל מעריך בכל ערב
    Object.keys(last).forEach(function (q) { var x = last[q], e = x.evening || x.date; (byEv[e] = byEv[e] || []).push(x.metrics[k]); raters[x.rater] = 1; });
    var evs = Object.keys(byEv), peerOk = evs.length >= P.PEER_EVENINGS && Object.keys(raters).length >= P.PEER_RATERS, parts = [], m = 0;
    if (adm) { parts.push({ v: adm.metrics[k], w: 2 }); m += 2; }
    if (peerOk) { parts.push({ v: avg(evs.map(function (e) { return avg(byEv[e]); })), w: evs.length }); m += evs.length; }
    if (!parts.length) return null;
    return { value: sum(parts.map(function (p) { return p.v * p.w; })) / sum(parts.map(function (p) { return p.w; })), m: m, admin: !!adm, peerEvenings: peerOk ? evs.length : 0 };
  }

  function blend(parts, weights) { // parts: { id: ערך בכוכבים או null }. רכיב חסר אינו נכנס, והמשקלים מנורמלים
    var C = [], tw = 0, s = 0;
    Object.keys(weights).forEach(function (id) { var p = parts[id]; if (p && p.value != null && weights[id] > 0) { tw += weights[id]; s += weights[id] * p.value; } });
    Object.keys(weights).forEach(function (id) { var p = parts[id] || {}, use = p.value != null && weights[id] > 0; C.push({ id: id, label: CLABEL[id], target: weights[id], weight: use ? r2(100 * weights[id] / tw) : 0, value: use ? r2(p.value) : null, why: p.why || (use ? '' : 'לא נמדד') }); });
    return { evidence: tw ? s / tw : null, components: C };
  }

  /* inp: { players, official, evenings, submissions, ratingHistory, perf (Performance.analyze().players), dismissed, before (תאריך: רק נתונים שלפניו) } */
  function compute(inp) {
    var rec = collect(inp), off = inp.official, ids = inp.players.map(function (p) { return p.id; }).filter(function (id) { return off[id]; }), perf = inp.perf || {};
    var measuredAll = ids.every(function (id) { return !rec[id] || allMeasured(rec[id]); }), unitText = measuredAll ? 'למשחק' : 'לערב';
    var pool = function (metric, f, pick) { return levelMap(ids.filter(function (id) { return rec[id] && rec[id].length >= P.MIN_NIGHTS && off[id][metric] != null; }).map(function (id) { var rows = pick ? pick(rec[id]) : rec[id]; return { level: off[id][metric], rate: rows.length ? rateOf(rows, f, measuredAll) : null, w: rows.length }; })); };
    var fG = function (r) { return r.g; }, fA = function (r) { return r.a; }, fGA = function (r) { return r.g + 0.7 * r.a; };
    var mapG = pool('attack', fG), mapA_att = pool('attack', fA), mapA = pool('passing', fA), mapOut = pool('general', fGA);
    var invRows = function (id) { return rec[id].filter(function (r) { return r.teamGoals > 0; }); }, inv = function (rows) { return rows.length ? avg(rows.map(function (r) { return (r.g + r.a) / r.teamGoals; })) : null; };
    var mapInv = levelMap(ids.filter(function (id) { return rec[id] && invRows(id).length >= P.MIN_NIGHTS && off[id].passing != null; }).map(function (id) { return { level: off[id].passing, rate: inv(invRows(id)), w: invRows(id).length }; }));
    var conc = function (rows) { var a = [].concat.apply([], rows.map(function (r) { return r.against; })); return a.length >= 6 ? { rate: -avg(a), clean: a.filter(function (x) { return x === 0; }).length / a.length, n: a.length } : null; };
    var dRows = ids.filter(function (id) { return rec[id] && off[id].defense != null && conc(rec[id]); });
    var mapConc = levelMap(dRows.map(function (id) { var c = conc(rec[id]); return { level: off[id].defense, rate: c.rate, w: c.n }; })), mapClean = levelMap(dRows.map(function (id) { var c = conc(rec[id]); return { level: off[id].defense, rate: c.clean, w: c.n }; }));
    var actRows = function (id) { return rec[id].filter(function (r) { return r.act != null; }); };
    var mapAct = levelMap(ids.filter(function (id) { return rec[id] && off[id].defense != null && actRows(id).length >= P.MIN_NIGHTS; }).map(function (id) { return { level: off[id].defense, rate: avg(actRows(id).map(function (r) { return r.act; })), w: actRows(id).length }; }));
    var lastChange = function (pid, k) { var t = null; (inp.ratingHistory || []).forEach(function (h) { if (h.pid === pid && h.before && h.after && h.before[k] !== h.after[k] && (!t || h.ts > t)) t = h.ts; }); return t; };
    var out = {}, recs = [];

    ids.forEach(function (id) {
      var o = off[id], rows = rec[id] || [], nights = rows.length, mates = {}, slots = 0;
      rows.forEach(function (r) { r.mates.forEach(function (q) { mates[q] = 1; slots++; }); });
      var nObs = sum(rows.map(function (r) { return unit(r) || P.UNMEASURED_GAMES; })), div = slots ? 0.5 + 0.5 * Math.min(1, Object.keys(mates).length / Math.min(slots, Math.max(1, ids.length - 1))) : 0;
      var conf = confidence(nObs * div, nights), pf = perf[id] || {}, impact = pf.impact && pf.impact.status === 'ok' ? pf.impact.value : null, enough = nights >= P.MIN_NIGHTS, M = {}, limits = [];
      if (nights && !measuredAll) limits.push('מספר המשחקים לא נמדד בכל הערבים, ולכן הקצב מחושב לערב');
      var rateStar = function (map, sub, f) { var v = sub.length ? rateOf(sub, f, measuredAll) : null; return map && v != null ? { value: map.at(v), raw: v } : { value: null }; };
      var put = function (k, parts, weights, c, extra) {
        if (o[k] == null) { M[k] = { official: null, computed: null, shift: 0, confidence: 0, evidence: null, components: [], note: 'המדד לא דורג, ולכן נשאר לא ידוע' }; return; }
        var b = blend(parts, weights), real = Object.keys(parts).some(function (q) { return parts[q] && parts[q].value != null && !parts[q].placeholder; });
        var ev = real ? b.evidence : null, comp = ev == null ? o[k] : clamp(o[k] + c * (ev - o[k]), 0.5, 5);
        M[k] = Object.assign({ official: o[k], computed: r2(comp), shift: r2(comp - o[k]), confidence: ev == null ? 0 : r2(c), evidence: ev == null ? null : r2(ev), components: b.components }, extra || {});
      };
      // --- הערכות מקצועיות לכל מדד ---
      var A = {}; MK.forEach(function (k) { A[k] = assessOf(inp, id, k); });
      var aPart = function (k, keepOfficial) { var a = A[k]; if (a) return { value: a.value, why: (a.admin ? 'הערכת מנהל' : '') + (a.admin && a.peerEvenings ? ' ו' : '') + (a.peerEvenings ? 'הערכות חברים מ-' + a.peerEvenings + ' ערבים' : '') }; return keepOfficial && o[k] != null ? { value: o[k], placeholder: true, why: 'אין הערכות, נשמר משקל לדירוג הקיים' } : { value: null }; };

      // --- התקפה ---
      var g = enough ? rateStar(mapG, rows, fG) : { value: null }, as = enough ? rateStar(mapA_att, rows, fA) : { value: null }, rc = rows.slice(-P.RECENT), wk = rows.filter(function (r) { return r.weaker; });
      var attParts = { goals: { value: g.value, raw: g.raw, why: g.value == null ? (enough ? 'אין מספיק שחקנים להשוואה' : 'פחות מ-' + P.MIN_NIGHTS + ' ערבים') : r2(g.raw) + ' שערים ' + unitText + ' ב-' + nights + ' ערבים' },
        assists: { value: as.value, why: as.value == null ? '' : r2(as.raw) + ' בישולים ' + unitText },
        recent: nights >= P.REC_NIGHTS ? Object.assign(rateStar(mapG, rc, fG), { why: P.RECENT + ' הערבים האחרונים' }) : { value: null, why: 'נדרשים ' + P.REC_NIGHTS + ' ערבים' },
        context: wk.length >= P.MIN_NIGHTS && enough ? Object.assign(rateStar(mapG, wk, fG), { why: wk.length + ' ערבים בקבוצה שלא הייתה החזקה' }) : { value: null, why: 'פחות מ-' + P.MIN_NIGHTS + ' ערבים כאלה' },
        assess: aPart('attack') };
      if (g.value == null) attParts.assists.value = attParts.recent.value = attParts.context.value = null; // בלי נתוני שערים אין למידה התקפית מהמגרש
      put('attack', attParts, W.attack, conf, { rate: g.raw == null ? null : r2(g.raw), unit: unitText });
      // --- מסירות ---
      var pa = enough ? rateStar(mapA, rows, fA) : { value: null }, iv = invRows(id);
      put('passing', { assists: { value: pa.value, why: pa.value == null ? (enough ? 'אין מספיק שחקנים להשוואה' : 'פחות מ-' + P.MIN_NIGHTS + ' ערבים') : r2(pa.raw) + ' בישולים ' + unitText },
        involvement: mapInv && iv.length >= P.MIN_NIGHTS ? { value: mapInv.at(inv(iv)), why: 'מעורב ב-' + Math.round(100 * inv(iv)) + '% משערי הקבוצה' } : { value: null },
        assess: aPart('passing', true),
        mates: impact != null && o.passing != null ? { value: clamp(o.passing + impact / 20, 0.5, 5), why: 'הקבוצה מצליחה ' + (impact >= 0 ? 'מעל' : 'מתחת ל') + 'צפוי כשהוא משחק' } : { value: null } }, W.passing, conf);
      // --- הגנה: נתוני קבוצה מיוחסים לשחקן רק בחלקם ---
      var cd = conc(rows), att = function (v) { return o.defense == null || v == null ? null : o.defense + P.ATTRIB * (v - o.defense); }, ar = actRows(id);
      put('defense', { conceded: cd && mapConc ? { value: att(mapConc.at(cd.rate)), why: r2(-cd.rate) + ' שערי חובה למשחק ב-' + cd.n + ' משחקים. מיוחס בחצי, כי זה הישג קבוצתי' } : { value: null, why: 'אין תוצאות משחקים פרטניים' },
        clean: cd && mapClean ? { value: att(mapClean.at(cd.clean)), why: Math.round(100 * cd.clean) + '% מהמשחקים בלי ספיגה' } : { value: null },
        actions: mapAct && ar.length >= P.MIN_NIGHTS ? { value: mapAct.at(avg(ar.map(function (r) { return r.act; }))), why: 'חטיפות, עצירות והצלות ב-' + ar.length + ' ערבים שנמדדו' } : { value: null, why: 'לא נמדד' },
        assess: aPart('defense', true),
        success: impact != null && o.defense != null ? { value: clamp(o.defense + P.ATTRIB * impact / 20, 0.5, 5), why: 'תוצאות הקבוצה מול הצפוי לפי ההרכבים' } : { value: null } }, W.defense, conf);
      // --- כושר ושליטה: הערכות בלבד ---
      ['fitness', 'control'].forEach(function (k) { var a = A[k]; put(k, { assess: aPart(k) }, { assess: 100 }, a ? a.m / (a.m + 3) : 0, a ? {} : { note: 'אין הערכות תקופתיות. המדד אינו נלמד מהמגרש' }); });
      // --- כללי ---
      var defP = isDef(o), sh = [], statsOut = (M.attack.evidence != null && attParts.goals.value != null) || (M.passing.evidence != null && pa.value != null);
      ['attack', 'defense', 'fitness', 'control', 'passing'].forEach(function (k) { if (M[k].official == null) return; var s = M[k].shift; if (defP && (k === 'attack' || k === 'passing') && s < 0) s = 0; sh.push(s); });
      var anyShift = sh.some(function (s) { return Math.abs(s) > 0.005; }), wG = Object.assign({}, W.general); if (statsOut) { wG.abilities += wG.output; wG.output = 0; }
      var oc = !statsOut && !defP && enough ? rateStar(mapOut, rows, fGA) : { value: null }, tr = pf.trend && pf.trend.status === 'ok' ? pf.trend.value : null;
      // השינויים ביכולות כבר מרוסנים, ולכן מומרים כאן לראיה גולמית כדי שהריסון לא יופעל פעמיים
      put('general', { abilities: anyShift && conf > 0 ? { value: clamp(o.general + avg(sh) / conf, 0.5, 5), why: 'ממוצע השינוי בחמש היכולות' + (defP ? '. שחקן הגנתי: מיעוט שערים אינו מוריד' : '') } : { value: null, why: 'אין שינוי ביכולות' },
        team: impact != null ? { value: clamp(o.general + impact / 20, 0.5, 5), why: 'השפעה משוערת ' + (impact > 0 ? '+' : '') + impact + ' נקודות מעבר לצפוי לפי ההרכבים' } : { value: null, why: 'אין מספיק ערבים להערכת השפעה' },
        output: oc.value != null ? { value: oc.value, why: 'שערים ובישולים ' + unitText } : { value: null, why: statsOut ? 'כבר נספר בהתקפה ובמסירות' : defP ? 'שחקן הגנתי אינו נמדד לפי שערים' : 'לא נמדד' },
        trend: tr && tr !== 'flat' ? { value: clamp(o.general + (tr === 'up' ? P.TREND_STEP : -P.TREND_STEP), 0.5, 5), why: tr === 'up' ? 'במגמת עלייה' : 'במגמת ירידה' } : { value: null, why: tr ? 'יציב' : 'אין מספיק ערבים' },
        assess: aPart('general') }, wG, conf, { countedOnce: statsOut ? 'abilities' : 'output' });

      out[id] = { pid: id, nights: nights, games: measuredAll ? sum(rows.map(unit)) : null, observations: nObs, confidence: r2(conf), level: nights < P.MIN_NIGHTS ? 'none' : nights < P.REC_NIGHTS ? 'initial' : nights < P.STRONG_NIGHTS ? 'growing' : 'solid', defensive: defP, limits: limits, metrics: M };

      // --- המלצות: חצי כוכב, רק על ראיה חוזרת וחדשה ---
      MK.forEach(function (k) {
        var m = M[k]; if (m.official == null || m.evidence == null) return;
        var field = k === 'fitness' || k === 'control' ? false : true, dir = m.shift > 0 ? 1 : -1, to = m.official + 0.5 * dir;
        if (Math.abs(m.shift) < P.REC_GAP || to < 0.5 || to > 5) return;
        if (field && (nights < (dir > 0 ? P.REC_NIGHTS : P.REC_NIGHTS_DOWN) || m.confidence < (dir > 0 ? P.REC_CONF_UP : P.REC_CONF_DOWN))) return;
        var lc = lastChange(id, k), fresh = lc ? rows.filter(function (r) { return r.date > lc.slice(0, 10); }).length : nights;
        if (field && lc && fresh < P.NEW_NIGHTS) return; // אותן ראיות אינן מצדיקות העלאה נוספת
        var robust = true, why = [];
        if (k === 'attack' || k === 'passing') { // לא ערב חריג אחד: גם בלי הערב הקיצוני, וגם בכל אחד משני חצאי התקופה
          var f = k === 'attack' ? fG : fA, map = k === 'attack' ? mapG : mapA, own = k === 'attack' ? attParts.goals.value : pa.value;
          if (own != null && map) {
            var sorted = rows.slice().sort(function (a, b) { return (f(b) - f(a)) * dir; }), rest = sorted.slice(1), h1 = rows.slice(0, Math.floor(nights / 2)), h2 = rows.slice(Math.floor(nights / 2));
            var chk = [rest, h1, h2].map(function (s) { return s.length ? map.at(rateOf(s, f, measuredAll)) : null; });
            robust = chk.every(function (v) { return v != null && (v - m.official) * dir >= P.ROBUST_GAP; });
            if (robust) why.push((dir > 0 ? 'שיפור' : 'ירידה') + ' עקבי' + (dir > 0 ? '' : 'ת') + ' ב' + (k === 'attack' ? 'ממוצע השערים ' : 'ממוצע הבישולים ') + unitText + ' לאורך ' + nights + ' ערבים, ביחס לשחקנים באותה רמת דירוג');
          }
        }
        if (!robust) return;
        m.components.filter(function (c) { return c.weight > 0 && c.value != null && (c.value - m.official) * dir >= 0.25 && c.id !== 'goals' && c.id !== 'assists'; }).slice(0, 2).forEach(function (c) { why.push(c.label + (c.why ? ': ' + c.why : '')); });
        if (!why.length) why.push('הראיות המצטברות ' + (dir > 0 ? 'גבוהות' : 'נמוכות') + ' מהדירוג הנוכחי');
        var key = 'L:' + id + ':' + k + ':' + to, blocked = (inp.dismissed || []).some(function (d) { var q = String(d).split('@'); return q[0] === key && nights < (+q[1] || 0) + P.NEW_NIGHTS; });
        if (blocked) return;
        recs.push({ key: key, stamp: key + '@' + nights, pid: id, metric: k, label: LABEL[k], current: m.official, computed: m.computed, suggested: to, direction: dir, nights: nights, games: out[id].games, newNights: fresh, confidence: m.confidence, certainty: m.confidence >= 0.7 ? 'high' : m.confidence >= 0.5 ? 'medium' : 'low', reason: why.join('. '), requiresAdminApproval: true });
      });
    });
    recs.sort(function (a, b) { return b.confidence * Math.abs(b.computed - b.current) - a.confidence * Math.abs(a.computed - a.current); });
    return { version: VERSION, players: out, recommendations: recs, unit: unitText, measuredGames: measuredAll, params: P, weights: W };
  }

  /* הדירוג שמנוע ההגרלה משתמש בו: הדירוג המחושב, חסום לחצי כוכב מהרשמי. מדד לא ידוע מקבל את הרמה הכללית (כמו קודם).
     מגבלות הכוכבים נקבעות תמיד לפי הדירוג הרשמי, ולא לפי הערך הזה. */
  function effective(official, learned) {
    var R = {}; Object.keys(official).forEach(function (id) {
      var o = official[id], L = learned && learned.players && learned.players[id], e = {};
      MK.forEach(function (k) { var base = o[k] == null ? null : o[k], m = L && L.metrics[k]; e[k] = base == null ? null : (m && m.computed != null ? clamp(m.computed, base - P.MAX_ENGINE_SHIFT, base + P.MAX_ENGINE_SHIFT) : base); });
      var g = e.general; MK.forEach(function (k) { if (e[k] == null) e[k] = g; }); R[id] = e;
    });
    return R;
  }
  return { VERSION: VERSION, MK: MK, LABEL: LABEL, W: W, P: P, CLABEL: CLABEL, confidence: confidence, levelMap: levelMap, collect: collect, compute: compute, effective: effective, half: half };
});
