/* קובץ שנוצר אוטומטית מ-src/domain/team-draw/engine.js באמצעות scripts/build.js. אין לערוך כאן. */
/* מנוע האיזון וההגרלה. ליבת האתר. משותף לשרת ולדפדפן. בלי תלויות.
 *
 * סדר העדיפויות (מוטמע בפונקציית העלות, כל שלב חשוב מכל מה שמתחתיו):
 *   0. מגבלות קשיחות (5 כוכבים, 4 כוכבים, העדפות שהוגדרו כקשיחות)
 *   0.5 ספי איזון: הפער המצטבר במדד בודד בין שתי קבוצות (בקנה מידה של חמישה שחקנים) עד metricCap נקודות (ברירת מחדל 3)
 *   1. פער בציון המשוקלל בין הקבוצה החזקה לחלשה (בקפיצות של רבע נקודה)
 *   2. חוסר איזון בכל אחד משמונת המדדים בנפרד (סכום טווחי הממוצעים, בקפיצות של 0.1)
 *   3. העדפות סגנון משחק גמישות
 *   4. גיוון מול הרכבי הערבים הקודמים, ושבירת שוויון בין הרכבים שקולים לפי כוח צפוי כולל התאמה (חסום, אינו משנה את איזון הדירוגים)
 * החיפוש מלא (כל החלוקות, עם סינון מוקדם) כשמספר החלוקות סביר, אחרת חיפוש עם מגבלת זמן, והדבר מוצהר בתוצאה.
 */
(function (root) {
  'use strict';
  var MK = ['general', 'attack', 'defense', 'fitness', 'control', 'passing', 'technique', 'teamwork'], NM = MK.length; // שמונה מדדים עצמאיים (V3.2)
  var VERSION = 'engine-4'; // 4: שמונה מדדים ודירוג לומד, מגבלות הכוכבים לפי הדירוג הרשמי. 3: חצאי כוכבים וספי איזון למדד בודד. נשמר עם כל הגרלה
  var DEFAULT_CAP = 3;
  var NF = 8 + NM; // דגלי שחקן: 0 כושר נמוך, 1 כושר גבוה, 2 מחזיק בכדור, 3 הגנתי, 4 התקפי, 5 מוסר, 6 חלוץ, 7 מתקשה לחזור, 8 והלאה חולשה בכל מדד
  var DEFAULT_WEIGHTS = { general: 25, attack: 15, defense: 15, fitness: 15, passing: 10, technique: 5, control: 5, teamwork: 10 };
  var LEGACY_KEYS = ['technique', 'teamwork']; // משקלים שנשמרו לפני שמונת המדדים אינם כוללים אותם
  var STYLE_DEFS = [
    { id: 'spreadLowFit', label: 'פיזור שחקנים בעלי כושר נמוך', enabled: true, mode: 'soft', weight: 3 },
    { id: 'spreadHighFit', label: 'פיזור שחקנים בעלי כושר גבוה', enabled: false, mode: 'soft', weight: 2 },
    { id: 'spreadHogs', label: 'פיזור שחקנים שנוטים להחזיק בכדור', enabled: true, mode: 'soft', weight: 2 },
    { id: 'mixOffDef', label: 'שילוב שחקנים התקפיים והגנתיים בכל קבוצה', enabled: true, mode: 'soft', weight: 3 },
    { id: 'strikerPasser', label: 'שילוב חלוצים עם מוסרים טובים', enabled: true, mode: 'soft', weight: 2 },
    { id: 'slowBackDef', label: 'שחקן שמתקשה לחזור להגנה יחד עם שחקן הגנתי', enabled: true, mode: 'soft', weight: 2 },
    { id: 'weakCluster', label: 'מניעת ריכוז חולשות דומות באותה קבוצה', enabled: true, mode: 'soft', weight: 2 }
  ];
  function defaultSettings() { return { weights: JSON.parse(JSON.stringify(DEFAULT_WEIGHTS)), flex: 0, metricCap: DEFAULT_CAP, styles: JSON.parse(JSON.stringify(STYLE_DEFS)) }; }
  function normalizeSettings(raw) {
    var d = defaultSettings(); raw = raw || {};
    if (raw.weights) { // חייבים לכלול את כל שמונת המדדים. משקלים ישנים של שישה מדדים מומרים פעם אחת בשדרוג הנתונים (core.upgradeDb)
      var sum = 0; MK.forEach(function (k) { var v = Number(raw.weights[k]); if (!(v >= 0 && v <= 100)) throw new Error('משקל לא תקין: ' + k); d.weights[k] = v; sum += v; });
      if (Math.abs(sum - 100) > 1e-6) throw new Error('סכום המשקלים חייב להיות 100% (כרגע ' + sum + '%)');
    }
    if (raw.flex != null) { if (raw.flex !== 0 && raw.flex !== 1) throw new Error('ערך גמישות לא תקין'); d.flex = raw.flex; }
    if (raw.metricCap != null) { var mc = Number(raw.metricCap); if (!(mc >= 0 && mc <= 20)) throw new Error('סף איזון לא תקין'); d.metricCap = mc; }
    if (raw.styles) d.styles.forEach(function (s) {
      var r = raw.styles.filter(function (x) { return x.id === s.id; })[0]; if (!r) return;
      if (r.enabled != null) s.enabled = !!r.enabled;
      if (r.mode != null) { if (r.mode !== 'soft' && r.mode !== 'hard') throw new Error('מצב העדפה לא תקין'); s.mode = r.mode; }
      if (r.weight != null) { var w = Number(r.weight); if (!(w >= 0 && w <= 10)) throw new Error('משקל העדפה לא תקין'); s.weight = w; }
    });
    return d;
  }

  /* ---------- הקשר חישוב ---------- */
  // מדד חסר אינו אפס: טכניקה נשענת על שליטה בכדור, קבוצתיות על מסירות, וכל השאר על הרמה הכללית. הקורא מסמן אילו ערכים הם אומדן
  var FALLBACK = { technique: 'control', teamwork: 'passing' };
  function fillMissing(r) { var o = {}; MK.forEach(function (k) { var f = FALLBACK[k]; o[k] = r[k] != null ? r[k] : (f && r[f] != null ? r[f] : r.general); }); return o; }
  function flagsOf(r, traits) {
    var t = String(traits || ''), f = new Uint8Array(NF);
    f[0] = r.fitness <= 2 ? 1 : 0; f[1] = r.fitness >= 4 ? 1 : 0;
    f[2] = (t.indexOf('להחזיק בכדור') >= 0 || t.indexOf('מתקשה לשחרר') >= 0) ? 1 : 0;
    f[3] = (t.indexOf('הגנ') >= 0 || (r.defense >= 4 && r.defense > r.attack)) ? 1 : 0;
    f[4] = (r.attack >= 4 && r.attack > r.defense) ? 1 : 0;
    f[5] = r.passing >= 4 ? 1 : 0; f[6] = r.attack >= 4 ? 1 : 0; f[7] = t.indexOf('מתקשה לחזור להגנה') >= 0 ? 1 : 0;
    MK.forEach(function (k, j) { f[8 + j] = r[k] <= 2 ? 1 : 0; });
    return f;
  }
  // in: { ids, ratings:{id:{six, כבר אפקטיביים}}, traits:{id}, adj:{id:נקודות}, prevTeams:[[ids]], chem:{"a|b":נקודות כוח, חסומות}, chemCap, settings, k }
  // chem משמש רק לשבירת שוויון בין הרכבים שקולים באיזון הדירוגים (ראו finalize). הוא אינו מקרב צמדים שהצליחו ואינו משנה את עלות האיזון.
  function buildCtx(inp) {
    var st = normalizeSettings(inp.settings), ids = inp.ids.slice(), n = ids.length, k = inp.k || 0;
    ids.sort(function (a, b) { return inp.ratings[b].general - inp.ratings[a].general; }); // דירוגים גבוהים קודם: סינון מוקדם יעיל יותר
    var c = { ids: ids, n: n, k: k, st: st, pidx: {}, m: new Float64Array(n * NM), score: new Float64Array(n), flags: [], lvl: new Int8Array(n), adj: new Float64Array(n), pc: null, ch: null, chemCap: inp.chemCap || 1.5, styles: st.styles.filter(function (s) { return s.enabled; }) };
    ids.forEach(function (id, i) {
      c.pidx[id] = i; var r = fillMissing(inp.ratings[id]), sc = 0;
      MK.forEach(function (key, j) { c.m[i * NM + j] = r[key]; sc += st.weights[key] * r[key] / 5; });
      c.adj[i] = (inp.adj && inp.adj[id]) || 0; c.score[i] = sc + c.adj[i]; c.flags.push(flagsOf(r, inp.traits && inp.traits[id]));
      c.lvl[i] = levelOf((inp.official && inp.official[id] ? inp.official[id] : r).general); // מגבלות הכוכבים לפי הדירוג הכללי הרשמי, גם כשהאיזון מחושב מדירוג לומד
    });
    if (inp.prevTeams && inp.prevTeams.length) {
      c.pc = new Float64Array(n * n);
      inp.prevTeams.forEach(function (tm) { for (var a = 0; a < tm.length; a++) for (var b = a + 1; b < tm.length; b++) { var i = c.pidx[tm[a]], j = c.pidx[tm[b]]; if (i != null && j != null) { c.pc[i * n + j] += 1; c.pc[j * n + i] += 1; } } });
    }
    if (inp.chem && Object.keys(inp.chem).length) {
      c.ch = new Float64Array(n * n);
      Object.keys(inp.chem).forEach(function (key) { var p = key.split('|'), i = c.pidx[p[0]], j = c.pidx[p[1]]; if (i != null && j != null) { c.ch[i * n + j] = inp.chem[key]; c.ch[j * n + i] = inp.chem[key]; } });
    }
    if (k) { var base = Math.floor(n / k), ex = n % k; c.caps = []; for (var t = 0; t < k; t++) c.caps.push(base + (t < ex ? 1 : 0)); }
    return c;
  }
  // רמת המגבלה: 5 כוכבים, או 4 ו-4.5 כוכבים יחד
  function levelOf(g) { return g === 5 ? 5 : g >= 4 ? 4 : 0; }
  // חריגה מסף האיזון במדד אחד. range = פער ממוצעים לשחקן, מומר לסכום של חמישה שחקנים
  // עיגול יציב: ערך שנופל בדיוק על גבול מעוגל תמיד לאותו כיוון, גם כשהסכימה המצטברת בחיפוש שונה בספרה האחרונה מהחישוב הישיר
  function rnd(x) { return Math.round(x + 1e-7); }
  function overCap(range, cap) { return cap > 0 ? Math.max(0, rnd((range * 5 - cap) * 4)) : 0; }
  function tierCost(hv, gapPts, imb, soft, rep, th) {
    var gq = rnd(gapPts * 4), iq = rnd(imb * 10), sq = Math.min(99, rnd(soft)), rq = Math.min(99, Math.max(0, rnd(rep * 2)));
    return hv * 1e12 + Math.min(999, th || 0) * 1e9 + gq * 1e6 + iq * 1e3 + sq * 10 + rq * 0.1;
  }
  // עונשי סגנון מתוך ספירת דגלים לכל קבוצה. פונקציה אחת משותפת לחיפוש ולבדיקה כדי שהתוצאות יהיו זהות
  function styleCost(c, cnt, tot, k) {
    var soft = 0, hard = 0, pen = {};
    for (var si = 0; si < c.styles.length; si++) {
      var s = c.styles[si], p = 0, t;
      if (s.id === 'spreadLowFit' || s.id === 'spreadHighFit' || s.id === 'spreadHogs') {
        var f = s.id === 'spreadLowFit' ? 0 : s.id === 'spreadHighFit' ? 1 : 2, lim = Math.ceil(tot[f] / k);
        for (t = 0; t < k; t++) if (cnt[t * NF + f] > lim) p += cnt[t * NF + f] - lim;
      } else if (s.id === 'mixOffDef') {
        for (t = 0; t < k; t++) { if (tot[3] >= k && cnt[t * NF + 3] === 0) p++; if (tot[4] >= k && cnt[t * NF + 4] === 0) p++; }
      } else if (s.id === 'strikerPasser') {
        if (tot[5] >= k) for (t = 0; t < k; t++) if (cnt[t * NF + 6] > 0 && cnt[t * NF + 5] === 0) p++;
      } else if (s.id === 'slowBackDef') {
        if (tot[3] >= k) for (t = 0; t < k; t++) if (cnt[t * NF + 7] > 0 && cnt[t * NF + 3] === 0) p++;
      } else if (s.id === 'weakCluster') {
        for (var f2 = 8; f2 < NF; f2++) { var l2 = Math.ceil(tot[f2] / k); for (t = 0; t < k; t++) if (cnt[t * NF + f2] > l2) p += cnt[t * NF + f2] - l2; }
      }
      pen[s.id] = p; if (s.mode === 'hard') hard += p; else soft += s.weight * p;
    }
    return { soft: soft, hard: hard, pen: pen };
  }

  /* ---------- הערכה עצמאית של הרכב (לבדיקות, להחלפות ולתצוגה) ---------- */
  function evaluate(c, teams) {
    var k = teams.length, cnt = new Int32Array(k * NF), tot = new Int32Array(NF), scores = [], means = [], hv = 0, rep = 0;
    teams.forEach(function (tm, t) {
      var ss = 0, ms = MK.map(function () { return 0; }), c5 = 0, c4 = 0;
      tm.forEach(function (id) {
        var i = c.pidx[id]; ss += c.score[i]; for (var j = 0; j < NM; j++) ms[j] += c.m[i * NM + j];
        for (var f = 0; f < NF; f++) { cnt[t * NF + f] += c.flags[i][f]; tot[f] += c.flags[i][f]; }
        if (c.lvl[i] === 5) c5++; if (c.lvl[i] === 4) c4++;
      });
      if (c5 > 1) hv += c5 - 1; if (c4 > 1) hv += c4 - 1;
      scores.push(tm.length ? ss / tm.length : 0); means.push(ms.map(function (x) { return tm.length ? x / tm.length : 0; }));
      for (var a = 0; a < tm.length; a++) for (var b = a + 1; b < tm.length; b++) { var i2 = c.pidx[tm[a]], j2 = c.pidx[tm[b]]; if (c.pc) rep += c.pc[i2 * c.n + j2]; }
    });
    var sc = styleCost(c, cnt, tot, k), gap = Math.max.apply(0, scores) - Math.min.apply(0, scores), imb = 0, perMetric = [], over = [], th = 0, pred = null, predGap = null;
    if (c.ch) { // כוח צפוי = ציון הדירוגים + תיקון התאמה חסום. מידע בלבד ושובר שוויון, לא נכנס לעלות
      pred = teams.map(function (tm, t) { var cs = 0, np = 0; for (var a = 0; a < tm.length; a++) for (var b = a + 1; b < tm.length; b++) { cs += c.ch[c.pidx[tm[a]] * c.n + c.pidx[tm[b]]]; np++; } return scores[t] + (np ? Math.max(-c.chemCap, Math.min(c.chemCap, cs / np)) : 0); });
      predGap = Math.max.apply(0, pred) - Math.min.apply(0, pred);
    }
    for (var j = 0; j < NM; j++) { var col = means.map(function (m) { return m[j]; }), r = Math.max.apply(0, col) - Math.min.apply(0, col); perMetric.push(r); imb += r; var ov = overCap(r, c.st.metricCap); th += ov; if (ov) over.push({ metric: MK[j], diff: Math.round(r * 50) / 10 }); }
    var sizes = teams.map(function (t) { return t.length; }), sizeViol = Math.max.apply(0, sizes) - Math.min.apply(0, sizes) > 1 ? 1 : 0;
    var hvAll = hv + sc.hard + sizeViol;
    return { scores: scores, means: means, gapPts: gap, imb: imb, perMetric: perMetric, hv45: hv, hvStyle: sc.hard, sizeViol: sizeViol, hv: hvAll, th: th, over: over, soft: sc.soft, pen: sc.pen, rep: rep, predScores: pred, predGapPts: predGap, cost: tierCost(hvAll, gap, imb, sc.soft, rep, th) };
  }

  /* ---------- ספירת חלוקות ---------- */
  function countPartitions(caps) {
    var n = caps.reduce(function (a, b) { return a + b; }, 0), r = 1, left = n, mult = {};
    caps.forEach(function (s) { // n! / (Π s!) כמספר צירופים רציף
      var comb = 1; for (var i = 1; i <= s; i++) comb = comb * (left - s + i) / i; r *= comb; left -= s; mult[s] = (mult[s] || 0) + 1;
    });
    Object.keys(mult).forEach(function (s) { for (var i = 2; i <= mult[s]; i++) r /= i; });
    return Math.round(r);
  }
  function keyOf(teams) { return teams.map(function (t) { return t.slice().sort().join(','); }).sort().join('|'); }

  /* ---------- חיפוש מלא ---------- */
  function search(c, opt) {
    opt = opt || {}; var rng = opt.rng || Math.random, t0 = Date.now(), tl = opt.timeLimit || 7000, maxLeaves = opt.maxLeaves || 4.5e6;
    var n = c.n, k = c.k, caps = c.caps, est = countPartitions(caps);
    if (est > maxLeaves) return heuristic(c, opt, est);
    var tolMain = (opt.flex != null ? opt.flex : c.st.flex) ? 1e6 : 1e-9;
    var n45 = c.lvl, g5 = 0, g4 = 0; for (var q = 0; q < n; q++) { if (n45[q] === 5) g5++; if (n45[q] === 4) g4++; }
    var prune45 = g5 <= k && g4 <= k; // אם אפשר לעמוד בתנאי, חותכים מוקדם. אחרת מחפשים את המינימום הפחות גרוע
    var size = new Int32Array(k), sum = new Float64Array(k * NM), ssum = new Float64Array(k), c5 = new Int32Array(k), c4 = new Int32Array(k), cnt = new Int32Array(k * NF), tot = new Int32Array(NF), repT = new Float64Array(k), mem = [], a = new Uint8Array(n);
    for (q = 0; q < k; q++) mem.push([]);
    for (var i = 0; i < n; i++) for (var f = 0; f < NF; f++) tot[f] += c.flags[i][f];
    var hasPC = !!c.pc, pc = c.pc;
    var leaves = 0, legal = 0, stopped = false, bestCost = Infinity, main = [], pool = [], minHv = Infinity, minHt = Infinity, cap = c.st.metricCap, gqMin = Infinity, means = new Float64Array(k * NM), msc = new Float64Array(k);
    function leaf() {
      leaves++;
      if ((leaves & 8191) === 0 && Date.now() - t0 > tl) stopped = true;
      var hv = 0, t, j;
      for (t = 0; t < k; t++) { if (c5[t] > 1) hv += c5[t] - 1; if (c4[t] > 1) hv += c4[t] - 1; }
      var smin = Infinity, smax = -Infinity, rep = 0;
      for (t = 0; t < k; t++) { var s = ssum[t] / size[t]; if (s < smin) smin = s; if (s > smax) smax = s; rep += repT[t]; }
      var imb = 0, th = 0;
      for (j = 0; j < NM; j++) { var lo = Infinity, hi = -Infinity; for (t = 0; t < k; t++) { var v = sum[t * NM + j] / size[t]; if (v < lo) lo = v; if (v > hi) hi = v; } imb += hi - lo; th += overCap(hi - lo, cap); }
      var sc = c.styles.length ? styleCost(c, cnt, tot, k) : { soft: 0, hard: 0 };
      hv += sc.hard; if (caps[0] - caps[k - 1] > 1) hv += 1;
      if (hv === 0) legal++;
      var ht = hv * 1000 + Math.min(999, th), cost = tierCost(hv, smax - smin, imb, sc.soft, rep, th), gq = rnd((smax - smin) * 4);
      if (cost <= bestCost + tolMain) {
        if (cost < bestCost) { bestCost = cost; main = main.filter(function (e) { return e.cost <= bestCost + tolMain; }); }
        if (main.length >= 4000) main.splice(Math.floor(rng() * main.length), 1);
        main.push({ cost: cost, a: a.slice() });
      }
      if (hv < minHv) minHv = hv;
      if (ht < minHt) { minHt = ht; pool = []; gqMin = Infinity; }
      if (ht === minHt && gq <= gqMin + 2) {
        if (gq < gqMin) { gqMin = gq; if (pool.length > 20000) pool = pool.filter(function (e) { return e.gq <= gqMin + 2; }); }
        if (pool.length < 60000) pool.push({ cost: cost, gq: gq, soft: sc.soft, rep: rep, imb: imb, a: a.slice() });
      }
    }
    function place(p, t, sign) {
      var j; size[t] += sign;
      for (j = 0; j < NM; j++) sum[t * NM + j] += sign * c.m[p * NM + j];
      ssum[t] += sign * c.score[p];
      if (n45[p] === 5) c5[t] += sign; else if (n45[p] === 4) c4[t] += sign;
      var fl = c.flags[p]; for (j = 0; j < NF; j++) cnt[t * NF + j] += sign * fl[j];
    }
    function rec(p) {
      if (stopped) return;
      if (p === n) { leaf(); return; }
      var seenEmptyCap = -1;
      for (var t = 0; t < k; t++) {
        if (size[t] >= caps[t]) continue;
        if (size[t] === 0) { if (seenEmptyCap === caps[t]) continue; seenEmptyCap = caps[t]; } // שבירת סימטריה: קבוצות ריקות בגודל זהה שקולות
        if (prune45 && ((n45[p] === 5 && c5[t] >= 1) || (n45[p] === 4 && c4[t] >= 1))) continue;
        var dRep = 0;
        if (hasPC) { var mm = mem[t]; for (var z = 0; z < mm.length; z++) { if (pc) dRep += pc[p * n + mm[z]]; } }
        place(p, t, 1); a[p] = t; mem[t].push(p); repT[t] += dRep;
        rec(p + 1);
        repT[t] -= dRep; mem[t].pop(); place(p, t, -1);
        if (stopped) return;
      }
    }
    rec(0);
    return finalize(c, { main: main, pool: pool, leaves: leaves, legal: legal, stopped: stopped, est: est, minHv: minHv, bestCost: bestCost, t0: t0, rng: rng, complete: !stopped, method: 'exhaustive' });
  }
  function decode(c, a) { var teams = []; for (var t = 0; t < c.k; t++) teams.push([]); for (var i = 0; i < c.n; i++) teams[a[i]].push(c.ids[i]); return teams; }
  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }
  // בין הרכבים שקולים לחלוטין באיזון הדירוגים (אותה עלות מדורגת) בוחרים את זה שהפער הצפוי שלו, כולל התאמה, הקטן ביותר. בלי נתוני התאמה: בחירה אקראית כמו קודם
  function pickPredicted(c, cands, rng) {
    if (!c.ch || cands.length < 2) return pick(cands, rng);
    var sc = cands.map(function (t) { return Math.round(evaluate(c, t).predGapPts * 100); }), m = Math.min.apply(0, sc), top = cands.filter(function (t, i) { return sc[i] === m; });
    return pick(top, rng);
  }
  function finalize(c, r) {
    var cands = r.main.map(function (e) { return decode(c, e.a); }), best = pickPredicted(c, cands, r.rng), ev = evaluate(c, best);
    var seen = {}, out = { method: r.method, complete: r.complete, estPartitions: r.est, leaves: r.leaves, legal: r.legal, ms: Date.now() - r.t0, infeasible: r.minHv > 0, minHv: r.minHv, cands: cands, tol: r.main.length > 1 || true, best: best, eval: ev, ties: cands.length, chemUsed: !!c.ch };
    seen[keyOf(best)] = 1;
    // אלטרנטיבות: מתוך הפתרונות שפערם קרוב למינימלי, ללא פשרה משמעותית באיזון
    var pool = r.pool.map(function (e) { return { e: e, teams: decode(c, e.a) }; }), alts = [{ kind: 'balance', title: 'האיזון המתמטי הטוב ביותר', teams: best, ev: ev }];
    function choose(kind, title, sortKey) {
      var cand = pool.filter(function (x) { return !seen[keyOf(x.teams)] && x.e.gq <= Math.round(ev.gapPts * 4) + 2; });
      if (!cand.length) return;
      cand.sort(function (p, q) { return sortKey(p.e) - sortKey(q.e) || p.e.cost - q.e.cost; });
      var top = cand.filter(function (x) { return sortKey(x.e) === sortKey(cand[0].e) && x.e.cost === cand[0].e.cost; }), ch = pick(top, r.rng), e2 = evaluate(c, ch.teams);
      seen[keyOf(ch.teams)] = 1; alts.push({ kind: kind, title: title, teams: ch.teams, ev: e2 });
    }
    if (c.styles.length) choose('style', 'דגש על התאמת סגנונות משחק', function (e) { return Math.round(e.soft); });
    if (c.pc) choose('variety', 'גיוון מול הרכבים קודמים', function (e) { return Math.round(e.rep * 2); });
    out.alts = alts;
    return out;
  }

  /* ---------- שיטה חלופית כשהחיפוש המלא אינו מעשי: מגבלת זמן, ללא הוכחת אופטימליות ---------- */
  function shuffle(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function heuristic(c, opt, est) {
    var rng = opt.rng || Math.random, t0 = Date.now(), tl = Math.min(opt.timeLimit || 7000, 3500), best = Infinity, found = [], tol = (opt.flex != null ? opt.flex : c.st.flex) ? 1e6 : 1e-9, leaves = 0;
    while (Date.now() - t0 < tl) {
      var order = shuffle(c.ids, rng), teams = [], pos = 0;
      for (var t = 0; t < c.k; t++) { teams.push(order.slice(pos, pos + c.caps[t])); pos += c.caps[t]; }
      var cur = evaluate(c, teams).cost, improved = true;
      while (improved && Date.now() - t0 < tl) {
        improved = false;
        for (var x = 0; x < c.k && !improved; x++) for (var y = x + 1; y < c.k && !improved; y++) for (var i = 0; i < teams[x].length && !improved; i++) for (var j = 0; j < teams[y].length; j++) {
          var p = teams[x][i], q = teams[y][j]; teams[x][i] = q; teams[y][j] = p; leaves++;
          var nc = evaluate(c, teams).cost;
          if (nc < cur) { cur = nc; improved = true; break; } else { teams[x][i] = p; teams[y][j] = q; }
        }
      }
      if (cur < best) { best = cur; found = found.filter(function (e) { return e.cost <= best + tol; }); }
      if (cur <= best + tol) found.push({ cost: cur, teams: teams.map(function (z) { return z.slice(); }) });
    }
    var seen = {}, uniq = []; found.forEach(function (e) { var kk = keyOf(e.teams); if (!seen[kk]) { seen[kk] = 1; uniq.push(e); } });
    var chosenT = pickPredicted(c, uniq.map(function (e) { return e.teams; }), rng), chosen = uniq.filter(function (e) { return e.teams === chosenT; })[0], ev = evaluate(c, chosen.teams);
    return { method: 'heuristic', complete: false, estPartitions: est, leaves: leaves, legal: null, ms: Date.now() - t0, infeasible: ev.hv > 0, minHv: ev.hv, cands: uniq.map(function (e) { return e.teams; }), best: chosen.teams, eval: ev, ties: uniq.length, alts: [{ kind: 'balance', title: 'האיזון הטוב ביותר שנמצא', teams: chosen.teams, ev: ev }] };
  }

  /* ---------- ערבוב חוזר: הרכב שונה בפועל ---------- */
  function reshuffle(res, usedKeys, rng) {
    rng = rng || Math.random; var cand = res.cands.filter(function (t) { return usedKeys.indexOf(keyOf(t)) < 0; });
    if (!cand.length) return null; return pick(cand, rng);
  }
  /* ---------- החלפה בודדת מינימלית שמשפרת את האיזון ---------- */
  function bestSwap(c, teams) {
    var cur = evaluate(c, teams), best = null;
    for (var x = 0; x < teams.length; x++) for (var y = x + 1; y < teams.length; y++) for (var i = 0; i < teams[x].length; i++) for (var j = 0; j < teams[y].length; j++) {
      var t2 = teams.map(function (t) { return t.slice(); }); var p = t2[x][i]; t2[x][i] = t2[y][j]; t2[y][j] = p;
      var e = evaluate(c, t2); if (e.cost < cur.cost && (!best || e.cost < best.ev.cost)) best = { teams: t2, ev: e, a: t2[x][i], b: t2[y][j] };
    }
    return best;
  }
  /* ---------- התאמת סטטיסטיקה: זהירה, קטנה, ומוגבלת למדגם ---------- */
  // st = סטטיסטיקה מצטברת לשחקן (computeStats), def = שחקן הגנתי. התוצאה בנקודות ציון (±3 לכל היותר), לא משנה דירוג רשמי
  function statAdjust(st, def, league) {
    if (!st || st.nights < 3) return 0;
    var conf = Math.min(1, (st.nights - 2) / 6), recent = st.history.slice(-5), d = 0;
    if (!def) { // שחקן הגנתי לא נמדד לפי שערים
      var inv = recent.reduce(function (s, x) { return s + x.g + 0.7 * x.a; }, 0) / recent.length, vals = league.filter(function (v) { return v != null; }), below = vals.filter(function (v) { return v < inv; }).length, eq = vals.filter(function (v) { return v === inv; }).length;
      if (vals.length >= 4) d += (((below + eq / 2) / vals.length) - 0.5) * 4; // תרומה התקפית ב-5 ערבים אחרונים מול הליגה
    }
    if (st.form && st.form.state === 'up') d += 0.5; else if (st.form && st.form.state === 'down' && !def) d -= 0.5; // מגמה
    return Math.max(-3, Math.min(3, d * conf));
  }
  /* ---------- בדיקת הטיית צבעים לאורך זמן ---------- */
  function colorBias(evenings) {
    var by = {};
    evenings.forEach(function (e) {
      if (!e.strength || e.strength.length !== e.teams.length || e.teams.length < 2) return;
      var order = e.strength.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) { return b.s - a.s; });
      e.teams.forEach(function (t, i) { var rank = 0, same = 0; order.forEach(function (o, pos) { if (o.s > e.strength[i] + 1e-9) rank++; else if (Math.abs(o.s - e.strength[i]) <= 1e-9) same++; }); var r = rank + (same - 1) / 2, norm = r / (e.teams.length - 1); (by[t.color] = by[t.color] || { n: 0, sum: 0 }); by[t.color].n++; by[t.color].sum += norm; });
    });
    return Object.keys(by).map(function (col) { var o = by[col]; return { color: col, n: o.n, avg: o.sum / o.n, enough: o.n >= 6 }; });
  }
  function weightedScoreOf(weights, r) { var s = 0; MK.forEach(function (k) { s += weights[k] * r[k] / 5; }); return s; }

  var api = { VERSION: VERSION, fillMissing: fillMissing, DEFAULT_WEIGHTS: DEFAULT_WEIGHTS, levelOf: levelOf, MK: MK, NF: NF, defaultSettings: defaultSettings, normalizeSettings: normalizeSettings, buildCtx: buildCtx, evaluate: evaluate, search: search, reshuffle: reshuffle, bestSwap: bestSwap, countPartitions: countPartitions, keyOf: keyOf, statAdjust: statAdjust, colorBias: colorBias, weightedScoreOf: weightedScoreOf, tierCost: tierCost, STYLE_DEFS: STYLE_DEFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : this);
