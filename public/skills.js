/* קובץ שנוצר אוטומטית מ-src/domain/learning/skills.js באמצעות scripts/build.js. אין לערוך כאן. */
/* מנוע הלמידה לפי יכולות (AbilityLearningEngine, V3.2). עצמאי: בלי UI, בלי מסד נתונים ובלי שרת. פונקציות טהורות שאינן משנות את הקלט.
 *
 * לכל שחקן ולכל אחד משמונת המדדים נשמרים שני דירוגים נפרדים:
 *   official  הדירוג הרשמי בחצאי כוכבים. משתנה אך ורק באישור מנהל.
 *   computed  דירוג מחושב רציף (0.5 עד 5), שמתעדכן מהביצועים. computed = official + confidence × (evidence − official).
 *
 * כל מדד לומד רק מהנתונים שרלוונטיים לו:
 *   התקפה   שערים 45, בישולים 20, התקופה האחרונה 15, ערבים בקבוצה שאינה החזקה 10, הערכות מקצועיות 10.
 *   מסירות  בישולים 35, מעורבות בשערי הקבוצה 15, הערכות מקצועיות 35, הצלחת חברי הקבוצה 15.
 *   הגנה    שערי חובה של הקבוצה 25, משחקים בלי ספיגה 10, פעולות הגנה שנמדדו 20, הערכות 30, הצלחה מול הצפוי 15.
 *           נתוני קבוצה מיוחסים לשחקן רק בחצי (ATTRIB), כי ההישג ההגנתי שייך לכל הקבוצה.
 *   כושר, שליטה, טכניקה  הערכות תקופתיות בלבד. לא שערים ולא ניצחונות. מה שלא נמדד נשאר לא ידוע.
 *   קבוצתיות  הערכות 60, תרומה להצלחת ההרכב 25, חלק הבישולים במעורבות בשערים 15. אינה נגזרת מטכניקה או משליטה.
 *   כללי    יכולות 40, תרומה להצלחת הקבוצה 20, שערים ובישולים 15, מגמה 10, הערכות 15.
 *           ההתאמה בין שחקנים תלויה בהרכב ולכן נשארת במנוע ההגרלה ואינה חלק מדירוג השחקן.
 *
 * מניעת ספירה כפולה: שערים ובישולים נכנסים לכללי פעם אחת בלבד. כשהם כבר נספרו במדדי ההתקפה והמסירות,
 * רכיב "שערים ובישולים" של הכללי מתבטל ומשקלו עובר ליכולות.
 * שחקן הגנתי (הגנה גבוהה מהתקפה) אינו נפגע בכללי ממיעוט שערים או בישולים.
 *
 * קצב השערים והבישולים מחושב בלי הערב הגבוה ביותר של השחקן (מארבעה ערבים), לכל השחקנים באותה דרך, כך שערב חריג אחד אינו קובע.
 * המלצה על סמך שערים או בישולים דורשת גם מובהקות: הקצב רחוק מהאופייני לרמת השחקן ביותר משתי שגיאות תקן להעלאה (Z_MIN) ומשלוש להורדה (Z_MIN_DOWN), כי הורדה שגויה פוגעת יותר.
 * ריסון: confidence = min( n / (n + 20), ערבים / (ערבים + 3) ), כש-n הוא מספר המשחקים שנמדדו, מוקטן לפי גיוון חברי הקבוצה.
 * המלצה לשינוי: חצי כוכב בכל פעם, רק מ-5 ערבים, רק כשהראיה חוזרת (גם בלי הערב הטוב ביותר וגם בשני חצאי התקופה),
 * ורק אחרי 3 ערבים חדשים מאז השינוי הקודם באותו מדד. המודול רק ממליץ.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Skills = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 3, MK = ['general', 'attack', 'defense', 'fitness', 'control', 'passing', 'technique', 'teamwork']; // 2: שמונה מדדים
  var LABEL = { general: 'רמה כללית', attack: 'התקפה', defense: 'הגנה', fitness: 'כושר וריצה', control: 'שליטה בכדור', passing: 'מסירות', technique: 'טכניקה', teamwork: 'קבוצתיות' };
  var FALLBACK = { technique: 'control', teamwork: 'passing' }, ASSESS_ONLY = ['fitness', 'control', 'technique'];
  var W = {
    attack: { goals: 45, assists: 20, recent: 15, context: 10, assess: 10 },
    passing: { assists: 35, involvement: 15, assess: 35, mates: 15 },
    defense: { conceded: 25, clean: 10, actions: 20, assess: 30, success: 15 },
    teamwork: { assess: 60, success: 25, sharing: 15 },
    general: { abilities: 40, team: 20, output: 15, trend: 10, assess: 15 }
  };
  var CLABEL = { goals: 'שערים', assists: 'בישולים', recent: 'התקופה האחרונה', context: 'ערבים בהרכב חלש יותר', assess: 'הערכות מקצועיות', involvement: 'מעורבות בשערי הקבוצה', mates: 'הצלחת חברי הקבוצה', conceded: 'שערי חובה של הקבוצה', clean: 'משחקים בלי ספיגה', actions: 'פעולות הגנה שנמדדו', success: 'הצלחה מול הצפוי', abilities: 'שינוי ביכולות', team: 'תרומה להצלחת הקבוצה', output: 'שערים ובישולים', trend: 'מגמה אחרונה', sharing: 'חלק הבישולים במעורבות בשערים' };
  var P = { N0: 20, NIGHT0: 3, ATTRIB: 0.5, UNMEASURED_GAMES: 2, MIN_NIGHTS: 3, REC_NIGHTS: 5, STRONG_NIGHTS: 10, REC_GAP: 0.4, Z_MIN: 2, Z_MIN_DOWN: 3, REC_CONF_UP: 0.45, REC_CONF_DOWN: 0.6, REC_NIGHTS_DOWN: 8, ROBUST_GAP: 0.25, NEW_NIGHTS: 3, RECENT: 5, MAX_ENGINE_SHIFT: 0.5, PEER_EVENINGS: 2, PEER_RATERS: 3, TREND_STEP: 0.25 };

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function avg(a) { return a.length ? sum(a) / a.length : null; }
  function half(x) { return Math.round(x * 2) / 2; }
  function known(o, k) { var f = FALLBACK[k]; return o[k] != null ? o[k] : (f && o[f] != null ? o[f] : o.general); } // מדד חסר: המדד הקרוב שדורג, ואחריו הרמה הכללית. לעולם לא אפס
  function power(o) { var w = { general: 0.25, attack: 0.15, defense: 0.15, fitness: 0.15, passing: 0.10, technique: 0.05, control: 0.05, teamwork: 0.10 }, s = 0; MK.forEach(function (k) { s += w[k] * known(o, k); }); return s * 20; }
  function isDef(o) { return o.defense != null && o.attack != null && o.defense > o.attack; }
  function confidence(n, nights) { return n > 0 && nights > 0 ? Math.min(n / (n + P.N0), nights / (nights + P.NIGHT0)) : 0; }

  /* מיפוי מקצב (שערים למשחק וכדומה) לכוכבים: מה הקצב האופייני לשחקנים בכל רמת דירוג רשמית, ואיפה השחקן ביחס אליהם.
     רגרסיה איזוטונית על ממוצעי הרמות. מחוץ לטווח הרמות ההמשך חסום בכוכב אחד.
     כשהקצב אינו מבחין בין הרמות (ההפרש בין הרמה הנמוכה לגבוהה קטן מסטיית תקן אחת, או מתאם נמוך מ-0.5 בין הרמה לקצב) אין מיפוי, כי אז המספר אינו ראיה ליכולת.
     כשכל השחקנים באותה רמה: מרחק מהממוצע ביחידות סטיית תקן, 0.75 כוכב לכל סטיית תקן. בלי מספיק שחקנים: אין מיפוי.
     expect(level) מחזיר את הקצב האופייני לרמה, לבדיקת מובהקות. */
  function solve3(A, b) { // פתרון מערכת 3 על 3 בחילוץ גאוס. מחזיר null כשהמערכת מנוונת
    var M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < 3; c++) { var pv = c; for (var r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r; if (Math.abs(M[pv][c]) < 1e-12) return null; var t = M[c]; M[c] = M[pv]; M[pv] = t;
      for (var r2 = 0; r2 < 3; r2++) if (r2 !== c) { var f = M[r2][c] / M[c][c]; for (var k = c; k < 4; k++) M[r2][k] -= f * M[c][k]; } }
    return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
  }
  function levelMap(rows) { // rows: [{ level, rate, w }]
    rows = rows.filter(function (r) { return r.level != null && r.rate != null && r.w > 0; });
    if (rows.length < 4) return null;
    var tw = sum(rows.map(function (r) { return r.w; })), mean = sum(rows.map(function (r) { return r.rate * r.w; })) / tw, sd = Math.sqrt(sum(rows.map(function (r) { return r.w * (r.rate - mean) * (r.rate - mean); })) / tw), mLevel = sum(rows.map(function (r) { return r.level * r.w; })) / tw;
    if (!(sd > 1e-9)) return null;
    var nLevels = 0, iso = function (wOf) { // ממוצע לכל רמה, ואיחוד רמות שסדרן הפוך
      var by = {}; rows.forEach(function (r, ri) { var w = wOf(r, ri), o = by[r.level] || (by[r.level] = { level: r.level, s: 0, w: 0 }); o.s += r.rate * w; o.w += w; });
      var q = Object.keys(by).map(function (k) { var o = by[k]; return { level: o.level, rate: o.s / o.w, w: o.w }; }).sort(function (a, b) { return a.level - b.level; }); nLevels = q.length;
      for (var i = 0; i < q.length - 1;) { if (q[i].rate > q[i + 1].rate) { var a = q[i], b = q[i + 1]; q.splice(i, 2, { level: (a.level * a.w + b.level * b.w) / (a.w + b.w), rate: (a.rate * a.w + b.rate * b.w) / (a.w + b.w), w: a.w + b.w }); if (i > 0) i--; } else i++; }
      return q;
    }, expOn = function (q, lv) { if (lv <= q[0].level) return q[0].rate; for (var j = 0; j < q.length - 1; j++) if (lv <= q[j + 1].level) return q[j].rate + (q[j + 1].rate - q[j].rate) * (lv - q[j].level) / (q[j + 1].level - q[j].level); return q[q.length - 1].rate; };
    var pts = iso(function (r) { return r.w; }), gw = rows.map(function () { return 1; });
    // זיהוי חריגים בראייה של כל הליגה: התאמה חסינה של עקומה חלקה לכל השחקנים. ברמה של שני שחקנים אי אפשר לדעת מהרמה עצמה מי מהם החריג,
    // אבל מול כלל הרמות אפשר. המשקלים משמשים רק להפחתת השפעת החריגים על הרף; הרף עצמו נשאר ממוצעי רמות מונוטוניים, בלי הנחת צורה.
    if (nLevels >= 4 && rows.length >= 8) {
      for (var gi = 0; gi < 6; gi++) {
        var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Bv = [0, 0, 0]; rows.forEach(function (r, ri) { var w = r.w * gw[ri], x = [1, r.level, r.level * r.level]; for (var a = 0; a < 3; a++) { Bv[a] += w * x[a] * r.rate; for (var b = 0; b < 3; b++) A[a][b] += w * x[a] * x[b]; } });
        var co = solve3(A, Bv); if (!co) break;
        var rs = rows.map(function (r) { return r.rate - (co[0] + co[1] * r.level + co[2] * r.level * r.level); }), ar = rs.map(Math.abs).sort(function (a, b) { return a - b; }), sg = Math.max(1.4826 * ar[Math.floor(ar.length / 2)], 0.4 * sd);
        gw = rs.map(function (e) { return Math.abs(e) > 2.5 * sg ? 0.02 : 1; }); // חיתוך חד ולא הדרגתי: הפחתה הדרגתית הטתה את הרף כלפי מטה בגלל הזנב הימני של קצב השערים (נמדד)
      }
      pts = iso(function (r, ri) { return r.w * gw[ri]; });
    }
    if (nLevels > 1) { // נקודת פתיחה חסינה: המרחק מחציון הרמה (ברמה של שלושה ומעלה), ולא מהממוצע שהחריג עצמו מושך
      var lv = {}; rows.forEach(function (r) { (lv[r.level] = lv[r.level] || []).push(r.rate); }); Object.keys(lv).forEach(function (k) { lv[k].sort(function (a, b) { return a - b; }); });
      var medOf = function (k) { var a = lv[k], n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
      if (!(nLevels >= 4 && rows.length >= 8)) pts = iso(function (r) { var a = lv[r.level]; if (a.length < 3) return r.w; var d = Math.abs(r.rate - medOf(r.level)); return r.w * (d <= 0.5 * sd ? 1 : 0.5 * sd / d); });
    }
    // התאמה חסינה (Huber): שחקן שהקצב שלו רחוק מאוד מבני רמתו מקבל משקל מופחת בקביעת הרף, כדי ששיפור של שחקן אחד לא ייראה כירידה של חבריו לרמה
    for (var it = 0; it < 5 && nLevels > 1; it++) {
      var res = rows.map(function (r) { return r.rate - expOn(pts, r.level); }), ab = res.map(Math.abs).sort(function (a, b) { return a - b; }), sc = Math.max(1.4826 * ab[Math.floor(ab.length / 2)], 0.15 * sd);
      pts = iso(function (r, ri) { var z = Math.abs(res[ri]) / sc; return r.w * gw[ri] * (z <= 1.5 ? 1 : 1.5 / z); });
    }
    if (nLevels === 1) return { kind: 'spread', n: rows.length, at: function (v) { return clamp(mLevel + 0.75 * (v - mean) / sd, 0.5, 5); }, expect: function () { return mean; } };
    var f = pts[0], l = pts[pts.length - 1];
    var sdL = Math.sqrt(sum(rows.map(function (r) { return r.w * (r.level - mLevel) * (r.level - mLevel); })) / tw), corr = sdL > 0 ? sum(rows.map(function (r) { return r.w * (r.level - mLevel) * (r.rate - mean); })) / tw / (sdL * sd) : 0;
    if (pts.length < 2 || l.rate - f.rate < sd || corr < 0.5) return null; // הקצב אינו מבחין בין הרמות
    var slope = (l.level - f.level) / (l.rate - f.rate);
    return { kind: 'levels', n: rows.length, at: function (v) {
      if (v <= f.rate) return clamp(Math.max(f.level - 1, f.level + (v - f.rate) * slope), 0.5, 5);
      if (v >= l.rate) return clamp(Math.min(l.level + 1, l.level + (v - l.rate) * slope), 0.5, 5);
      for (var j = 0; j < pts.length - 1; j++) if (v <= pts[j + 1].rate) return pts[j].level + (pts[j + 1].level - pts[j].level) * (v - pts[j].rate) / (pts[j + 1].rate - pts[j].rate);
      return l.level;
    }, expect: function (lv) {
      if (lv <= f.level) return f.rate; if (lv >= l.level) return l.rate;
      for (var j = 0; j < pts.length - 1; j++) if (lv <= pts[j + 1].level) return pts[j].rate + (pts[j + 1].rate - pts[j].rate) * (lv - pts[j].level) / (pts[j + 1].level - pts[j].level);
      return l.rate;
    } };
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
  // ערבי השחקן בלי הערב הגבוה ביותר שלו במדד (מ-4 ערבים). כך ערב חריג אחד אינו קובע, גם לא בתת-קבוצה של ערבים,
  // וההשוואה הוגנת כי הקצב של כל השחקנים מחושב באותה דרך
  function trim(rows, f) { if (rows.length < 4) return rows; var top = 0; rows.forEach(function (r, i) { if (f(r) > f(rows[top])) top = i; }); return rows.filter(function (_, i) { return i !== top; }); }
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
    var pool = function (metric, f, pick) { return levelMap(ids.filter(function (id) { return rec[id] && rec[id].length >= P.MIN_NIGHTS && off[id][metric] != null; }).map(function (id) { var rows = trim(rec[id], f); if (pick) rows = pick(rows); return { level: off[id][metric], rate: rows.length ? rateOf(rows, f, measuredAll) : null, w: rows.length }; })); };
    var fG = function (r) { return r.g; }, fA = function (r) { return r.a; }, fGA = function (r) { return r.g + 0.7 * r.a; };
    var mapG = pool('attack', fG), mapA_att = pool('attack', fA), mapA = pool('passing', fA), mapOut = pool('general', fGA);
    var invRows = function (id) { return (rec[id] || []).filter(function (r) { return r.teamGoals > 0; }); }, inv = function (rows) { return rows.length ? avg(rows.map(function (r) { return (r.g + r.a) / r.teamGoals; })) : null; };
    var mapInv = levelMap(ids.filter(function (id) { return rec[id] && invRows(id).length >= P.MIN_NIGHTS && off[id].passing != null; }).map(function (id) { return { level: off[id].passing, rate: inv(invRows(id)), w: invRows(id).length }; }));
    var conc = function (rows) { var a = [].concat.apply([], rows.map(function (r) { return r.against; })); return a.length >= 6 ? { rate: -avg(a), clean: a.filter(function (x) { return x === 0; }).length / a.length, n: a.length } : null; };
    var dRows = ids.filter(function (id) { return rec[id] && off[id].defense != null && conc(rec[id]); });
    var mapConc = levelMap(dRows.map(function (id) { var c = conc(rec[id]); return { level: off[id].defense, rate: c.rate, w: c.n }; })), mapClean = levelMap(dRows.map(function (id) { var c = conc(rec[id]); return { level: off[id].defense, rate: c.clean, w: c.n }; }));
    var actRows = function (id) { return (rec[id] || []).filter(function (r) { return r.act != null; }); };
    var mapAct = levelMap(ids.filter(function (id) { return rec[id] && off[id].defense != null && actRows(id).length >= P.MIN_NIGHTS; }).map(function (id) { return { level: off[id].defense, rate: avg(actRows(id).map(function (r) { return r.act; })), w: actRows(id).length }; }));
    var lastChange = function (pid, k) { var t = null; (inp.ratingHistory || []).forEach(function (h) { if (h.pid === pid && h.before && h.after && h.before[k] !== h.after[k] && (!t || h.ts > t.ts)) t = h; }); return t; };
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
      var rowsG = trim(rows, fG), rowsA = trim(rows, fA);
      var g = enough ? rateStar(mapG, rowsG, fG) : { value: null }, as = enough ? rateStar(mapA_att, rowsA, fA) : { value: null }, rc = rowsG.slice(-P.RECENT), wk = rowsG.filter(function (r) { return r.weaker; });
      var attParts = { goals: { value: g.value, raw: g.raw, why: g.value == null ? (enough ? 'אין מספיק שחקנים להשוואה' : 'פחות מ-' + P.MIN_NIGHTS + ' ערבים') : r2(g.raw) + ' שערים ' + unitText + ' ב-' + nights + ' ערבים' },
        assists: { value: as.value, why: as.value == null ? '' : r2(as.raw) + ' בישולים ' + unitText },
        recent: nights >= P.REC_NIGHTS ? Object.assign(rateStar(mapG, rc, fG), { why: P.RECENT + ' הערבים האחרונים' }) : { value: null, why: 'נדרשים ' + P.REC_NIGHTS + ' ערבים' },
        context: wk.length >= P.MIN_NIGHTS && enough ? Object.assign(rateStar(mapG, wk, fG), { why: wk.length + ' ערבים בקבוצה שלא הייתה החזקה' }) : { value: null, why: 'פחות מ-' + P.MIN_NIGHTS + ' ערבים כאלה' },
        assess: aPart('attack') };
      if (g.value == null) attParts.assists.value = attParts.recent.value = attParts.context.value = null; // בלי נתוני שערים אין למידה התקפית מהמגרש
      var gl = rows.map(fG), gm = nights ? sum(gl) / nights : 0, firstH = rows.slice(0, Math.floor(nights / 2)), lastH = rows.slice(Math.floor(nights / 2));
      put('attack', attParts, W.attack, conf, { rate: g.raw == null ? null : r2(g.raw), unit: unitText, facts: nights ? { goals: sum(gl), assists: sum(rows.map(fA)), perNight: r2(gm), perGame: measuredAll ? r2(sum(gl) / sum(rows.map(unit))) : null, scoredShare: r2(gl.filter(function (x) { return x > 0; }).length / nights), spread: r2(Math.sqrt(sum(gl.map(function (x) { return (x - gm) * (x - gm); })) / nights)), trend: nights >= 4 ? r2(rateOf(lastH, fG, measuredAll) - rateOf(firstH, fG, measuredAll)) : null } : null });
      // --- מסירות ---
      var pa = enough ? rateStar(mapA, rowsA, fA) : { value: null }, iv = invRows(id);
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
      // --- כושר, שליטה וטכניקה: הערכות בלבד. לא שערים ולא ניצחונות ---
      ASSESS_ONLY.forEach(function (k) { var a = A[k]; put(k, { assess: aPart(k) }, { assess: 100 }, a ? a.m / (a.m + 3) : 0, a ? {} : { note: 'אין הערכות תקופתיות. המדד אינו נלמד מהמגרש' }); });
      // --- קבוצתיות: הערכות, תרומה להצלחת ההרכב, והנטייה למסור ולא רק לסיים. לא נגזרת מטכניקה או משליטה בכדור ---
      var tg = sum(rows.map(fG)), ta = sum(rows.map(fA)), shareRows = ids.filter(function (q) { var rr = rec[q] || []; return off[q].teamwork != null && sum(rr.map(fG)) + sum(rr.map(fA)) >= 5; }).map(function (q) { var rr = rec[q], g2 = sum(rr.map(fG)), a2 = sum(rr.map(fA)); return { level: off[q].teamwork, rate: a2 / (g2 + a2), w: g2 + a2 }; }), mapShare = levelMap(shareRows);
      put('teamwork', { assess: aPart('teamwork', true),
        success: impact != null && o.teamwork != null ? { value: clamp(o.teamwork + P.ATTRIB * impact / 20, 0.5, 5), why: 'ההרכבים שלו מצליחים ' + (impact >= 0 ? 'מעל' : 'מתחת ל') + 'צפוי. מיוחס בחצי' } : { value: null },
        sharing: mapShare && tg + ta >= 5 ? { value: mapShare.at(ta / (tg + ta)), why: Math.round(100 * ta / (tg + ta)) + '% מהמעורבות שלו בשערים היא בישולים' } : { value: null, why: 'אין מספיק נתונים להשוואה' } }, W.teamwork, conf);
      // --- כללי ---
      var defP = isDef(o), sh = [], statsOut = (M.attack.evidence != null && attParts.goals.value != null) || (M.passing.evidence != null && pa.value != null);
      MK.slice(1).forEach(function (k) { if (M[k].official == null) return; var s = M[k].shift; if (defP && (k === 'attack' || k === 'passing') && s < 0) s = 0; sh.push(s); });
      var anyShift = sh.some(function (s) { return Math.abs(s) > 0.005; }), wG = Object.assign({}, W.general); if (statsOut) { wG.abilities += wG.output; wG.output = 0; }
      var oc = !statsOut && !defP && enough ? rateStar(mapOut, trim(rows, fGA), fGA) : { value: null }, tr = pf.trend && pf.trend.status === 'ok' ? pf.trend.value : null;
      // השינויים ביכולות כבר מרוסנים, ולכן מומרים כאן לראיה גולמית כדי שהריסון לא יופעל פעמיים
      put('general', { abilities: anyShift && conf > 0 ? { value: clamp(o.general + avg(sh) / conf, 0.5, 5), why: 'ממוצע השינוי ביכולות שדורגו' + (defP ? '. שחקן הגנתי: מיעוט שערים אינו מוריד' : '') } : { value: null, why: 'אין שינוי ביכולות' },
        team: impact != null ? { value: clamp(o.general + impact / 20, 0.5, 5), why: 'השפעה משוערת ' + (impact > 0 ? '+' : '') + impact + ' נקודות מעבר לצפוי לפי ההרכבים' } : { value: null, why: 'אין מספיק ערבים להערכת השפעה' },
        output: oc.value != null ? { value: oc.value, why: 'שערים ובישולים ' + unitText } : { value: null, why: statsOut ? 'כבר נספר בהתקפה ובמסירות' : defP ? 'שחקן הגנתי אינו נמדד לפי שערים' : 'לא נמדד' },
        trend: tr && tr !== 'flat' ? { value: clamp(o.general + (tr === 'up' ? P.TREND_STEP : -P.TREND_STEP), 0.5, 5), why: tr === 'up' ? 'במגמת עלייה' : 'במגמת ירידה' } : { value: null, why: tr ? 'יציב' : 'אין מספיק ערבים' },
        assess: aPart('general') }, wG, conf, { countedOnce: statsOut ? 'abilities' : 'output' });

      out[id] = { pid: id, nights: nights, games: measuredAll ? sum(rows.map(unit)) : null, observations: nObs, confidence: r2(conf), level: nights < P.MIN_NIGHTS ? 'none' : nights < P.REC_NIGHTS ? 'initial' : nights < P.STRONG_NIGHTS ? 'growing' : 'solid', defensive: defP, limits: limits, metrics: M };

      // --- המלצות: חצי כוכב, רק על ראיה חוזרת וחדשה ---
      MK.forEach(function (k) {
        var m = M[k]; if (m.official == null || m.evidence == null) return;
        var field = ASSESS_ONLY.indexOf(k) < 0, dir = m.shift > 0 ? 1 : -1, to = m.official + 0.5 * dir;
        if (Math.abs(m.shift) < P.REC_GAP || to < 0.5 || to > 5) return;
        if (field && (nights < (dir > 0 ? P.REC_NIGHTS : P.REC_NIGHTS_DOWN) || m.confidence < (dir > 0 ? P.REC_CONF_UP : P.REC_CONF_DOWN))) return;
        var lc = lastChange(id, k), fresh = !lc ? nights : (lc.learning && lc.learning.metric === k && lc.learning.nights != null) ? Math.max(0, nights - lc.learning.nights) : rows.filter(function (r) { return r.date > lc.ts.slice(0, 10); }).length; // אחרי אישור המלצה סופרים ערבים חדשים לפי מספר הערבים שנמדדו בעת האישור ולא לפי תאריך, כדי שערב שהוזן באיחור לא ייחשב פעמיים
        if (field && lc && fresh < P.NEW_NIGHTS) return; // אותן ראיות אינן מצדיקות העלאה נוספת
        var robust = true, why = [];
        if (k === 'attack' || k === 'passing') { // לא ערב חריג אחד: גם בלי הערב הקיצוני, וגם בכל אחד משני חצאי התקופה
          var f = k === 'attack' ? fG : fA, map = k === 'attack' ? mapG : mapA, own = k === 'attack' ? attParts.goals.value : pa.value;
          if (own != null && map) {
            var tr = trim(rows, f), nT = tr.length, sorted = tr.slice().sort(function (a, b) { return (f(b) - f(a)) * dir; }), rest = sorted.slice(1), h1 = tr.slice(0, Math.floor(nT / 2)), h2 = tr.slice(Math.floor(nT / 2));
            var chk = [rest, h1, h2].map(function (s) { return s.length ? map.at(rateOf(s, f, measuredAll)) : null; });
            // מובהקות: הקצב של השחקן רחוק מהקצב האופייני לרמתו ביותר משתי שגיאות תקן. מגן מפני המלצה שמקורה ברעש
            var xs = tr.map(function (r) { return f(r) / (measuredAll ? unit(r) : 1); }), mx = avg(xs), se = Math.max(0.05, Math.sqrt(sum(xs.map(function (x) { return (x - mx) * (x - mx); })) / Math.max(1, nT - 1)) / Math.sqrt(nT)), z = (mx - map.expect(m.official)) / se * dir;
            robust = z >= (dir > 0 ? P.Z_MIN : P.Z_MIN_DOWN) && chk.every(function (v) { return v != null && (v - m.official) * dir >= P.ROBUST_GAP; });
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
    // המלצת הורדה ממתינה כשלשחקן אחר באותה רמה ובאותו מדד יש המלצת העלאה: ייתכן שהוא זה שמושך את רף הרמה כלפי מעלה, ולא שהשחקן עצמו ירד.
    // קודם מכריעים בהעלאה. אחרי שהדירוג של החבר משתנה, או שההמלצה שלו נדחית, הרף מחושב מחדש וההורדה חוזרת רק אם היא עדיין מוצדקת.
    // הכלל חד־כיווני בכוונה: הורדה שגויה פוגעת יותר מהעלאה שגויה, וחסימה הדדית הייתה משתיקה גם המלצות נכונות (נמדד).
    var held = [];
    recs = recs.filter(function (r) { if (r.direction > 0) return true; var peer = recs.filter(function (q) { return q.metric === r.metric && q.direction > 0 && q.current === r.current && q.pid !== r.pid; })[0]; if (!peer) return true; held.push({ pid: r.pid, metric: r.metric, label: r.label, current: r.current, direction: r.direction, waitingFor: peer.pid }); return false; });
    return { version: VERSION, players: out, recommendations: recs, held: held, unit: unitText, measuredGames: measuredAll, params: P, weights: W };
  }

  /* הדירוג שמנוע ההגרלה משתמש בו: הדירוג המחושב, חסום לחצי כוכב מהרשמי. מדד לא ידוע מקבל את הרמה הכללית (כמו קודם).
     מגבלות הכוכבים נקבעות תמיד לפי הדירוג הרשמי, ולא לפי הערך הזה. */
  function effective(official, learned) {
    var R = {}; Object.keys(official).forEach(function (id) {
      var o = official[id], L = learned && learned.players && learned.players[id], e = {};
      MK.forEach(function (k) { var base = o[k] == null ? null : o[k], m = L && L.metrics[k]; e[k] = base == null ? null : (m && m.computed != null ? clamp(m.computed, base - P.MAX_ENGINE_SHIFT, base + P.MAX_ENGINE_SHIFT) : base); });
      var est = []; MK.forEach(function (k) { if (e[k] == null) est.push(k); }); est.forEach(function (k) { e[k] = known(e, k); }); R[id] = e; if (est.length) (R._estimated = R._estimated || {})[id] = est;
    });
    return R;
  }
  return { VERSION: VERSION, FALLBACK: FALLBACK, known: known, ASSESS_ONLY: ASSESS_ONLY, MK: MK, LABEL: LABEL, W: W, P: P, CLABEL: CLABEL, confidence: confidence, levelMap: levelMap, collect: collect, compute: compute, effective: effective, half: half };
});
