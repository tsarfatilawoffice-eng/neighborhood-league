/* קובץ שנוצר אוטומטית מ-src/domain/performance/performance.js באמצעות scripts/build.js. אין לערוך כאן. */
/* מנוע הצלחה והתאמה. עצמאי: בלי UI, בלי מסד נתונים ובלי שרת. פונקציות טהורות שאינן משנות את הקלט. סטטיסטיקה מקומית, בלי בינה מלאכותית חיצונית.
 *
 * מה המודול עושה:
 *   1. מדדי הצלחה אישיים (ניצחונות, הפסדים, תיקו, ממוצע ניצחונות לערב, ביצועי הקבוצות, השפעה ביחס לכוח צפוי, מגמה).
 *   2. מדד התאמה לכל צמד שחקנים (משחקים משותפים, ניצחונות, שערים ובישולים, ביצועים ביחס לרמת הקבוצה והיריבים, סגנון, ציון מתוך 100, ודאות).
 *   3. תחזית בין הרכבים: ציון כוח משוקלל (נקודות) נפרד מהסתברות ניצחון / תיקו / הפסד.
 *   4. בדיקת דיוק המודל מול תוצאות בפועל, והשוואה להנחה "הקבוצות שוות".
 *   5. מפת התאמה מוגבלת לשימוש מנוע ההגרלה (לאיזון בלבד, לא להעצמת קבוצה).
 *
 * עקרונות מחייבים (נבדקים בבדיקות):
 *   - אין המצאה: הפסדים ותיקו שלא נמדדו (null) לא נספרים כאפס ולא נכנסים לאחוזים. אחוזי הצלחה רק ממשחקים שנמדדו.
 *   - אין מסקנה ממדגם קטן: מתחת לסף המוגדר ב-MIN מוחזר status='insufficient' והטקסט "טרם נאסף מספיק מידע". תמיד מוצג גודל המדגם.
 *   - אין ייחוס הצלחת קבוצה לשחקן יחיד בלי בסיס: השפעה אישית נאמדת ברגרסיה מכווצת (ridge) על כל הערבים יחד, עם טווח אי ודאות,
 *     ומוצגת כ"לא ברור" כשהטווח כולל אפס.
 *   - שערים ובישולים אינם נכנסים לחישוב ההשפעה, המגמה, הכושר או התחזית. שחקן הגנה אינו נפגע ממיעוט שערים.
 *   - המודול רק מחשב ומדווח. הוא אינו משנה דירוג רשמי. שינוי דירוג נעשה אך ורק באישור מנהל במסלול ההמלצות הקיים.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Performance = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 1;
  var MK = ['general', 'attack', 'defense', 'fitness', 'control', 'passing', 'technique', 'teamwork'];
  var W = { general: 0.25, attack: 0.15, defense: 0.15, fitness: 0.15, passing: 0.10, technique: 0.05, control: 0.05, teamwork: 0.10 }; // אותם משקלים כמו ציון הכוח בהגרלה
  var INSUFFICIENT = 'טרם נאסף מספיק מידע';
  // ספי מדגם. מתחתם לא מוצגת מסקנה, רק הנתונים הגולמיים וגודל המדגם
  var MIN = { nights: 3, games: 9, trendNights: 4, impactNights: 5, formNights: 4, pairNights: 3, pairMedium: 6, pairHigh: 12, chemDrawNights: 4, evalEvenings: 6, drawGames: 12 };
  var DEFAULTS = { tau: 10, nu: 0.5, lambdaBeta: 3, lambdaGamma: 6, pairShrinkK: 6, chemCapPts: 1.0, teamChemCapPts: 1.5, formCapPts: 1.5, drawPrior: 0.2, drawPriorGames: 10 };
  var FORMULA = 'ציון כוח (נקודות, 100 = כולם 5) = ממוצע משוקלל של ששת המדדים + תיקון כושר + תיקון התאמה (שניהם חסומים). ' +
    'הסתברות: סיכוי ניצחון ∝ exp(פער כוח ÷ 2τ), הפסד ∝ exp(−פער ÷ 2τ), תיקו ∝ ν (מודל דייווידסון). τ ו-ν ניתנים לכיול רק באישור מנהל.';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function sig(x) { return 1 / (1 + Math.exp(-x)); }
  function params(p) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { o[k] = DEFAULTS[k]; }); if (p) Object.keys(p).forEach(function (k) { if (p[k] != null && DEFAULTS[k] != null) o[k] = Number(p[k]); }); return o; }
  function validateParams(p) {
    var errs = [];
    if (p.tau != null && !(Number(p.tau) >= 3 && Number(p.tau) <= 40)) errs.push('τ חייב להיות בין 3 ל-40');
    if (p.nu != null && !(Number(p.nu) >= 0.1 && Number(p.nu) <= 2)) errs.push('ν חייב להיות בין 0.1 ל-2');
    return errs;
  }
  function insufficient(n, need, extra) { return Object.assign({ status: 'insufficient', value: null, n: n, need: need, text: INSUFFICIENT }, extra || {}); }
  function ok(value, n, extra) { return Object.assign({ status: 'ok', value: value, n: n }, extra || {}); }
  function levelOf(n, med, high, low) { return n < (low || MIN.pairNights) ? 'none' : n < med ? 'low' : n < high ? 'medium' : 'high'; }
  function pk(a, b) { return a < b ? a + '|' + b : b + '|' + a; }

  /* ---------- כוח קבוצה ---------- */
  function effOf(o) { // מדד חסר = הרמה הכללית (כמו במנוע ההגרלה). לא ממציא ערך שלילי או אפס
    if (!o || o.general == null) return null;
    var r = {}; MK.forEach(function (k) { r[k] = o[k] == null ? o.general : o[k]; }); return r;
  }
  function powerOf(e) { var s = 0; MK.forEach(function (k) { s += W[k] * e[k]; }); return s * 20; }
  function baseStrength(pids, ratings) {
    var v = []; pids.forEach(function (id) { var e = ratings[id] && (ratings[id].general != null ? effOf(ratings[id]) : null); if (e) v.push(powerOf(e)); });
    return v.length === pids.length && v.length ? sum(v) / v.length : null;
  }
  // סיכוי ניצחון יחסי של קבוצה i מול כל השאר (בלי תיקו): הנתון שמושווה לחלק הניצחונות בפועל
  function expectedShares(S, tau) {
    var k = S.length, out = [];
    for (var i = 0; i < k; i++) { var t = 0; for (var j = 0; j < k; j++) if (j !== i) t += sig((S[i] - S[j]) / tau); out.push(t / (k * (k - 1) / 2)); }
    return out;
  }

  /* ---------- איסוף שורות קבוצה-ערב ---------- */
  function collect(inp, P) {
    var played = (inp.evenings || []).filter(function (e) { return e.status === 'played' && e.teams && e.teams.length >= 2; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1; });
    var rows = [], nights = [], cur = inp.official || {};
    played.forEach(function (ev, ei) {
      var k = ev.teams.length, totW = sum(ev.teams.map(function (t) { return t.wins || 0; })), snap = ev.ratingSnapshot || null, usedSnap = !!snap;
      var R = {}; // דירוג בזמן ההגרלה אם נשמר, אחרת הדירוג הנוכחי (ומסומן)
      ev.teams.forEach(function (t) { t.pids.forEach(function (id) { var o = snap && snap[id] && snap[id].general != null ? snap[id] : cur[id]; if (!(snap && snap[id] && snap[id].general != null)) usedSnap = false; if (o) R[id] = o; }); });
      var S = ev.teams.map(function (t) { return baseStrength(t.pids, R); }), complete = S.every(function (x) { return x != null; });
      var E = complete ? expectedShares(S, P.tau) : ev.teams.map(function () { return 1 / k; });
      var night = { id: ev.id, date: ev.date, k: k, totalWins: totW, strengths: complete ? S : null, usedSnapshot: usedSnap, hasExpectation: complete, index: ei };
      nights.push(night);
      ev.teams.forEach(function (t, i) {
        var known = t.losses != null && t.draws != null, share = totW > 0 ? (t.wins || 0) / totW : null, g = 0, a = 0;
        t.pids.forEach(function (id) { var st = (ev.stats && ev.stats[id]) || {}; g += st.goals || 0; a += st.assists || 0; });
        rows.push({ ev: ev.id, ei: ei, date: ev.date, team: i, color: t.color, pids: t.pids.slice(), wins: t.wins || 0, losses: known ? t.losses : null, draws: known ? t.draws : null, known: known,
          share: share, expected: E[i], resid: share == null ? null : share - E[i], w: totW > 0 ? Math.min(totW, 20) / 10 : 0, goals: g, assists: a, hasExpectation: complete });
      });
    });
    return { rows: rows, nights: nights };
  }

  /* ---------- רגרסיה מכווצת (ridge): השפעת שחקנים ושילובים על סטיית הקבוצה מהצפוי ----------
     residual(קבוצה-ערב) ≈ Σ β_שחקן·(1/גודל קבוצה) + Σ γ_צמד·(1/מספר זוגות). הכיווץ מונע ייחוס מופרז כשיש מעט נתונים.
     בלי שערים ובלי בישולים. קבוצות בלי ניצחון בכלל בערב (totW=0) אינן נכנסות. */
  function fit(rows, P) {
    var use = rows.filter(function (r) { return r.resid != null && r.w > 0 && r.hasExpectation; });
    var pidIdx = {}, pids = [], pairIdx = {}, pairs = [];
    use.forEach(function (r) {
      r.pids.forEach(function (id) { if (pidIdx[id] == null) { pidIdx[id] = pids.length; pids.push(id); } });
      for (var i = 0; i < r.pids.length; i++) for (var j = i + 1; j < r.pids.length; j++) { var key = pk(r.pids[i], r.pids[j]); if (pairIdx[key] == null) { pairIdx[key] = pairs.length; pairs.push(key); } }
    });
    var np = pids.length, nq = pairs.length, par = new Array(np + nq), lists = [], lam = [], j;
    for (j = 0; j < np + nq; j++) { par[j] = 0; lists.push([]); lam.push(j < np ? P.lambdaBeta : P.lambdaGamma); }
    use.forEach(function (r, t) {
      var m = r.pids.length, npairs = m * (m - 1) / 2;
      r.pids.forEach(function (id) { lists[pidIdx[id]].push([t, 1 / m]); });
      for (var a = 0; a < m; a++) for (var b = a + 1; b < m; b++) lists[np + pairIdx[pk(r.pids[a], r.pids[b])]].push([t, 1 / npairs]);
    });
    var res = use.map(function (r) { return r.resid; }), den = [];
    for (j = 0; j < np + nq; j++) { var d = lam[j]; lists[j].forEach(function (e) { d += use[e[0]].w * e[1] * e[1]; }); den.push(d); }
    for (var it = 0; it < 80; it++) {
      var maxd = 0;
      for (j = 0; j < np + nq; j++) {
        var num = 0; lists[j].forEach(function (e) { num += use[e[0]].w * e[1] * (res[e[0]] + e[1] * par[j]); });
        var nv = num / den[j], dv = nv - par[j];
        if (dv !== 0) { lists[j].forEach(function (e) { res[e[0]] -= e[1] * dv; }); par[j] = nv; if (Math.abs(dv) > maxd) maxd = Math.abs(dv); }
      }
      if (maxd < 1e-9) break;
    }
    var wsum = sum(use.map(function (r) { return r.w; })), sse = 0; use.forEach(function (r, t) { sse += r.w * res[t] * res[t]; });
    var sigma = Math.max(0.10, wsum ? Math.sqrt(sse / wsum) : 0.1); // רעש מינימלי: חלק ניצחונות בערב אחד תנודתי מטבעו
    var beta = {}, gamma = {};
    pids.forEach(function (id, i) { beta[id] = { v: par[i], sd: sigma / Math.sqrt(den[i]) }; });
    pairs.forEach(function (key, q) { gamma[key] = { v: par[np + q], sd: sigma / Math.sqrt(den[np + q]) }; });
    return { beta: beta, gamma: gamma, sigma: sigma, n: use.length };
  }

  /* ---------- כללי התאמת סגנון (כללים מראש, לא נלמדים מתוצאות) ---------- */
  function styleFlags(off, traits) {
    var e = effOf(off); if (!e) return null; var t = String(traits || '');
    return { hog: t.indexOf('להחזיק בכדור') >= 0 || t.indexOf('מתקשה לשחרר') >= 0, slowBack: t.indexOf('מתקשה לחזור להגנה') >= 0, def: t.indexOf('הגנ') >= 0 || (e.defense >= 4 && e.defense > e.attack), att: e.attack >= 4 && e.attack > e.defense, pass: e.passing >= 4, striker: e.attack >= 4, lowFit: e.fitness <= 2 };
  }
  function styleFit(fa, fb) {
    if (!fa || !fb) return { value: 0, parts: [] };
    var v = 0, parts = [];
    function add(x, why) { v += x; parts.push({ delta: x, why: why }); }
    if ((fa.att && fb.def) || (fb.att && fa.def)) add(0.5, 'שחקן התקפי עם שחקן הגנתי');
    if ((fa.striker && fb.pass) || (fb.striker && fa.pass)) add(0.4, 'חלוץ עם מוסר טוב');
    if ((fa.slowBack && fb.def) || (fb.slowBack && fa.def)) add(0.3, 'שחקן שמתקשה לחזור, בכיסוי של שחקן הגנתי');
    else if ((fa.slowBack && !fb.def) || (fb.slowBack && !fa.def)) add(-0.3, 'שחקן שמתקשה לחזור בלי כיסוי הגנתי');
    if (fa.hog && fb.hog) add(-0.5, 'שני שחקנים שנוטים להחזיק בכדור');
    if (fa.lowFit && fb.lowFit) add(-0.4, 'שני שחקנים בכושר נמוך');
    return { value: clamp(v, -1, 1), parts: parts };
  }

  /* ---------- ניתוח מלא ---------- */
  function analyze(inp, opt) {
    opt = opt || {};
    var P = params(inp.params), col = collect(inp, P), rows = col.rows, f = fit(rows, P), tau = P.tau;
    var players = inp.players || [], byId = {}; players.forEach(function (p) { byId[p.id] = p; });
    var rec = {}; players.forEach(function (p) { rec[p.id] = { pid: p.id, rows: [] }; });
    rows.forEach(function (r) { r.pids.forEach(function (id) { if (rec[id]) rec[id].rows.push(r); }); });
    // קצב תיקו מדוד (לכל משחק של קבוצה) – משמש להסתברות התיקו
    var kg = 0, kd = 0; rows.forEach(function (r) { if (r.known) { kg += r.wins + r.losses + r.draws; kd += r.draws; } });
    var drawModel = drawModelOf(kg, kd, P);

    var out = { version: VERSION, params: P, formula: FORMULA, min: MIN, drawModel: drawModel,
      meta: { evenings: col.nights.length, teamNights: rows.length, measuredGames: kg, usedForFit: f.n, noise: r3(f.sigma) }, players: {}, pairs: [] };

    players.forEach(function (p) { out.players[p.id] = playerRecord(p.id, rec[p.id].rows, f, P, inp); });

    // צמדים
    var pairAgg = {};
    rows.forEach(function (r) {
      for (var i = 0; i < r.pids.length; i++) for (var j = i + 1; j < r.pids.length; j++) {
        var key = pk(r.pids[i], r.pids[j]), o = pairAgg[key] || (pairAgg[key] = { key: key, a: key.split('|')[0], b: key.split('|')[1], nights: 0, wins: 0, games: 0, gWins: 0, goals: 0, assists: 0, rw: 0, rs: 0, rn: 0 });
        o.nights++; o.wins += r.wins; o.goals += r.goals; o.assists += r.assists; // שערים ובישולים של הקבוצה כולה בערב, ללא ייחוס לצמד
        if (r.known) { o.games += r.wins + r.losses + r.draws; o.gWins += r.wins; }
        if (r.resid != null && r.w > 0 && r.hasExpectation) { o.rw += r.w; o.rs += r.w * r.resid; o.rn++; }
      }
    });
    Object.keys(pairAgg).forEach(function (key) {
      var o = pairAgg[key]; if (!byId[o.a] || !byId[o.b]) return;
      var g = f.gamma[key], sty = styleFit(styleFlags((inp.official || {})[o.a], byId[o.a].traits), styleFlags((inp.official || {})[o.b], byId[o.b].traits));
      var lvl = levelOf(o.nights, MIN.pairMedium, MIN.pairHigh), out1 = { a: o.a, b: o.b, key: key, nights: o.nights, sample: { nights: o.nights, measuredGames: o.games, withExpectation: o.rn } };
      out1.sharedWins = o.wins; out1.winsPerNight = r2(o.wins / o.nights); // ניצחונות הקבוצה בערבים המשותפים (תמיד נמדדים)
      out1.winPct = o.games >= MIN.games ? Math.round(100 * o.gWins / o.games) : null; out1.winPctNote = o.games >= MIN.games ? null : INSUFFICIENT + ' (' + o.games + ' משחקים שנמדדו)';
      out1.avgGoals = r2(o.goals / o.nights); out1.avgAssists = r2(o.assists / o.nights); out1.avgNote = 'שערים ובישולים של כלל הקבוצה בערבים המשותפים';
      out1.vsExpected = o.rn ? r1(100 * o.rs / o.rw) : null; // סטיית חלק הניצחונות מהצפוי לפי כוח הקבוצה והיריבים, נקודות אחוז
      out1.synergy = g ? r1(100 * g.v) : 0; out1.synergyPts = g ? r2(g.v * 4 * tau) : 0;
      out1.style = r2(sty.value); out1.styleWhy = sty.parts.map(function (x) { return x.why; });
      out1.certainty = lvl;
      if (o.nights < MIN.pairNights) { out1.score = null; out1.status = 'insufficient'; out1.text = INSUFFICIENT; }
      else {
        var cert = o.nights / (o.nights + P.pairShrinkK), dataZ = Math.tanh((g ? g.v : 0) / 0.05);
        out1.score = Math.round(clamp(50 + 40 * cert * dataZ + 10 * sty.value, 0, 100)); out1.status = 'ok';
        out1.scoreParts = { base: 50, data: r1(40 * cert * dataZ), style: r1(10 * sty.value) };
      }
      out.pairs.push(out1);
    });
    out.pairs.sort(function (x, y) { return (y.score == null ? -1 : y.score) - (x.score == null ? -1 : x.score) || y.nights - x.nights; });
    // שילובים מוצלחים לכל שחקן: רק מצמדים עם מספיק נתונים ועם התאמה מעל הניטרלי
    players.forEach(function (p) {
      var mine = out.pairs.filter(function (q) { return (q.a === p.id || q.b === p.id) && q.score != null && q.score > 52; }).slice(0, 3)
        .map(function (q) { return { pid: q.a === p.id ? q.b : q.a, score: q.score, nights: q.nights, certainty: q.certainty, winsPerNight: q.winsPerNight }; });
      out.players[p.id].bestPartners = mine.length ? { status: 'ok', n: mine.length, list: mine } : insufficient(out.pairs.filter(function (q) { return q.a === p.id || q.b === p.id; }).length, MIN.pairNights);
    });
    if (opt.evaluate) out.evaluation = evaluate(inp);
    return out;
  }

  function drawModelOf(games, draws, P) {
    var q0 = P.drawPrior, g0 = P.drawPriorGames, q = (draws + g0 * q0) / (games + g0), measured = games >= MIN.drawGames;
    var rate = measured ? q : q0, nu = P.nu;
    if (measured) nu = clamp(2 * q / (1 - q), 0.1, 2);
    return { basis: measured ? 'measured' : 'assumed', games: games, draws: draws, rate: r3(rate), nu: r3(nu),
      note: measured ? 'קצב התיקו נאמד מ-' + games + ' משחקים שנמדדו' : 'תיקו טרם נמדד מספיק (' + games + ' משחקים). ההסתברות לתיקו היא הנחת מודל ולא נתון' };
  }

  function playerRecord(id, rs, f, P, inp) {
    var tau = P.tau, nights = rs.length, meas = rs.filter(function (r) { return r.known; });
    var wins = sum(rs.map(function (r) { return r.wins; })), mW = sum(meas.map(function (r) { return r.wins; })), mL = sum(meas.map(function (r) { return r.losses; })), mD = sum(meas.map(function (r) { return r.draws; }));
    var games = mW + mL + mD, rec = { pid: id, nights: nights, rawWins: wins, measured: { nights: meas.length, games: games, wins: mW, losses: mL, draws: mD } };
    var enough = games >= MIN.games && meas.length >= MIN.nights;
    rec.winPct = enough ? ok(Math.round(100 * mW / games), games, { of: 'משחקים שנמדדו' }) : insufficient(games, MIN.games, { nights: meas.length });
    rec.lossPct = enough ? ok(Math.round(100 * mL / games), games) : insufficient(games, MIN.games);
    rec.drawPct = enough ? ok(Math.round(100 * mD / games), games) : insufficient(games, MIN.games);
    rec.winsPerNight = nights >= MIN.nights ? ok(r2(wins / nights), nights) : insufficient(nights, MIN.nights, { raw: nights ? { wins: wins, nights: nights } : null });
    // ביצועי הקבוצות שבהן שיחק: חלק ניצחונות בפועל מול הצפוי לפי כוחן והיריבים
    var sr = rs.filter(function (r) { return r.resid != null && r.hasExpectation; });
    if (sr.length >= MIN.nights) {
      var wS = sum(sr.map(function (r) { return r.w; })), act = sum(sr.map(function (r) { return r.w * r.share; })) / wS, exp = sum(sr.map(function (r) { return r.w * r.expected; })) / wS;
      rec.teamPerformance = ok(r1(100 * (act - exp)), sr.length, { actualSharePct: r1(100 * act), expectedSharePct: r1(100 * exp), unit: 'נקודות אחוז מעל/מתחת לצפוי', note: 'ביצוע הקבוצות, לא ביצוע אישי' });
    } else rec.teamPerformance = insufficient(sr.length, MIN.nights);
    // השפעה אישית (ridge)
    var b = f.beta[id], nUse = sr.length;
    if (b && nUse >= MIN.impactNights) {
      var lo = b.v - 1.96 * b.sd, hi = b.v + 1.96 * b.sd, dir = lo > 0 ? 'positive' : hi < 0 ? 'negative' : 'unclear';
      rec.impact = ok(r1(100 * b.v), nUse, { low: r1(100 * lo), high: r1(100 * hi), direction: dir, certainty: levelOf(nUse, 10, 20, MIN.impactNights), unit: 'נקודות אחוז בחלק הניצחונות של הקבוצה, מעבר לכוחה הצפוי',
        note: 'אומדן מכווץ על כל הערבים יחד, טווח של 95%. אינדיקציה, לא קביעה.' + (dir === 'unclear' ? ' הטווח כולל אפס, ולכן אין כיוון ברור.' : '') });
    } else rec.impact = insufficient(nUse, MIN.impactNights);
    // מגמה לאורך זמן (שיפוע חלק הניצחונות מהצפוי, בלי שערים)
    if (sr.length >= MIN.trendNights) {
      var xs = sr.map(function (r, i) { return i; }), mx = sum(xs) / xs.length, my = sum(sr.map(function (r) { return r.resid; })) / sr.length, sxx = sum(xs.map(function (x) { return (x - mx) * (x - mx); })), sxy = 0;
      sr.forEach(function (r, i) { sxy += (i - mx) * (r.resid - my); });
      var slope = sxy / sxx, se = Math.max(0.10, f.sigma) / Math.sqrt(sxx), state = Math.abs(slope) > 1.5 * se && Math.abs(slope) >= 0.01 ? (slope > 0 ? 'up' : 'down') : 'flat';
      rec.trend = ok(state, sr.length, { slopePerNight: r1(100 * slope), note: state === 'flat' ? 'אין שינוי מובהק' : 'שינוי מובהק בביצועי הקבוצות' });
    } else rec.trend = insufficient(sr.length, MIN.trendNights);
    rec.series = rs.slice(-10).map(function (r) { return { date: r.date, wins: r.wins, share: r.share == null ? null : r3(r.share), expected: r3(r.expected) }; });
    // תיקון כושר לתחזית (נקודות כוח): 3 ערבים אחרונים מול הממוצע האישי, מכווץ וחסום
    var fp = 0;
    if (sr.length >= MIN.formNights) {
      var rec3 = sr.slice(-3), all = sum(sr.map(function (r) { return r.resid; })) / sr.length, rm = sum(rec3.map(function (r) { return r.resid; })) / rec3.length, shr = sr.length / (sr.length + 4);
      fp = clamp((rm - all) * shr * 4 * tau, -P.formCapPts, P.formCapPts);
    }
    rec.formPts = r2(fp);
    return rec;
  }

  /* ---------- תחזית ---------- */
  // ctx: { ratings:{pid:רשמי}, formPts:{pid}, chemPts:{"a|b":נקודות}, params, drawModel }
  function contextFrom(analysis, official) {
    var fp = {}, ch = {}; Object.keys(analysis.players).forEach(function (id) { fp[id] = analysis.players[id].formPts || 0; });
    analysis.pairs.forEach(function (q) { var c = chemPtsOf(q, analysis.params); if (c) ch[q.key] = c; });
    return { ratings: official, formPts: fp, chemPts: ch, params: analysis.params, drawModel: analysis.drawModel };
  }
  function chemPtsOf(q, P) { // נקודות כוח של צמד: רק מ-4 ערבי נתונים, כבר מכווץ, וחסום
    if (q.nights < MIN.chemDrawNights || !q.synergyPts) return 0;
    return clamp(q.synergyPts, -P.chemCapPts, P.chemCapPts);
  }
  function teamStrength(pids, ctx) {
    var base = baseStrength(pids, ctx.ratings); if (base == null) return null;
    var P = ctx.params, f = 0, c = 0, np = 0;
    pids.forEach(function (id) { f += (ctx.formPts && ctx.formPts[id]) || 0; });
    f = clamp(f / pids.length, -P.formCapPts, P.formCapPts);
    for (var i = 0; i < pids.length; i++) for (var j = i + 1; j < pids.length; j++) { c += (ctx.chemPts && ctx.chemPts[pk(pids[i], pids[j])]) || 0; np++; }
    c = np ? clamp(c / np, -P.teamChemCapPts, P.teamChemCapPts) : 0;
    return { base: r2(base), form: r2(f), chem: r2(c), total: r2(base + f + c) };
  }
  function matchProbs(dPts, P, dm) { // dPts = פער בציון הכוח. מחזיר ניצחון/תיקו/הפסד של הקבוצה הראשונה
    var a = Math.exp(dPts / (2 * P.tau)), b = Math.exp(-dPts / (2 * P.tau)), nu = dm ? dm.nu : P.nu, z = a + b + nu;
    return { win: a / z, draw: nu / z, loss: b / z };
  }
  function predict(teams, ctx) {
    var P = ctx.params, dm = ctx.drawModel, T = teams.map(function (t) { return teamStrength(t, ctx); });
    if (T.some(function (x) { return !x; })) return { ok: false, text: 'חסר דירוג לשחקן אחד לפחות. אי אפשר לחשב תחזית.' };
    var totals = T.map(function (x) { return x.total; }), shares = expectedShares(totals, P.tau), matches = [];
    for (var i = 0; i < T.length; i++) for (var j = i + 1; j < T.length; j++) {
      var pr = matchProbs(T[i].total - T[j].total, P, dm);
      matches.push({ a: i, b: j, gapPts: r2(T[i].total - T[j].total), pWin: r3(pr.win), pDraw: r3(pr.draw), pLoss: r3(pr.loss), drawBasis: dm ? dm.basis : 'assumed' });
    }
    var nEv = ctx.nEvenings || 0;
    return { ok: true, version: VERSION, at: ctx.at || null, teams: T, expectedWinShare: shares.map(r3), matches: matches, params: { tau: P.tau, nu: dm ? dm.nu : P.nu }, drawBasis: dm ? dm.basis : 'assumed',
      certainty: nEv < MIN.evalEvenings ? 'low' : nEv < 12 ? 'medium' : 'high', basis: nEv,
      notes: ['ציון הכוח הוא מדד השוואתי בנקודות. ההסתברות היא תוצר נפרד שמחושב ממנו ומרגישה לפער בלבד.',
        nEv < MIN.evalEvenings ? 'המודל טרם נבדק מול תוצאות בפועל (' + nEv + ' ערבים מתוך ' + MIN.evalEvenings + ' הנדרשים).' : 'המודל נבדק מול ' + nEv + ' ערבים.']
        .concat(dm && dm.basis === 'assumed' ? ['הסתברות התיקו היא הנחת מודל: תיקו טרם נמדד מספיק.'] : []) };
  }

  /* ---------- בדיקת דיוק: תחזיות מול תוצאות בפועל ---------- */
  function evaluate(inp) {
    var P = params(inp.params), col = collect(inp, P), nights = col.nights, rows = col.rows;
    var usable = nights.filter(function (n) { return n.hasExpectation && n.totalWins > 0; });
    var res = { status: 'insufficient', evenings: usable.length, need: MIN.evalEvenings, text: INSUFFICIENT + ' לבדיקת דיוק המודל (' + usable.length + ' ערבים מתוך ' + MIN.evalEvenings + ')', models: null, suggestedTau: null, verdict: null };
    if (usable.length < MIN.evalEvenings) return res;
    var recent = usable.slice(-40), mse = { equal: 0, rating: 0, full: 0 }, cnt = 0, hits = { rating: 0, full: 0, n: 0 }, pairs = [];
    recent.forEach(function (n) {
      var tr = rows.filter(function (r) { return r.ei === n.index; }), prior = rows.filter(function (r) { return r.ei < n.index; });
      var f = fit(prior, P), act = tr.map(function (r) { return r.share; }), k = tr.length;
      // מודל מלא: כוח + כושר + התאמה, כשהם נלמדים רק מערבים קודמים (בלי הצצה לעתיד)
      var fullS = tr.map(function (r, i) {
        var base = n.strengths[i], fm = 0, c = 0, np = 0;
        var fpSum = 0; r.pids.forEach(function (id) { fpSum += formFrom(id, prior, f, P); }); fm = clamp(fpSum / r.pids.length, -P.formCapPts, P.formCapPts);
        for (var a = 0; a < r.pids.length; a++) for (var b2 = a + 1; b2 < r.pids.length; b2++) { var key = pk(r.pids[a], r.pids[b2]), g = f.gamma[key], cn = shared(prior, key); if (g && cn >= MIN.chemDrawNights) c += clamp(g.v * 4 * P.tau, -P.chemCapPts, P.chemCapPts); np++; }
        c = np ? clamp(c / np, -P.teamChemCapPts, P.teamChemCapPts) : 0; return base + fm + c;
      });
      var Er = expectedShares(n.strengths, P.tau), Ef = expectedShares(fullS, P.tau), Eq = tr.map(function () { return 1 / k; });
      tr.forEach(function (r, i) { mse.equal += Math.pow(act[i] - Eq[i], 2); mse.rating += Math.pow(act[i] - Er[i], 2); mse.full += Math.pow(act[i] - Ef[i], 2); cnt++; pairs.push([Er[i], act[i]]); });
      var top = function (E) { var m = Math.max.apply(0, E), ix = E.map(function (x, i) { return Math.abs(x - m) < 1e-12 ? i : -1; }).filter(function (i) { return i >= 0; }); return ix.length === 1 ? ix[0] : -1; };
      var amax = Math.max.apply(0, act), aix = act.map(function (x, i) { return x === amax ? i : -1; }).filter(function (i) { return i >= 0; });
      var tr1 = top(Er), tf = top(Ef); if (tr1 >= 0 && aix.length === 1) { hits.n++; if (aix[0] === tr1) hits.rating++; if (tf >= 0 && aix[0] === tf) hits.full++; }
    });
    var M = { equal: mse.equal / cnt, rating: mse.rating / cnt, full: mse.full / cnt }, skill = function (m) { return M.equal > 0 ? 1 - m / M.equal : 0; };
    var sk = { rating: r3(skill(M.rating)), full: r3(skill(M.full)) };
    res.status = 'ok'; res.text = null; res.teamNights = cnt; res.evenings = recent.length;
    res.models = { equalSplit: { mse: r3(M.equal) }, rating: { mse: r3(M.rating), skill: sk.rating }, full: { mse: r3(M.full), skill: sk.full } };
    res.topHit = hits.n ? { n: hits.n, ratingPct: Math.round(100 * hits.rating / hits.n), fullPct: Math.round(100 * hits.full / hits.n) } : null;
    // כיול τ: שגיאה ריבועית מינימלית על כל הערבים (הצעה בלבד, מוחלת רק באישור מנהל)
    var bestT = P.tau, bestE = Infinity;
    for (var t = 4; t <= 30; t += 1) { var e = 0, c2 = 0; usable.forEach(function (n) { var tr = rows.filter(function (r) { return r.ei === n.index; }), E = expectedShares(n.strengths, t); tr.forEach(function (r, i) { e += Math.pow(r.share - E[i], 2); c2++; }); }); if (e / c2 < bestE) { bestE = e / c2; bestT = t; } }
    var curE = 0, curN = 0; usable.forEach(function (n) { var tr = rows.filter(function (r) { return r.ei === n.index; }), E = expectedShares(n.strengths, P.tau); tr.forEach(function (r, i) { curE += Math.pow(r.share - E[i], 2); curN++; }); });
    curE /= curN; // מציעים τ חדש רק אם הוא משפר את השגיאה ב-3% לפחות. כשההרכבים מאוזנים הנתונים אינם מבחינים בין ערכי τ
    res.currentTau = P.tau; res.currentTauMse = r3(curE);
    if (bestE < curE * 0.97 && bestT !== P.tau) { res.suggestedTau = bestT; res.suggestedTauMse = r3(bestE); } else { res.suggestedTau = null; res.suggestedTauMse = null; }
    var best = sk.full > sk.rating ? 'full' : 'rating', bs = Math.max(sk.full, sk.rating);
    res.verdict = bs > 0.05 ? { code: 'better', text: 'המודל מנבא טוב יותר מההנחה שהקבוצות שוות (שיפור של ' + Math.round(100 * bs) + '% בשגיאה).', best: best }
      : bs < -0.05 ? { code: 'worse', text: 'המודל מנבא גרוע מההנחה שהקבוצות שוות. מומלץ לבחון כיול τ ולא להסתמך על התחזית.', best: best }
      : { code: 'neutral', text: 'אין ראיה שהמודל מוסיף על ההנחה שהקבוצות שוות. זה צפוי כשההרכבים מאוזנים בכוונה.', best: best };
    return res;
  }
  function formFrom(id, prior, f, P) {
    var sr = prior.filter(function (r) { return r.pids.indexOf(id) >= 0 && r.resid != null && r.hasExpectation; });
    if (sr.length < MIN.formNights) return 0;
    var rec3 = sr.slice(-3), all = sum(sr.map(function (r) { return r.resid; })) / sr.length, rm = sum(rec3.map(function (r) { return r.resid; })) / rec3.length;
    return clamp((rm - all) * (sr.length / (sr.length + 4)) * 4 * P.tau, -P.formCapPts, P.formCapPts);
  }
  function shared(prior, key) { var p = key.split('|'); return prior.filter(function (r) { return r.pids.indexOf(p[0]) >= 0 && r.pids.indexOf(p[1]) >= 0; }).length; }

  /* ---------- מפה לשימוש מנוע ההגרלה ---------- */
  // נקודות כוח חסומות לכל צמד עם לפחות 4 ערבים משותפים. משמשת לאיזון בלבד (שובר שוויון בין הרכבים מאוזנים), לא מקרבת שילוב מצליח.
  function chemistryForDraw(analysis) {
    var m = {}; analysis.pairs.forEach(function (q) { var c = chemPtsOf(q, analysis.params); if (c) m[q.key] = c; }); return m;
  }
  // כוח צפוי של הרכב כולל התאמה, לשימוש הגרלה: רשימת קבוצות -> ציוני כוח כולל
  function teamTotals(teams, ratings, chem, P) {
    return teams.map(function (t) { var base = baseStrength(t, ratings); if (base == null) return null; var c = 0, np = 0; for (var i = 0; i < t.length; i++) for (var j = i + 1; j < t.length; j++) { c += chem[pk(t[i], t[j])] || 0; np++; } return base + (np ? clamp(c / np, -P.teamChemCapPts, P.teamChemCapPts) : 0); });
  }

  return { VERSION: VERSION, MIN: MIN, DEFAULTS: DEFAULTS, FORMULA: FORMULA, INSUFFICIENT: INSUFFICIENT, params: params, validateParams: validateParams, analyze: analyze, evaluate: evaluate, predict: predict, contextFrom: contextFrom,
    teamStrength: teamStrength, matchProbs: matchProbs, expectedShares: expectedShares, baseStrength: baseStrength, chemistryForDraw: chemistryForDraw, teamTotals: teamTotals, styleFit: styleFit, styleFlags: styleFlags, drawModelOf: drawModelOf, pairKey: pk };
});
