/* קובץ שנוצר אוטומטית מ-src/application/core.js באמצעות scripts/build.js. אין לערוך כאן. */
/* ליבת המערכת - משותפת לשרת (Node) ולגרסת הדמו (דפדפן). בלי תלויות. */
(function (root) {
  'use strict';
  var METRICS = [['general', 'רמה כללית'], ['attack', 'התקפה'], ['defense', 'הגנה'], ['fitness', 'כושר וריצה'], ['control', 'שליטה בכדור'], ['passing', 'מסירות'], ['technique', 'טכניקה'], ['teamwork', 'קבוצתיות']]; // סדר האחסון: ששת המדדים המקוריים ואחריהם שני החדשים
  var NEWK = ['technique', 'teamwork']; // נוספו בסכימה 4. עד שהמנהל משלים אותם הם לא ידועים (null)
  var FALLBACK = { technique: 'control', teamwork: 'passing' }; // אומדן זהיר למדד חסר: המדד הקרוב ביותר שכן דורג, ואחריו הרמה הכללית
  var MKEYS = METRICS.map(function (m) { return m[0]; });
  var COLORS = [
    { name: 'אדומים', hex: '#EF4444', dot: '🔴' }, { name: 'כחולים', hex: '#3B82F6', dot: '🔵' },
    { name: 'ירוקים', hex: '#22C55E', dot: '🟢' }, { name: 'צהובים', hex: '#EAB308', dot: '🟡' },
    { name: 'לבנים', hex: '#E5E7EB', dot: '⚪' }, { name: 'כתומים', hex: '#F97316', dot: '🟠' }];
  var SEED_TS = '2026-12-15T00:00:00.000Z';
  var SEED_EVENING = 'e-20261215';
  // שם, רמה כללית, התקפה, הגנה, כושר, שליטה, מסירות, מאפיינים
  var SEED_PLAYERS = [
    ['אלירן', 5, 4, 2, 5, 5, 2, 'שחקן טכני מצטיין, כושר גבוה, אוהב להחזיק בכדור.'],
    ['אלדד', 3, 3, 3, 4, 4, 4, 'רץ הרבה, מסירות ושליטה טובה בכדור.'],
    ['אביב זיגלבוים', 4, 3, 3, 4, 3, 3, 'שחקן מאוזן, כושר טוב.'],
    ['דימה פורטנוב', 4, 3, 4, 5, 3, 5, 'כושר גבוה, משחק קבוצתי, הגנה טובה, מרבה להחטיא.'],
    ['יוסי ברטל', 1, 1, 1, 5, 1, 3, 'כושר גבוה, יכולת טכנית מוגבלת.'],
    ['שרון', 4, 4, 4, 3, 4, 4, 'שחקן התקפי טוב, נהנה משילוב עם מוסרים ושחקני הגנה.'],
    ['אסף בלדב', 4, 4, 3, 5, 5, 2, 'טכני מאוד, כושר גבוה, נוטה להחזיק בכדור.'],
    ['אילעי', 3, 4, 1, 4, 4, 2, 'התקפי, רץ הרבה, מתקשה לחזור להגנה.'],
    ['ארז אטיאס', 3, 3, 5, 2, 4, 3, 'טכניקה טובה, הגנה מצוינת, כושר מוגבל.'],
    ['שמואל', 1, 1, 4, 4, 1, 4, 'ריצה, הגנה, מסירות ומשחק קבוצתי, יכולת טכנית מוגבלת.'],
    ['אלי', 5, 4, 5, 5, 3, 4, 'שחקן רב־תכליתי, כושר והגנה מצוינים, משחק קבוצתי טוב.'],
    ['סתיו דהן', 3, 4, 2, 5, 4, 2, 'כושר גבוה, יכולת התקפית טובה, מתקשה לשחרר כדור בזמן.'],
    ['ברק דביר', 3, 3, 5, 3, 3, 4, 'שחקן הגנתי מובהק, מסירות טובות.'],
    ['שחר', 1, 4, 3, 2, 4, 5, 'טכניקה ומסירות טובות מאוד, רץ מעט.'],
    ['שי בן זינו', 3, 4, 3, 2, 3, 3, 'יכולת התקפית טובה, כושר מוגבל.'],
    ['שי פרץ', 2, 3, 3, 5, 4, 5, 'כושר גבוה, שליטה טובה בכדור ומשחק קבוצתי מצוין.']];
  // ערב 15.12.2026: קבוצה -> [שחקן, שערים, בישולים]
  var SEED_TEAMS = [
    ['אדומים', 4, [['אלירן', 3, 0], ['אלדד', 0, 0], ['אביב זיגלבוים', 1, 0], ['דימה פורטנוב', 0, 0], ['יוסי ברטל', 0, 0]]],
    ['כחולים', 4, [['שרון', 2, 0], ['אסף בלדב', 0, 1], ['אילעי', 3, 0], ['ארז אטיאס', 0, 0], ['שמואל', 0, 1]]],
    ['ירוקים', 3, [['אלי', 1, 0], ['סתיו דהן', 2, 0], ['ברק דביר', 0, 0], ['שחר', 0, 0], ['שי בן זינו', 0, 1]]]];

  function E(s, m) { var e = new Error(m); e.status = s; return e; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var CLOCK = null; // שעון להזרקה בבדיקות בלבד
  function nowMs() { return CLOCK != null ? CLOCK : Date.now(); }
  function now() { return new Date(nowMs()).toISOString(); }
  function randKey(n) {
    var a = new Uint8Array(n), c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : require('crypto').webcrypto;
    c.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]; }).join('');
  }
  function pid(i) { return 'p' + (i < 9 ? '0' : '') + (i + 1); }

  var Eng = (typeof require === 'function' && typeof module !== 'undefined') ? require('./engine.js') : (typeof window !== 'undefined' ? window.Engine : null);
  var Rat = (typeof require === 'function' && typeof module !== 'undefined') ? require('./ratings.js') : (typeof window !== 'undefined' ? window.Ratings : null);
  var Perf = (typeof require === 'function' && typeof module !== 'undefined') ? require('./performance.js') : (typeof window !== 'undefined' ? window.Performance : null);
  function dep(file, name) { return (typeof require === 'function' && typeof module !== 'undefined') ? require(file) : root0[name]; } // טעינה בעת שימוש: הסיכום והכתבות תלויים בליבה
  var root0 = typeof window !== 'undefined' ? window : {};
  function Pers() { return dep('./personality.js', 'Personality'); }
  function Comp() { return dep('./computed.js', 'Computed'); }
  function Skl() { return dep('./skills.js', 'Skills'); }
  function Awd() { return dep('./awards.js', 'Awards'); }
  function News() { return dep('./news.js', 'News'); }
  function napi() { return { now: now, nowMs: nowMs, ilToUtc: ilToUtc, lineupKey: lineupKey, computeStats: computeStats, seasonView: seasonView, perfOf: perfOf, tally: tally, awardsOf: awardsOf }; }
  function snap(o) { var r = {}; MKEYS.forEach(function (k) { r[k] = o && o[k] != null ? o[k] : null; }); return r; }
  function effOf(o) { var g = o.general, r = {}; MKEYS.forEach(function (k) { var f = FALLBACK[k]; r[k] = o[k] != null ? o[k] : (f && o[f] != null ? o[f] : g); }); return r; } // מדד לא ידוע מקבל את הרמה הכללית לצורך חישוב
  function effRatings(db) { var R = {}; Object.keys(db.official).forEach(function (id) { R[id] = effOf(db.official[id]); }); return R; }
  function newDb() {
    var db = { rev: 1, seq: 1, adminKey: randKey(14), players: [], official: {}, ratingHistory: [], evenings: [], submissions: [], dismissed: [], created: now(), settings: Eng.defaultSettings() };
    ensureSeed(db);
    return db;
  }

  // הזנה אידמפוטנטית: אפשר להריץ שוב ושוב בלי כפילויות
  function ensureSeed(db) {
    var changed = false, byName = {};
    SEED_PLAYERS.forEach(function (s, i) {
      var id = pid(i); byName[s[0]] = id;
      if (!db.players.some(function (p) { return p.id === id; })) {
        db.players.push({ id: id, name: s[0], key: randKey(12), active: true, traits: s[7], created: SEED_TS }); changed = true;
      }
      if (!db.official[id]) {
        var r = { general: s[1], attack: s[2], defense: s[3], fitness: s[4], control: s[5], passing: s[6], technique: null, teamwork: null };
        db.official[id] = r;
        db.ratingHistory.push({ id: 'h-' + id + '-seed', pid: id, ts: SEED_TS, by: 'מנהל', source: 'דירוג פתיחה מאושר (15.12.2026)', note: '', before: null, after: clone(r) });
        changed = true;
      }
    });
    if (!db.evenings.some(function (e) { return e.id === SEED_EVENING; })) {
      var ev = { id: SEED_EVENING, date: '2026-12-15', time: '', place: '', note: 'ערב המשחקים הראשון', status: 'played', attendance: {}, teams: [], stats: {}, log: [], mvp: {}, created: SEED_TS };
      SEED_TEAMS.forEach(function (t) {
        var team = { color: t[0], pids: [], wins: t[1], losses: null, draws: null }; // הפסדים/תיקו לא נמדדו
        t[2].forEach(function (pl) { var id = byName[pl[0]]; team.pids.push(id); ev.attendance[id] = 'yes'; ev.stats[id] = { goals: pl[1], assists: pl[2] }; });
        ev.teams.push(team);
      });
      db.evenings.push(ev); changed = true;
    }
    if (upgradeDb(db)) changed = true;
    if (changed) db.rev++;
    return changed;
  }

  /* סכימה 4, שמונה יכולות. אידמפוטנטי. שום דירוג קיים אינו משתנה ושום דירוג אינו מומצא:
     טכניקה וקבוצתיות נשארות null עד שהמנהל משלים אותן. המדד הישן "מסירות ומשחק קבוצתי" נשאר כנקודת פתיחה זמנית למסירות,
     ומסומן ב-settings.legacyPassing כ"מקור משולב קודם" עד שהמנהל מאשר או מעדכן אותו. ההיסטוריה נשארת כפי שהיא. */
  function upgradeDb(db) {
    var ch = false; if (!db.settings) { db.settings = Eng.defaultSettings(); ch = true; }
    var fill = function (o) { if (o) NEWK.forEach(function (k) { if (o[k] === undefined) { o[k] = null; ch = true; } }); };
    Object.keys(db.official || {}).forEach(function (id) { fill(db.official[id]); });
    (db.evenings || []).forEach(function (e) { Object.keys(e.ratingSnapshot || {}).forEach(function (id) { fill(e.ratingSnapshot[id]); }); });
    if (db.settings.abilities !== 8) {
      var lp = {}; Object.keys(db.official || {}).forEach(function (id) { if (db.official[id].passing != null) lp[id] = 1; });
      db.settings.legacyPassing = lp; db.settings.abilities = 8;
      var w = db.settings.weights; if (w && w.technique == null && w.teamwork == null) { db.settings.legacyWeights = w; db.settings.weights = Eng.defaultSettings().weights; } // המשקלים הישנים נשמרים לתיעוד
      ch = true;
    }
    return ch;
  }

  function auth(db, key) {
    if (!key) return null;
    if (key === db.adminKey) return { role: 'admin' };
    if (db.settings && db.settings.viewKey && String(key).toLowerCase() === String(db.settings.viewKey).toLowerCase()) return { role: 'viewer' }; // קוד או קישור צפייה בלבד. בלי הבחנה בין אותיות גדולות לקטנות, כי הקוד מוקלד ביד
    var p = db.players.find(function (x) { return x.key === key; });
    return p && p.active ? { role: 'player', pid: p.id } : null;
  }
  // דירוג חוקי: 0.5 עד 5 בקפיצות של חצי. 0 ו-null פירושם לא ידוע ואינם דירוג
  function okStar(v) { return typeof v === 'number' && v >= 0.5 && v <= 5 && Math.floor(v * 2) === v * 2; }
  // partial=true: מדד כללי חובה, ושאר המדדים יכולים להיות "לא ידוע" (null, לא אפס)
  function cleanMetrics(m, partial) {
    var o = {};
    MKEYS.forEach(function (k) {
      if ((partial || NEWK.indexOf(k) >= 0) && k !== 'general' && (m == null || m[k] == null || m[k] === '' || m[k] === 0)) { o[k] = null; return; } // 0 או ריק = לא ידוע, ונשמר כ-null. שני המדדים החדשים אינם חובה גם בשאלון
      var v = Number(m && m[k]); if (!okStar(v)) throw E(400, 'דירוג לא תקין: ' + k); o[k] = v;
    });
    return o;
  }
  function participants(ev) {
    if (ev.teams && ev.teams.length) return [].concat.apply([], ev.teams.map(function (t) { return t.pids; }));
    return Object.keys(ev.attendance || {}).filter(function (k) { return ev.attendance[k] === 'yes'; });
  }
  // הערכת הכוח לפני משחק פרטני, כפי שתועדה בעת ההגרלה (בלי מידע עתידי), וגרסאות המודל. משמשת להשוואת תחזית מול תוצאה
  function matchPre(ev, mi) {
    var pr = ev.prediction && ev.prediction.ok ? ev.prediction : null, st = (ev.draw && ev.draw.strength) || null, o = { engine: (ev.draw && ev.draw.algo) || null, learned: (ev.draw && ev.draw.learned) || 0 };
    if (st && st[mi.a] != null && st[mi.b] != null) o.gap = Math.round((st[mi.a] - st[mi.b]) * 100) / 100;
    if (pr) { var q = (pr.matches || []).filter(function (x) { return (x.a === mi.a && x.b === mi.b) || (x.a === mi.b && x.b === mi.a); })[0]; if (q) { var fl = q.a !== mi.a; o.pWin = fl ? q.pLoss : q.pWin; o.pDraw = q.pDraw; o.pLoss = fl ? q.pWin : q.pLoss; o.model = pr.version; } }
    return o;
  }
  function tally(m) { var c = {}; Object.keys(m || {}).forEach(function (v) { c[m[v]] = (c[m[v]] || 0) + 1; }); return c; }
  // האחרונה לכל (מעריך, מוערך, ערב). perEvening=false: האחרונה לכל (מעריך, מוערך)
  function latestSubs(db, filter, perEvening) {
    var m = {};
    db.submissions.forEach(function (s) { if (!filter || filter(s)) m[s.rater + '>' + s.target + (perEvening ? '>' + s.evening : '')] = s; });
    return Object.keys(m).map(function (k) { return m[k]; });
  }
  function currentEvening(db) {
    var today = now().slice(0, 10), past = db.evenings.filter(function (e) { return e.date <= today; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    if (past) return past.id;
    var up = db.evenings.filter(function (e) { return e.status === 'upcoming'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
    return up ? up.id : null;
  }
  function dup(ev, id) { return !!id && ((ev.reqs || []).indexOf(String(id)) >= 0 || (ev.log || []).some(function (a) { return a.reqId === String(id); })); }
  function mark(ev, id) { if (!id) return; ev.reqs = ev.reqs || []; ev.reqs.push(String(id).slice(0, 40)); if (ev.reqs.length > 600) ev.reqs.shift(); }

  /* ---------- יומן אירועים: מקור אמת יחיד לשערים, בישולים ותוצאות הקבוצות שנרשמו בזמן אמת ----------
     ערך נוכחי = בסיס (מה שהיה לפני האירוע הראשון, או סיכום מצטבר שהוזן ידנית) + סכום האירועים שלא בוטלו.
     כל אירוע בעל מזהה ייחודי, מזהה בקשה (reqId) למניעת ספירה כפולה, ואפשר לבטל, לשחזר ולתקן כל אירוע (לא רק את האחרון). */
  var LIVE = { stat: 1, result: 1 };
  var DEF = ['steals', 'stops', 'saves']; // חטיפות, עצירות, הצלות. נמדדים רק אם המנהל הפעיל מדידה בערב הזה. שדה חסר = לא נמדד
  function zeros(ev) { var o = { goals: 0, assists: 0 }; if (ev.defTrack) DEF.forEach(function (f) { o[f] = 0; }); return o; }
  function copyStat(ev, s) { var o = zeros(ev); Object.keys(o).forEach(function (f) { o[f] = (s && s[f]) || 0; }); return o; }
  function evDelta(a) { return a.delta != null ? a.delta : (a.next - a.prev); }
  function ensureBase(ev) { // בסיס נגזר פעם אחת מהמצב הנוכחי פחות האירועים הפעילים (גם לערבים ישנים שנוצרו לפני המנגנון)
    if (ev.base) return ev.base;
    var b = { stats: {}, teams: (ev.teams || []).map(function (t) { return { wins: t.wins || 0, losses: t.losses == null ? null : t.losses, draws: t.draws == null ? null : t.draws }; }) };
    Object.keys(ev.stats || {}).forEach(function (pid) { b.stats[pid] = copyStat(ev, ev.stats[pid]); });
    (ev.log || []).forEach(function (a) { if (!LIVE[a.kind] || a.undone) return; var d = evDelta(a);
      if (a.kind === 'stat') { var q = b.stats[a.pid] || (b.stats[a.pid] = zeros(ev)); q[a.field] = (q[a.field] || 0) - d; } else if (b.teams[a.team]) b.teams[a.team][a.field] -= d; });
    ev.base = b; return b;
  }
  function computeLive(ev) { // החישוב מחדש מהבסיס והאירועים. מחזיר { stats, teams, negative }
    var b = ensureBase(ev), st = {}, tm = b.teams.map(function (t) { return { wins: t.wins, losses: t.losses, draws: t.draws }; }), neg = [];
    Object.keys(b.stats).forEach(function (pid) { st[pid] = copyStat(ev, b.stats[pid]); });
    (ev.log || []).forEach(function (a) { if (a.kind === 'stat' && !st[a.pid]) st[a.pid] = zeros(ev); }); // גם שחקן שכל אירועיו בוטלו חוזר לבסיס
    (ev.log || []).forEach(function (a) { if (!LIVE[a.kind] || a.undone) return; var d = evDelta(a);
      if (a.kind === 'stat') { var q = st[a.pid]; if (q[a.field] != null) q[a.field] += d; } else if (tm[a.team]) tm[a.team][a.field] = (tm[a.team][a.field] || 0) + d; });
    Object.keys(st).forEach(function (pid) { Object.keys(st[pid]).forEach(function (f) { if (st[pid][f] < 0) neg.push(pid + ':' + f); }); });
    tm.forEach(function (t, i) { ['wins', 'losses', 'draws'].forEach(function (f) { if (t[f] != null && t[f] < 0) neg.push('team' + i + ':' + f); }); });
    return { stats: st, teams: tm, negative: neg };
  }
  function applyLive(ev, c) { // כותב את התצוגה המחושבת (ev.stats, ev.teams) מתוך מקור האמת
    var part = participants(ev); Object.keys(c.stats).forEach(function (pid) { if (part.indexOf(pid) < 0 && !ev.stats[pid]) return; var cur = ev.stats[pid] || (ev.stats[pid] = { goals: 0, assists: 0 }); Object.assign(cur, c.stats[pid]); });
    c.teams.forEach(function (t, i) { if (ev.teams[i]) { ev.teams[i].wins = t.wins; ev.teams[i].losses = t.losses; ev.teams[i].draws = t.draws; } });
  }
  function liveDiff(ev) { // פערים בין התצוגה השמורה למחושב
    var c = computeLive(ev), diffs = [];
    Object.keys(c.stats).forEach(function (pid) { var cur = (ev.stats || {})[pid] || { goals: 0, assists: 0 }; Object.keys(c.stats[pid]).forEach(function (f) { if ((cur[f] || 0) !== c.stats[pid][f]) diffs.push({ where: pid + ':' + f, stored: cur[f] || 0, computed: c.stats[pid][f] }); }); });
    c.teams.forEach(function (t, i) { ['wins', 'losses', 'draws'].forEach(function (f) { var sv = ev.teams[i] ? ev.teams[i][f] : null; if ((sv == null ? null : sv) !== (t[f] == null ? null : t[f])) diffs.push({ where: 'team' + i + ':' + f, stored: sv, computed: t[f] }); }); });
    return { diffs: diffs, computed: c };
  }
  // מדידת הפסדים ותיקו: ערך לא נמדד הופך לאפס גם בבסיס היומן, כדי שחישוב חוזר לא יחזיר ערך חסר
  function setMeasured(ev) { var f = function (t) { if (t.losses == null) t.losses = 0; if (t.draws == null) t.draws = 0; }; ev.teams.forEach(f); if (ev.base) ev.base.teams.forEach(f); }
  // טבלת הערב מתוך תוצאות משחקים בודדות: משחקים, ניצחון, תיקו, הפסד, שערי זכות וחובה
  function matchTable(ev) {
    var r = (ev.teams || []).map(function (t) { return { color: t.color, games: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; });
    (ev.matches || []).forEach(function (m) { if (m.ga == null || !r[m.a] || !r[m.b]) return; [[r[m.a], m.ga, m.gb], [r[m.b], m.gb, m.ga]].forEach(function (x) { x[0].games++; x[0].gf += x[1]; x[0].ga += x[2]; if (x[1] > x[2]) x[0].w++; else if (x[1] < x[2]) x[0].l++; else x[0].d++; }); });
    return r;
  }
  function addEvent(db, ev, e) { e.id = ++db.seq; e.ts = now(); e.undone = false; e.by = 'admin'; ev.log.push(e); return e; }
  function lineupLog(ev, kind, extra) { ev.lineupHistory = ev.lineupHistory || []; ev.lineupHistory.push(Object.assign({ ts: now(), kind: kind, teams: (ev.teams || []).map(function (t) { return { color: t.color, pids: t.pids.slice() }; }) }, extra || {})); if (ev.lineupHistory.length > 200) ev.lineupHistory.shift(); }

  /* ---------- עונות ----------
     ערב בארכיון נושא ev.season (1, 2, ...). ערב בלי season שייך לעונה הנוכחית. שום נתון אינו נמחק במעבר עונה.
     הטבלאות, התארים והסטטיסטיקה האישית נספרים לפי עונה. מנוע ההגרלה ומודל התחזית ממשיכים ללמוד מכל העונות. */
  function currentSeason(s) { return s.evenings.reduce(function (m, e) { return Math.max(m, e.season || 0); }, 0) + 1; }
  // n: מספר עונה, 'all' לכל העונות, או ריק לעונה הנוכחית
  function seasonView(s, n) { var cur = currentSeason(s); return n === 'all' ? s : Object.assign({}, s, { evenings: s.evenings.filter(function (e) { return (e.season || cur) === (n || cur); }) }); }
  function hasResults(ev) { return (ev.teams || []).some(function (t) { return t.wins || t.losses || t.draws; }) || Object.keys(ev.stats || {}).some(function (p) { return ev.stats[p].goals || ev.stats[p].assists; }) || (ev.matches || []).some(function (g) { return g.ga != null; }); }
  function startSeason(db) {
    var cur = currentSeason(db), mine = db.evenings.filter(function (e) { return !e.season; }), done = mine.filter(function (e) { return e.status === 'played'; });
    if (!done.length) throw E(409, 'אין ערב שהסתיים בעונה הנוכחית, ולכן אין מה להעביר לארכיון');
    var open = mine.filter(function (e) { return e.status !== 'played' && hasResults(e); })[0];
    if (open) throw E(409, 'בערב ' + open.date.split('-').reverse().join('.') + ' נרשמו תוצאות והוא עדיין פתוח. יש לסיים אותו לפני פתיחת עונה חדשה');
    done.forEach(function (e) { e.season = cur; });
  }
  function undoSeason(db) {
    var last = currentSeason(db) - 1; if (!last) throw E(409, 'אין עונה קודמת לחזור אליה');
    if (db.evenings.some(function (e) { return !e.season && e.status === 'played'; })) throw E(409, 'כבר הסתיים ערב בעונה החדשה, ולכן אי אפשר לבטל את המעבר');
    db.evenings.forEach(function (e) { if (e.season === last) delete e.season; });
  }

  /* ---------- סטטיסטיקה מצטברת ---------- */
  function computeStats(s) {
    var P = {};
    s.players.forEach(function (p) { P[p.id] = { pid: p.id, name: p.name, nights: 0, goals: 0, assists: 0, wins: 0, mGames: 0, mWins: 0, losses: 0, draws: 0, mNights: 0, mvpTitles: 0, mvpVotes: 0, history: [] }; });
    var played = s.evenings.filter(function (e) { return e.status === 'played'; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var pairs = {};
    played.forEach(function (ev) {
      (ev.teams || []).forEach(function (t) {
        var known = t.losses != null && t.draws != null;
        t.pids.forEach(function (id) {
          var r = P[id]; if (!r) return;
          var st = (ev.stats && ev.stats[id]) || {}, g = st.goals || 0, a = st.assists || 0;
          r.nights++; r.goals += g; r.assists += a; r.wins += t.wins || 0;
          if (known) { r.mNights++; r.mWins += t.wins || 0; r.losses += t.losses; r.draws += t.draws; r.mGames += (t.wins || 0) + t.losses + t.draws; }
          if (ev.defTrack) { r.def = r.def || { nights: 0, steals: 0, stops: 0, saves: 0 }; r.def.nights++; DEF.forEach(function (f) { r.def[f] += st[f] || 0; }); }
          r.history.push({ ev: ev.id, date: ev.date, color: t.color, g: g, a: a, wins: t.wins || 0, losses: t.losses, draws: t.draws });
        });
        for (var i = 0; i < t.pids.length; i++) for (var j = i + 1; j < t.pids.length; j++) {
          var k = [t.pids[i], t.pids[j]].sort().join('|');
          var o = pairs[k] || (pairs[k] = { a: t.pids[i], b: t.pids[j], nights: 0, wins: 0, mGames: 0, mWins: 0 });
          o.nights++; o.wins += t.wins || 0;
          if (known) { o.mGames += (t.wins || 0) + t.losses + t.draws; o.mWins += t.wins || 0; }
        }
      });
      var c = ev.mvpCounts || tally(ev.mvp), max = 0;
      Object.keys(c).forEach(function (id) { if (P[id]) P[id].mvpVotes += c[id]; max = Math.max(max, c[id]); });
      if (max > 0) Object.keys(c).forEach(function (id) { if (c[id] === max && P[id]) P[id].mvpTitles++; });
    });
    Object.keys(P).forEach(function (id) {
      var r = P[id];
      r.involvement = r.goals + r.assists;
      r.avgGoals = r.nights ? r.goals / r.nights : null;
      r.avgAssists = r.nights ? r.assists / r.nights : null;
      r.successPct = r.mGames >= 5 ? Math.round(100 * r.mWins / r.mGames) : null; // רק כשיש מספיק נתונים שנמדדו
      r.trends = trendsFor(s, r); r.form = formFor(s, r);
    });
    return { players: P, pairs: Object.keys(pairs).map(function (k) { return pairs[k]; }) };
  }

  function avgOf(x) { return x.reduce(function (a, b) { return a + b; }, 0) / x.length; }
  function seriesTrend(arr, thr) { if (arr.length < 4) return null; var d = avgOf(arr.slice(-2)) - avgOf(arr.slice(0, -2)); return d >= thr ? 'up' : d <= -thr ? 'down' : 'flat'; }
  function ratingTrend(s, pid, keys) {
    var hs = (s.ratingHistory || []).filter(function (h) { return h.pid === pid; }).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
    if (hs.length < 2) return null;
    var av = function (r) { var v = keys.map(function (k) { return r[k]; }).filter(function (x) { return x != null; }); return v.length ? avgOf(v) : null; }, a1 = av(hs[hs.length - 1].after), a0 = av(hs[hs.length - 2].after); if (a1 == null || a0 == null) return null; var d = a1 - a0;
    return d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'flat';
  }
  // מדד כושר משחק עדכני: 3 הערבים האחרונים מול הממוצע האישי הקודם. 50 = כרגיל. רק מ-4 ערבי נתונים. שחקן הגנתי נמדד לפי ניצחונות קבוצה בלבד
  function formFor(s, r) {
    if (r.history.length < 4) return { state: null, idx: null, n: r.history.length };
    var off = (s.official || {})[r.pid], def = !!off && off.defense != null && off.attack != null && off.defense >= 4 && off.defense > off.attack;
    var ser = r.history.map(function (x) { return (def ? 0 : x.g + 0.7 * x.a) + 0.5 * x.wins; });
    var d = avgOf(ser.slice(-3)) - avgOf(ser.slice(0, -3));
    return { state: d >= 0.5 ? 'up' : d <= -0.5 ? 'down' : 'flat', idx: Math.max(0, Math.min(100, Math.round(50 + 25 * d))), n: r.history.length, basis: def ? 'wins' : 'all' };
  }
  // שבע מגמות נפרדות. null = אין מספיק מידע. 'na' = לא רלוונטי לשחקן הגנתי (אין להציג כירידה)
  function trendsFor(s, r) {
    var off = (s.official || {})[r.pid], def = !!off && off.defense != null && off.attack != null && off.defense >= 4 && off.defense > off.attack;
    var goals = seriesTrend(r.history.map(function (x) { return x.g; }), 0.5), assists = seriesTrend(r.history.map(function (x) { return x.a; }), 0.5);
    if (def && goals === 'down') goals = 'na'; if (def && assists === 'down') assists = 'na';
    return { goals: goals, assists: assists, overall: ratingTrend(s, r.pid, MKEYS), defense: ratingTrend(s, r.pid, ['defense']), teamplay: ratingTrend(s, r.pid, ['passing']), fitness: ratingTrend(s, r.pid, ['fitness']), wins: seriesTrend(r.history.map(function (x) { return x.wins; }), 1) };
  }

  /* ---------- מנוע הצלחה והתאמה: המודול העצמאי Performance (src/domain/performance). קריאה בלבד, אינו משנה דירוגים ---------- */
  var perfCache = { db: null, rev: -1, key: '', an: null, ev: null };
  function perfParams(db) { return Perf.params(db.settings && db.settings.perf); }
  function perfInput(db) { return { players: db.players, official: db.official, evenings: db.evenings, params: db.settings && db.settings.perf }; }
  function perfOf(db, withEval) { // מטמון לפי גרסת הנתונים והפרמטרים: החישוב רץ פעם אחת לכל שינוי
    var key = JSON.stringify(db.settings && db.settings.perf || null);
    if (perfCache.db !== db || perfCache.rev !== db.rev || perfCache.key !== key) perfCache = { db: db, rev: db.rev, key: key, an: Perf.analyze(perfInput(db)), ev: null, season: null };
    if (withEval && !perfCache.ev) perfCache.ev = Perf.evaluate(perfInput(db));
    return withEval ? { an: perfCache.an, ev: perfCache.ev } : perfCache.an;
  }
  function perfPublic(db, who) {
    var an = perfOf(db), admin = who.role === 'admin', pl = {}, cur = an;
    if (currentSeason(db) > 1) cur = perfCache.season || (perfCache.season = Perf.analyze(perfInput(seasonView(db)))); // המדדים האישיים לפי העונה הנוכחית. ההשפעה, השילובים והתחזית מכל העונות
    Object.keys(an.players).forEach(function (id) {
      var r = an.players[id], q = cur.players[id], mine = admin || who.pid === id, o = { pid: id, nights: q.nights, measured: q.measured, winPct: q.winPct, lossPct: q.lossPct, drawPct: q.drawPct, winsPerNight: q.winsPerNight, teamPerformance: q.teamPerformance, trend: q.trend, bestPartners: r.bestPartners };
      if (mine) { o.impact = r.impact; o.series = r.series; o.formPts = r.formPts; } // השפעה אישית מוצגת למנהל ולשחקן עצמו בלבד
      pl[id] = o;
    });
    var out = { version: an.version, params: { tau: an.params.tau, nu: an.params.nu }, min: an.min, meta: an.meta, drawModel: an.drawModel, formula: an.formula, players: pl, text: Perf.INSUFFICIENT };
    if (admin) { var cp = Comp().compute({ players: db.players, official: effRatings(db), evenings: db.evenings, stats: computeStats(db).players, perf: an.players }); Object.keys(cp).forEach(function (id) { if (pl[id]) pl[id].computed = cp[id]; }); out.chem = Perf.chemistryForDraw(an); out.pairs = an.pairs.filter(function (q) { return q.score != null; }).slice(0, 40).concat(an.pairs.filter(function (q) { return q.score == null; }).slice(0, 20)); }
    return out;
  }
  // תחזית להרכבים נתונים (רשימת רשימות של שחקנים). כשל בחישוב אינו חוסם הגרלה
  function perfPredict(db, teams) {
    var an = perfOf(db), ctx = Perf.contextFrom(an, db.official); ctx.nEvenings = an.meta.evenings; ctx.at = now();
    return Perf.predict(teams, ctx);
  }

  /* ---------- למידת יכולות (src/domain/learning/skills.js): דירוג מחושב לכל מדד, לצד הדירוג הרשמי ---------- */
  var learnCache = { db: null, rev: -1, v: null };
  function learnOf(db) { // מחושב מחדש אחרי כל שינוי בנתונים (גם תיקון היסטורי), ופעם אחת בלבד לכל גרסה
    if (learnCache.db !== db || learnCache.rev !== db.rev) learnCache = { db: db, rev: db.rev, v: Skl().compute({ players: db.players, official: db.official, evenings: db.evenings, submissions: db.submissions, ratingHistory: db.ratingHistory, perf: perfOf(db).players, dismissed: db.dismissed }) };
    return learnCache.v;
  }
  function learnOn(db) { return !(db.settings && db.settings.learnedDraw === false); }
  // הדירוגים שמנוע האיזון משתמש בהם: הדירוג המחושב, חסום לחצי כוכב מהרשמי. מדד שלא דורג מקבל אומדן זהיר. מגבלות הכוכבים תמיד לפי הרשמי
  function drawRatings(db) {
    var base = effRatings(db); if (!learnOn(db)) return base;
    var L = learnOf(db).players, cap = Skl().P.MAX_ENGINE_SHIFT, R = {};
    Object.keys(base).forEach(function (id) {
      var o = db.official[id], e = {}, m = L[id] && L[id].metrics;
      MKEYS.forEach(function (k) { var c = m && m[k] && o[k] != null ? m[k].computed : null; e[k] = c == null ? null : Math.max(o[k] - cap, Math.min(o[k] + cap, c)); });
      MKEYS.forEach(function (k) { if (e[k] == null) { var f = FALLBACK[k]; e[k] = f && e[f] != null ? e[f] : e.general; } });
      R[id] = e;
    });
    return R;
  }
  // אילו מדדים חסרים לכל שחקן, ומי עדיין נושא את המדד המשולב הישן כמסירות. בסיס למסך השלמת הדירוגים
  function missingRatings(db) {
    var lp = (db.settings && db.settings.legacyPassing) || {};
    return db.players.filter(function (p) { return p.active && db.official[p.id]; }).map(function (p) { var o = db.official[p.id]; return { pid: p.id, missing: MKEYS.filter(function (k) { return o[k] == null; }), legacyPassing: !!lp[p.id], temp: !!p.temp }; }).filter(function (x) { return x.missing.length || x.legacyPassing || x.temp; });
  }
  function learningAdmin(db) {
    var L = learnOf(db), est = {}; db.players.forEach(function (p) { var o = db.official[p.id]; if (o) { var e = MKEYS.filter(function (k) { return o[k] == null; }); if (e.length) est[p.id] = e; } });
    return { version: L.version, on: learnOn(db), unit: L.unit, measuredGames: L.measuredGames, players: L.players, recommendations: L.recommendations, held: L.held || [], missing: missingRatings(db), estimated: est, params: L.params, weights: L.weights, maxShift: Skl().P.MAX_ENGINE_SHIFT, draw: drawRatings(db) };
  }
  // אישור או דחייה של המלצות. הדירוג הרשמי משתנה רק כאן, בחצי כוכב, ורק להמלצה שעדיין בתוקף לפי הנתונים העדכניים
  function decideLearning(db, items) {
    if (!Array.isArray(items) || !items.length || items.length > 200) throw E(400, 'לא נבחרו המלצות');
    var recs = learnOf(db).recommendations, done = [], seen = {};
    items.forEach(function (it) {
      var r = recs.filter(function (x) { return x.key === (it && it.key); })[0];
      if (!r) throw E(409, 'ההמלצה כבר אינה בתוקף. יש לרענן את המסך');
      if (it.action !== 'approve' && it.action !== 'reject') throw E(400, 'פעולה לא תקינה');
      if (seen[r.pid + ':' + r.metric]) throw E(400, 'אותו מדד נבחר פעמיים'); seen[r.pid + ':' + r.metric] = 1;
      done.push({ r: r, action: it.action });
    });
    done.forEach(function (d) {
      var r = d.r;
      if (d.action === 'reject') { if (db.dismissed.indexOf(r.stamp) < 0) db.dismissed.push(r.stamp); return; }
      var before = clone(db.official[r.pid]), after = clone(before); after[r.metric] = r.suggested;
      db.official[r.pid] = after;
      db.ratingHistory.push({ id: 'h' + (++db.seq), pid: r.pid, ts: now(), by: 'מנהל', source: 'המלצת מערכת הלמידה', note: r.reason, before: before, after: clone(after), learning: { metric: r.metric, computed: r.computed, confidence: r.confidence, nights: r.nights, games: r.games, version: Skl().VERSION } });
    });
    return done.length;
  }

  /* ---------- מצטייני המחזור והיכל התהילה (src/domain/awards/awards.js). מחושבים מהנתונים בכל פעם, ולכן תיקון תוצאה מעדכן אותם ואין כפילויות ---------- */
  var awardCache = { db: null, rev: -1, by: {}, hall: null };
  function awardsOf(db, ev) {
    if (awardCache.db !== db || awardCache.rev !== db.rev) awardCache = { db: db, rev: db.rev, by: {}, hall: null };
    if (awardCache.by[ev.id]) return awardCache.by[ev.id];
    var prior = {}; db.evenings.forEach(function (e) { if (e.status !== 'played' || e.date >= ev.date || e.id === ev.id) return; (e.teams || []).forEach(function (t) { t.pids.forEach(function (id) { var s = (e.stats || {})[id] || {}, p = prior[id] || (prior[id] = { nights: 0, tot: 0 }); p.nights++; p.tot += (s.goals || 0) + 0.7 * (s.assists || 0); }); }); });
    Object.keys(prior).forEach(function (id) { prior[id].perNight = prior[id].tot / prior[id].nights; });
    var off = {}; participants(ev).forEach(function (id) { off[id] = (ev.ratingSnapshot && ev.ratingSnapshot[id]) || db.official[id]; });
    return (awardCache.by[ev.id] = Awd().evening({ ev: ev, official: off, prior: prior, expectedShare: ev.prediction && ev.prediction.ok ? ev.prediction.expectedWinShare : null, submissions: db.submissions, votesClosed: !!ev.votesClosed, override: ev.awardOverride || null }));
  }
  function hallOf(db) { // עונה נוכחית, כל עונה קודמת, וכל התקופות. התארים של עונות קודמות נשארים, כי הערבים אינם נמחקים
    if (awardCache.db === db && awardCache.rev === db.rev && awardCache.hall) return awardCache.hall;
    var cur = currentSeason(db), played = db.evenings.filter(function (e) { return e.status === 'played' && e.teams && e.teams.length; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var mk = function (list, label) { return Awd().hall({ evenings: list.map(function (e) { return { ev: e, awards: awardsOf(db, e) }; }), season: label }); }, seasons = {};
    for (var n = 1; n <= cur; n++) seasons[n] = mk(played.filter(function (e) { return (e.season || cur) === n; }), n);
    var h = { current: cur, seasons: seasons, all: mk(played, 'all') }; awardCache.hall = h; return h;
  }
  function awardsView(db, ev, admin) { // לשחקנים: הזוכים, הנימוק ומרכיבי הציון של הזוכה. טבלת כל המועמדים והערכת המנהל נשארות אצל המנהל
    var a = clone(awardsOf(db, ev)); if (admin) return a;
    delete a.table; if (a.awards.mvp && a.awards.mvp.components) a.awards.mvp.components.forEach(function (c) { if (c.id === 'admin') c.why = c.value != null ? 'נכללה' : 'לא נמדד'; });
    return a;
  }

  /* ---------- הצעות לעדכון דירוג: המודול העצמאי Ratings (src/domain/ratings) ---------- */
  function suggestRatings(db) {
    return Rat.recommend({ players: db.players, official: db.official, submissions: db.submissions, peerSubs: latestSubs(db, null, true), stats: computeStats(db), dismissed: db.dismissed });
  }

  /* ---------- הגרלת קבוצות ---------- */
  function violations(R, teams) {
    var out = [];
    teams.forEach(function (t, i) { [5, 4].forEach(function (lv) { var c = t.filter(function (id) { return Eng.levelOf(R[id].general) === lv; }).length; if (c > 1) out.push({ team: i, level: lv, count: c, extra: c - 1 }); }); });
    return out;
  }
  var DRAW_W = { general: 0.25, attack: 0.15, defense: 0.15, fitness: 0.15, passing: 0.10, technique: 0.05, control: 0.05, teamwork: 0.10 };
  // ציון כוח משוקלל מתוך 100: ממוצע משוקלל של ששת המדדים, כשדירוג 5 = 100
  function teamScore(R, ids) { if (!ids.length) return 0; var t = 0; MKEYS.forEach(function (k) { t += DRAW_W[k] * ids.reduce(function (s, id) { return s + R[id][k]; }, 0) / ids.length; }); return t * 20; }
  // X (אופציונלי, משקל נמוך): perf = ציון ביצועים מצטבר לכל שחקן, traits = מאפיינים לכל שחקן. רק מאזנים בין קבוצות, לא משנים דירוגים
  function evalTeams(R, teams, X) {
    var Wt = DRAW_W, cost = 0;
    var sc = teams.map(function (t) { return teamScore(R, t) / 20; }); cost += 0.5 * Math.pow(Math.max.apply(0, sc) - Math.min.apply(0, sc), 2); // צמצום הפער הכולל
    if (X && X.perf) {
      var pv = teams.map(function (t) { return t.length ? t.reduce(function (s, id) { return s + (X.perf[id] == null ? 3 : X.perf[id]); }, 0) / t.length : 3; }), pm = pv.reduce(function (a, b) { return a + b; }, 0) / pv.length;
      cost += 0.05 * pv.reduce(function (s, x) { return s + (x - pm) * (x - pm); }, 0) / pv.length;
    }
    if (X && X.traits) {
      ['def', 'run', 'ball'].forEach(function (f) {
        var cn = teams.map(function (t) { return t.filter(function (id) { return (X.traits[id] || []).indexOf(f) >= 0; }).length; }), cm = cn.reduce(function (a, b) { return a + b; }, 0) / cn.length;
        cost += 0.03 * cn.reduce(function (s, x) { return s + (x - cm) * (x - cm); }, 0) / cn.length;
      });
    }
    MKEYS.forEach(function (k) {
      var av = teams.map(function (t) { return t.length ? t.reduce(function (s, id) { return s + R[id][k]; }, 0) / t.length : 0; });
      var mean = av.reduce(function (a, b) { return a + b; }, 0) / av.length;
      cost += Wt[k] * av.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / av.length;
    });
    var v = violations(R, teams);
    v.forEach(function (x) { cost += 1000 * x.extra; });
    return { cost: cost, viol: v };
  }
  function shuffle(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function globalConflict(R, ids, k) {
    var out = [], n5 = ids.filter(function (id) { return Eng.levelOf(R[id].general) === 5; }).length, n4 = ids.filter(function (id) { return Eng.levelOf(R[id].general) === 4; }).length;
    if (n5 > k) out.push('יש ' + n5 + ' שחקנים בדירוג 5 ורק ' + k + ' קבוצות, ולכן אי אפשר לעמוד במגבלת שחקן אחד בדירוג 5 בכל קבוצה.');
    if (n4 > k) out.push('יש ' + n4 + ' שחקנים בדירוג 4 או 4.5 ורק ' + k + ' קבוצות, ולכן אי אפשר לעמוד במגבלת שחקן אחד בדירוג 4 או 4.5 בכל קבוצה.');
    return out;
  }
  function makeDraw(R, ids, k, rng, X) {
    rng = rng || Math.random;
    var n = ids.length; if (k < 2 || n < k) throw E(400, 'מספר שחקנים או קבוצות לא תקין');
    var base = Math.floor(n / k), extra = n % k, res = [];
    for (var r = 0; r < 40; r++) {
      var order = shuffle(ids, rng), teams = [], pos = 0;
      for (var t = 0; t < k; t++) { var sz = base + (t < extra ? 1 : 0); teams.push(order.slice(pos, pos + sz)); pos += sz; }
      var cur = evalTeams(R, teams, X).cost;
      for (var it = 0; it < 1500; it++) {
        var a = Math.floor(rng() * k), b = Math.floor(rng() * k); if (a === b) continue;
        var i = Math.floor(rng() * teams[a].length), j = Math.floor(rng() * teams[b].length), x = teams[a][i], y = teams[b][j];
        teams[a][i] = y; teams[b][j] = x;
        var c = evalTeams(R, teams, X).cost;
        if (c <= cur) cur = c; else { teams[a][i] = x; teams[b][j] = y; }
      }
      res.push({ teams: teams.map(function (q) { return q.slice(); }), cost: cur });
    }
    res.sort(function (p, q) { return p.cost - q.cost; });
    var best = res[0].cost, pool = res.filter(function (x) { return x.cost <= best * 1.2 + 0.01; });
    var pick = pool[Math.floor(rng() * pool.length)];
    return { teams: shuffle(pick.teams, rng), violations: evalTeams(R, pick.teams, X).viol, conflicts: globalConflict(R, ids, k) };
  }
  // שתיים עד שלוש קבוצות: אדומים, כחולים, ירוקים בלבד (בסדר אקראי, בלתי תלוי בהרכבים). מארבע ומעלה מתווספים הצבעים הנוספים
  function drawColors(k, rng) { var g = rng || Math.random; return shuffle(COLORS.slice(0, 3), g).concat(shuffle(COLORS.slice(3), g)).slice(0, k).map(function (c) { return c.name; }); }

  /* ---------- אימות קובץ גיבוי ---------- */
  function STYLE_LABEL(id) { var d = Eng.STYLE_DEFS.filter(function (x) { return x.id === id; })[0]; return d ? d.label : id; }
  function cleanMeta(m) { m = m || {}; var o = {}; ['method'].forEach(function (k) { if (typeof m[k] === 'string') o[k] = m[k].slice(0, 20); }); ['complete', 'manual'].forEach(function (k) { if (typeof m[k] === 'boolean') o[k] = m[k]; }); ['leaves', 'legal', 'ms', 'estPartitions'].forEach(function (k) { if (typeof m[k] === 'number' && isFinite(m[k])) o[k] = m[k]; }); return o; }
  function validateDb(d) {
    var err = [];
    function bad(m) { if (err.length < 8) err.push(m); }
    function isInt(x) { return typeof x === 'number' && Math.floor(x) === x; }
    function okM(m, part) { return m && typeof m === 'object' && MKEYS.every(function (k) { return (part && k !== 'general' && m[k] === null) || (NEWK.indexOf(k) >= 0 && m[k] == null) || okStar(m[k]); }); }
    if (!d || typeof d !== 'object') return ['הקובץ אינו אובייקט תקין'];
    if (typeof d.adminKey !== 'string' || d.adminKey.length < 10) bad('מפתח מנהל חסר או קצר');
    if (!isInt(d.rev) || !isInt(d.seq)) bad('מונים חסרים');
    ['players', 'evenings', 'ratingHistory', 'submissions', 'dismissed'].forEach(function (k) { if (!Array.isArray(d[k])) bad('חסר מערך ' + k); });
    if (!d.official || typeof d.official !== 'object') bad('חסר official');
    if (d.settings) { try { Eng.normalizeSettings(d.settings); } catch (e) { bad('הגדרות איזון לא תקינות: ' + e.message); } }
    if (err.length) return err;
    var ids = {}, keys = {};
    d.players.forEach(function (p) {
      if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()) return bad('שחקן לא תקין');
      if (ids[p.id]) bad('מזהה שחקן כפול: ' + p.id); ids[p.id] = 1;
      if (typeof p.key !== 'string' || p.key.length < 8 || keys[p.key] || p.key === d.adminKey) bad('מפתח שחקן לא תקין או כפול: ' + p.name); keys[p.key] = 1;
      if (typeof p.active !== 'boolean') bad('סטטוס פעיל חסר: ' + p.name);
      if (p.photo != null && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.photo)) bad('תמונה לא תקינה: ' + p.name);
      if (!okM(d.official[p.id], true)) bad('דירוג רשמי לא תקין: ' + p.name);
    });
    var eids = {};
    d.evenings.forEach(function (e) {
      if (!e || typeof e.id !== 'string' || eids[e.id]) return bad('מזהה ערב לא תקין או כפול');
      eids[e.id] = 1;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) bad('תאריך ערב לא תקין: ' + e.id);
      if (e.status !== 'played' && e.status !== 'upcoming') bad('סטטוס ערב לא תקין: ' + e.id);
      if (e.season !== undefined && !(isInt(e.season) && e.season >= 1)) bad('מספר עונה לא תקין: ' + e.id);
      if (!Array.isArray(e.teams) || !e.attendance || !e.stats || !e.mvp) return bad('מבנה ערב לא תקין: ' + e.id);
      var seenP = {};
      e.teams.forEach(function (t) {
        if (!t || typeof t.color !== 'string' || !Array.isArray(t.pids)) return bad('קבוצה לא תקינה ב-' + e.id);
        if (!isInt(t.wins) || t.wins < 0) bad('ניצחונות לא תקינים ב-' + e.id);
        ['losses', 'draws'].forEach(function (f) { if (t[f] !== null && !(isInt(t[f]) && t[f] >= 0)) bad(f + ' לא תקין ב-' + e.id); });
        if ((t.losses === null) !== (t.draws === null)) bad('הפסדים ותיקו חייבים להיות שניהם נמדדים או שניהם לא נמדדים ב-' + e.id);
        t.pids.forEach(function (x) { if (!ids[x]) bad('שחקן לא קיים בהרכב ' + e.id); if (seenP[x]) bad('שחקן פעמיים בערב ' + e.id); seenP[x] = 1; });
      });
      ['pre', 'post'].forEach(function (t) { var n = e.news && e.news[t]; if (n && (!Array.isArray(n.blocks) || !Array.isArray(n.history) || !Array.isArray(n.seen) || n.blocks.some(function (b) { return !b || typeof b.text !== 'string' || typeof b.id !== 'string'; }))) bad('כתבה לא תקינה ב-' + e.id); });
      Object.keys(e.stats).forEach(function (x) { var v = e.stats[x]; if (!seenP[x]) bad('סטטיסטיקה לשחקן שלא שיחק ב-' + e.id); if (!v || !isInt(v.goals) || !isInt(v.assists) || v.goals < 0 || v.assists < 0) bad('שערים/בישולים לא תקינים ב-' + e.id); });
      Object.keys(e.attendance).forEach(function (x) { if (!ids[x] || (e.attendance[x] !== 'yes' && e.attendance[x] !== 'no')) bad('אישור הגעה לא תקין ב-' + e.id); });
      Object.keys(e.mvp).forEach(function (x) { if (!ids[x] || !ids[e.mvp[x]]) bad('הצבעת מצטיין לא תקינה ב-' + e.id); });
    });
    d.ratingHistory.forEach(function (h) { if (!h || !ids[h.pid] || !okM(h.after, true)) bad('היסטוריית דירוג לא תקינה'); });
    d.submissions.forEach(function (x) { if (!x || !okM(x.metrics) || !ids[x.target] || (x.rater !== 'admin' && !ids[x.rater])) bad('שאלון לא תקין'); });
    return err;
  }


  /* ---------- פרסום מתוזמן של הרכבים ----------
     מצבים: draft (טיוטה, מנהל בלבד), approved (מאושרת, טרם פורסמה), scheduled (מתוזמנת), published (גלויה לכולם), cancelled (מבוטלת).
     ערב בלי ev.pub (נתונים ישנים או ערב שהסתיים) נחשב מפורסם. החשיפה נאכפת בשרת לפי שעון השרת בכל בקשה, ללא תלות במנהל או בשירות חיצוני. */
  var TZ = 'Asia/Jerusalem';
  function ilParts(ms) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)), o = {};
    f.forEach(function (x) { o[x.type] = x.value; }); return o;
  }
  function ilOffsetMs(ms) { var o = ilParts(ms); return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second) - Math.floor(ms / 1000) * 1000; }
  // תאריך ושעה בשעון ישראל (כולל שעון קיץ) ל-UTC. מחזיר null לערך לא תקין או לשעה שאינה קיימת (מעבר שעון)
  function ilToUtc(date, time) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '')), t = /^(\d{2}):(\d{2})$/.exec(String(time || '')); if (!m || !t) return null;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]), u = guess - ilOffsetMs(guess); u = guess - ilOffsetMs(u);
    var o = ilParts(u); if (o.year !== m[1] || o.month !== m[2] || o.day !== m[3] || o.hour !== t[1] || o.minute !== t[2]) return null;
    return u;
  }
  function lineupKey(ev) { return (ev.teams || []).map(function (t) { return t.color + ':' + t.pids.slice().sort().join(','); }).join('|'); }
  function pubLog(ev, action, by, detail) { var p = ev.pub; p.history = p.history || []; p.history.push({ at: now(), action: action, by: by, detail: detail || null }); if (p.history.length > 100) p.history.shift(); }
  function newPub(ev) { var old = ev.pub && ev.pub.history || []; return { state: 'draft', createdAt: now(), history: old.slice(-99) }; }
  function isHidden(ev) { return !!(ev.pub && ev.pub.state !== 'published'); }
  // פרסום אוטומטי: מזהה שמועד הפרסום הגיע ומפרסם בדיוק את ההרכב שאושר. בלי הגרלה חדשה. נקרא בתחילת כל בקשה וגם מטיימר השרת
  function tick(db) {
    var ch = false, t = nowMs();
    db.evenings.forEach(function (ev) {
      var p = ev.pub; if (!p || p.state !== 'scheduled' || !p.publishAt || Date.parse(p.publishAt) > t) return;
      if (!ev.teams || !ev.teams.length || p.approvedKey !== lineupKey(ev)) { p.state = 'draft'; delete p.approvedKey; pubLog(ev, 'blocked', 'server', 'הפרסום נעצר: ההרכב שונה מהמאושר. נדרש אישור מחדש'); }
      else { p.state = 'published'; p.publishedAt = now(); p.publishedBy = 'auto'; pubLog(ev, 'published', 'server', 'פורסם אוטומטית במועד שנקבע'); News().onLineupPublished(napi(), ev, 'auto'); }
      ch = true;
    });
    if (News().tick(napi(), db, t)) ch = true;
    if (ch) db.rev++;
    return ch;
  }

  /* ---------- מצב ציבורי לפי הרשאה ---------- */
  function publicState(db, who) {
    var admin = who.role === 'admin', viewer = who.role === 'viewer', st0 = db.settings || {}, nums = admin || (!viewer && !st0.hideRatings); // nums: האם דירוגים מספריים של כולם יוצאים מהשרת
    var recent = db.evenings.filter(function (e) { return e.news; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 3).map(function (e) { return e.id; });
    var own = function (o) { var r = {}; if (who.pid && o[who.pid]) r[who.pid] = o[who.pid]; return r; };
    var s = {
      rev: db.rev, serverNow: nowMs(), me: { role: who.role, pid: who.pid || null },
      players: db.players.map(function (p) { var o = { id: p.id, name: p.name, active: p.active, traits: viewer ? '' : p.traits }; if (p.photo) o.photoV = p.photoV || 1; if (admin) { o.key = p.key; o.profile = p.profile || null; o.temp = !!p.temp; o.auto = Pers().traits(p, db.official[p.id]); } else if (p.profile) o.profile = Pers().publicProfile(p, null); return o; }),
      official: nums ? db.official : own(db.official),
      settings: Object.assign(Eng.normalizeSettings(db.settings), { hideRatings: !!st0.hideRatings }, admin ? { viewKey: st0.viewKey || null } : {}),
      ratingHistory: nums ? db.ratingHistory : db.ratingHistory.filter(function (h) { return h.pid === who.pid; }),
      evenings: db.evenings.map(function (e) {
        var o = Object.assign({}, e); delete o.log; delete o.base; delete o.news; delete o.reqs; o = clone(o); o.mvpCounts = tally(e.mvp); delete o.mvp; if (!admin) delete o.prediction;
        if (!nums) { delete o.ratingSnapshot; delete o.ratingSnapshotSource; }
        var nw = News().view(napi(), e, admin, recent.indexOf(e.id) >= 0); if (nw) o.news = nw;
        if (!admin) { // חשיפה לפי מצב הפרסום. הרכב שטרם פורסם אינו יוצא מהשרת בשום תשובה
          var pb = e.pub; delete o.pub;
          if (pb && pb.state === 'published') o.pub = { state: 'published', publishedAt: pb.publishedAt, updatedAt: pb.updatedAt || null, updates: (pb.updates || []).slice(-5) };
          else if (pb && pb.state === 'scheduled') o.pub = { state: 'scheduled', publishAt: pb.publishAt };
          if (pb && pb.state !== 'published') { o.teams = []; ['draw', 'ratingSnapshot', 'ratingSnapshotSource', 'exceptions', 'lineupHistory', 'matches'].forEach(function (k) { delete o[k]; }); o.stats = {}; o.mvpCounts = {}; }
        }
        if (!admin) delete o.learnedSnapshot; // הדירוג המחושב ששימש לאיזון נשאר אצל המנהל
        if (e.status === 'played' && o.teams && o.teams.length) o.awards = awardsView(db, e, admin);
        if (admin) { o.mvp = e.mvp; var last = null; for (var i = e.log.length - 1; i >= 0; i--) if (!e.log[i].undone) { last = e.log[i]; break; } o.lastAction = last; o.events = e.log.filter(function (a) { return LIVE[a.kind]; }).slice(-80); o.lineupHistory = e.lineupHistory || []; }
        else if (who.pid) o.myVote = e.mvp[who.pid] || null;
        return o;
      })
    };
    s.perf = perfPublic(db, who); s.hall = hallOf(db);
    if (admin) { s.submissions = db.submissions; s.suggestions = suggestRatings(db); s.learning = learningAdmin(db); s.settings.learnedDraw = learnOn(db); }
    else if (who.pid) s.mySubmissions = latestSubs(db, function (x) { return x.rater === who.pid; });
    return s;
  }

  /* ---------- נתיבי API ---------- */
  function handleCore(db, method, url, key, body) {
    try {
      var who = auth(db, key), path = url.split('?')[0], m; body = body || {};
      if (!who) throw E(401, 'הקישור אינו מזוהה, בוטל, או שהשחקן אינו פעיל');
      var admin = who.role === 'admin';
      if (who.role === 'viewer' && method !== 'GET') throw E(403, 'קישור צפייה בלבד');
      function needAdmin() { if (!admin) throw E(403, 'פעולה למנהל בלבד'); }
      function done() { db.rev++; return { status: 200, data: { state: publicState(db, who) }, save: true }; }
      function getEv(id) { var e = db.evenings.find(function (x) { return x.id === id; }); if (!e) throw E(404, 'ערב לא נמצא'); return e; }
      function getPl(id) { var p = db.players.find(function (x) { return x.id === id; }); if (!p) throw E(404, 'שחקן לא נמצא'); return p; }

      if (method === 'GET' && path === '/api/state') return { status: 200, data: publicState(db, who) };
      if (method === 'GET' && path === '/api/performance') { needAdmin(); var pe = perfOf(db, true), an0 = Object.assign({}, pe.an); return { status: 200, data: { analysis: an0, evaluation: pe.ev } }; }
      if (method === 'POST' && path === '/api/predict') { // תחזית להרכבים: teams = רשימת רשימות של שחקנים, או evening = מזהה ערב עם הרכבים
        needAdmin(); var tms = body.teams;
        if (!tms && body.evening) { var pev = getEv(String(body.evening)); tms = (pev.teams || []).map(function (t) { return t.pids; }); }
        if (!Array.isArray(tms) || tms.length < 2 || tms.length > 6 || tms.some(function (t) { return !Array.isArray(t) || !t.length; })) throw E(400, 'יש לשלוח לפחות שני הרכבים');
        var seenQ = {}; tms.forEach(function (t) { t.forEach(function (x) { getPl(x); if (!db.official[x]) throw E(400, 'לשחקן אין דירוג'); if (seenQ[x]) throw E(400, 'שחקן מופיע פעמיים'); seenQ[x] = 1; }); });
        return { status: 200, data: { prediction: perfPredict(db, tms) } };
      }
      if (method === 'POST' && path === '/api/performance/calibrate') { // כיול τ/ν של מודל התחזית. מוחל רק בפעולה מפורשת של המנהל (apply:true). אינו נוגע בדירוגים
        needAdmin(); var pe2 = perfOf(db, true);
        if (!body.apply) return { status: 200, data: { evaluation: pe2.ev, params: pe2.an.params } };
        var np = { tau: body.tau != null ? Number(body.tau) : (pe2.ev && pe2.ev.suggestedTau), nu: body.nu != null ? Number(body.nu) : undefined };
        if (np.tau == null) throw E(409, 'אין הצעת כיול זמינה. יש לציין τ במפורש או להמתין לנתונים.');
        var verrs = Perf.validateParams(np); if (verrs.length) throw E(400, verrs.join('; '));
        var cur = db.settings.perf || {}; db.settings.perf = { tau: np.tau, nu: np.nu != null ? np.nu : cur.nu, appliedAt: now() }; if (db.settings.perf.nu == null) delete db.settings.perf.nu;
        db.rev++; return { status: 200, data: { state: publicState(db, who) }, save: true };
      }
      if (method === 'GET' && path === '/api/photos') { var ph = {}; db.players.forEach(function (p) { if (p.photo) ph[p.id] = p.photo; }); return { status: 200, data: { photos: ph } }; }
      if (method === 'POST' && path === '/api/view-link') { // קישור צפייה בלבד: יצירה, החלפה וביטול
        needAdmin(); db.settings = db.settings || Eng.defaultSettings(); if (body.action === 'create') db.settings.viewKey = 'v' + randKey(15);
        else if (body.action === 'set') { // קוד כניסה לכולם שהמנהל בוחר. אותיות באנגלית וספרות בלבד, כי הקוד נשלח בכותרת HTTP
          var vc = String(body.code == null ? '' : body.code).trim().toLowerCase();
          if (!/^[a-z0-9]{4,30}$/.test(vc)) throw E(400, 'הקוד צריך להיות 4 עד 30 תווים: אותיות באנגלית וספרות בלבד');
          if (vc === String(db.adminKey).toLowerCase() || db.players.some(function (p) { return String(p.key).toLowerCase() === vc; })) throw E(400, 'הקוד הזה כבר בשימוש. יש לבחור קוד אחר');
          db.settings.viewKey = vc;
        } else if (body.action === 'revoke') delete db.settings.viewKey; else throw E(400, 'פעולה לא מוכרת'); return done();
      }
      if (method === 'POST' && path === '/api/privacy') { needAdmin(); db.settings = db.settings || Eng.defaultSettings(); if (body.hideRatings) db.settings.hideRatings = true; else delete db.settings.hideRatings; return done(); }
      if (method === 'GET' && path === '/api/backup') { needAdmin(); return { status: 200, data: db }; }
      if (method === 'POST' && path === '/api/restore') {
        needAdmin(); var d = body.db; if (d && typeof d === 'object' && d.official && typeof d.official === 'object' && Array.isArray(d.evenings)) upgradeDb(d); // גיבוי ישן של שישה מדדים משודרג לפני הבדיקה, בלי לשנות אף דירוג
        var verr = validateDb(d);
        if (verr.length) throw E(400, 'קובץ גיבוי לא תקין: ' + verr.join('; '));
        Object.keys(db).forEach(function (k) { delete db[k]; }); Object.assign(db, d); db.rev = (d.rev || 0) + 1;
        return { status: 200, data: { state: publicState(db, who) }, save: true };
      }
      if (method === 'POST' && path === '/api/season') { // start: העונה הנוכחית עוברת לארכיון והספירה מתחילה מאפס. undo: ביטול המעבר, כל עוד לא הסתיים ערב בעונה החדשה
        needAdmin();
        if (body.action === 'start') startSeason(db); else if (body.action === 'undo') undoSeason(db); else throw E(400, 'פעולה לא מוכרת');
        return done();
      }
      if (method === 'POST' && path === '/api/evenings') {
        needAdmin();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || '')) throw E(400, 'תאריך לא תקין');
        var id = 'e-' + body.date.replace(/-/g, ''), n = 1; while (db.evenings.some(function (e) { return e.id === id; })) id = 'e-' + body.date.replace(/-/g, '') + '-' + (++n);
        db.evenings.push({ id: id, date: body.date, time: String(body.time || ''), place: String(body.place || ''), note: String(body.note || ''), status: 'upcoming', attendance: {}, teams: [], stats: {}, log: [], mvp: {}, created: now() });
        return done();
      }
      if ((m = path.match(/^\/api\/evenings\/([^/]+)\/(events|recompute)(?:\/(\d+)(?:\/(undo|redo|correct))?)?$/))) { // יומן האירועים: בדיקה, ביטול, שחזור ותיקון של כל אירוע
        needAdmin(); var evx = getEv(decodeURIComponent(m[1]));
        if (m[2] === 'events' && method === 'GET' && !m[3]) return { status: 200, data: { events: evx.log.filter(function (a) { return LIVE[a.kind] || a.kind === 'sub'; }), lineupHistory: evx.lineupHistory || [] } };
        if (m[2] === 'recompute' && method === 'POST') { // בדיקת עקביות: האם התצוגה השמורה שווה לבסיס + אירועים. fix=true מתקן
          var ld = liveDiff(evx); if (body.fix && !ld.computed.negative.length) { applyLive(evx, ld.computed); return { status: 200, data: { consistent: ld.diffs.length === 0, fixed: ld.diffs.length, diffs: ld.diffs, state: publicState(db, who) }, save: !!ld.diffs.length && (db.rev++, true) }; }
          return { status: 200, data: { consistent: ld.diffs.length === 0, diffs: ld.diffs, negative: ld.computed.negative } };
        }
        if (method === 'POST' && m[3] && m[4]) {
          if (dup(evx, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          var tg = evx.log.filter(function (a) { return String(a.id) === m[3] && LIVE[a.kind]; })[0]; if (!tg) throw E(404, 'אירוע לא קיים');
          ensureBase(evx);
          if (m[4] === 'undo' || m[4] === 'redo') {
            var want = m[4] === 'undo'; if (tg.undone === want) throw E(409, want ? 'האירוע כבר בוטל' : 'האירוע כבר פעיל');
            tg.undone = want; var c2 = computeLive(evx); if (c2.negative.length) { tg.undone = !want; throw E(409, 'הפעולה יוצרת ערך שלילי. יש לבטל קודם את האירועים שנרשמו אחריו.'); }
            applyLive(evx, c2); mark(evx, body.reqId); return done();
          }
          if (tg.kind !== 'stat') throw E(400, 'ניתן לתקן רק שער או בישול'); // תיקון = ביטול האירוע המקורי ויצירת אירוע חדש לשחקן הנכון. הקשר נשמר ב-correctedFrom
          if (tg.undone) throw E(409, 'האירוע בוטל, אי אפשר לתקן אותו'); if (participants(evx).indexOf(body.pid) < 0) throw E(400, 'השחקן לא משתתף בערב'); if (body.pid === tg.pid) throw E(400, 'אותו שחקן');
          tg.undone = true; tg.correctedBy = null;
          var ne = addEvent(db, evx, { kind: 'stat', pid: body.pid, field: tg.field, prev: 0, next: 0, delta: evDelta(tg), correctedFrom: tg.id, reqId: body.reqId ? String(body.reqId).slice(0, 40) : undefined }); tg.correctedBy = ne.id;
          var c3 = computeLive(evx); if (c3.negative.length) { tg.undone = false; evx.log.pop(); db.seq--; throw E(409, 'התיקון יוצר ערך שלילי'); }
          ne.prev = (c3.stats[body.pid][tg.field] - evDelta(tg)); ne.next = c3.stats[body.pid][tg.field]; applyLive(evx, c3); mark(evx, body.reqId); return done();
        }
        throw E(404, 'נתיב לא קיים');
      }
      if ((m = path.match(/^\/api\/evenings\/([^/]+)(\/[a-z]+)?$/))) {
        var ev = getEv(decodeURIComponent(m[1])), sub = m[2] || '';
        if (sub === '/news' && method === 'GET') return { status: 200, data: { news: News().view(napi(), ev, admin, true) || {} } };
        if (sub === '/news' && method === 'POST') { needAdmin(); News().act(napi(), db, ev, body); return done(); }
        if (method === 'PUT' && !sub) { needAdmin(); ['date', 'time', 'place', 'note'].forEach(function (f) { if (body[f] != null) ev[f] = String(body[f]); }); return done(); }
        if (method === 'POST' && sub === '/rsvp') {
          var who2 = admin ? (body.pid || null) : who.pid; if (!who2) throw E(400, 'חסר שחקן'); getPl(who2);
          if (!admin && ev.status === 'played') throw E(400, 'הערב כבר הסתיים');
          if (body.status === 'clear') delete ev.attendance[who2]; else if (body.status === 'yes' || body.status === 'no') ev.attendance[who2] = body.status; else throw E(400, 'סטטוס לא תקין');
          return done();
        }
        if (method === 'POST' && sub === '/teams') {
          needAdmin();
          var teams = body.teams; if (!Array.isArray(teams) || teams.length < 2 || teams.length > 6) throw E(400, 'מספר קבוצות לא תקין');
          var seenP = {}; teams.forEach(function (t) { if (!t.color || !Array.isArray(t.pids)) throw E(400, 'קבוצה לא תקינה'); t.pids.forEach(function (x) { getPl(x); if (!db.official[x]) throw E(400, 'לשחקן אין דירוג'); if (seenP[x]) throw E(400, 'שחקן מופיע פעמיים'); seenP[x] = 1; }); });
          if (ev.status !== 'upcoming') throw E(409, 'הערב כבר הסתיים. אי אפשר להחליף הרכבים, כדי לא למחוק תוצאות היסטוריות.');
          // תיקון הרכב שכבר פורסם (ביטולים של הרגע האחרון): רק באישור מפורש של המנהל, וההרכב נשאר מפורסם
          var fixPub = !!(ev.pub && ev.pub.state === 'published');
          if (fixPub && body.keepPublished !== true) throw E(409, 'ההרכבים כבר פורסמו לשחקנים. לתיקון יש לפתוח את ההרכב המפורסם לשינוי ולאשר שהשינוי יוצג לשחקנים מיד.');
          var wasIn = participants(ev);
          var hasRes = ev.teams.some(function (t) { return (t.wins || 0) + (t.losses || 0) + (t.draws || 0) > 0; }) || Object.keys(ev.stats).some(function (x) { return ev.stats[x].goals || ev.stats[x].assists; });
          if (hasRes) throw E(409, 'כבר נרשמו תוצאות בערב הזה. אי אפשר להחליף הרכבים ולמחוק אותן.');
          // אכיפת מגבלות גם בשרת: חריגה נשמרת רק באישור מפורש של המנהל, לכל חריגה בנפרד
          var viol = violations(db.official, teams.map(function (t) { return t.pids; })), appr = Array.isArray(body.approvedExceptions) ? body.approvedExceptions : [];
          var codes = viol.map(function (v) { return teams[v.team].color + ':' + v.level; });
          var missing = viol.filter(function (v, i) { return appr.indexOf(codes[i]) < 0; });
          // מגבלות נוספות בשרת: גודל קבוצות והעדפות סגנון שהוגדרו כקשיחות
          var effR = drawRatings(db), trs = {}; db.players.forEach(function (p) { trs[p.id] = p.traits; }); // האיזון מחושב מהדירוג הלומד (חסום), והמגבלות מהרשמי
          var ctxS = Eng.buildCtx({ ids: Object.keys(seenP), ratings: effR, official: db.official, traits: trs, settings: db.settings, k: teams.length }), evS = Eng.evaluate(ctxS, teams.map(function (t) { return t.pids; }));
          var extra = []; if (evS.sizeViol) extra.push('size'); Object.keys(evS.pen).forEach(function (sid) { var df = ctxS.styles.filter(function (z) { return z.id === sid; })[0]; if (df && df.mode === 'hard' && evS.pen[sid] > 0) extra.push('style:' + sid); });
          var missX = extra.filter(function (c) { return appr.indexOf(c) < 0; });
          if (missing.length || missX.length) throw E(422, 'ההרכב חורג מהמגבלות ודורש אישור מנהל מפורש: ' + missing.map(function (v) { return 'בקבוצה ' + teams[v.team].color + ' יש ' + v.count + ' שחקנים בדירוג ' + v.level; }).concat(missX.map(function (c) { return c === 'size' ? 'פער גדול מדי בגודל הקבוצות' : 'העדפה קשיחה לא מתקיימת: ' + (STYLE_LABEL(c.slice(6))); })).join('; '));
          codes = codes.concat(extra);
          ev.teams = teams.map(function (t) { return { color: t.color, pids: t.pids.slice(), wins: 0, losses: null, draws: null }; });
          ev.exceptions = codes.map(function (c) { return { code: c, approvedAt: now() }; });
          ev.draw = { savedAt: now(), strength: evS.scores.map(function (x) { return Math.round(x * 100) / 100; }), gap: Math.round(evS.gapPts * 100) / 100, k: teams.length, meta: cleanMeta(body.meta), algo: Eng.VERSION, learned: learnOn(db) ? Skl().VERSION : 0, settings: { weights: ctxS.st.weights, metricCap: ctxS.st.metricCap, flex: ctxS.st.flex, styles: ctxS.styles.map(function (z) { return { id: z.id, mode: z.mode, weight: z.weight }; }) }, over: evS.over };
          ev.ratingSnapshot = {}; teams.forEach(function (t) { t.pids.forEach(function (x) { ev.ratingSnapshot[x] = snap(db.official[x]); }); }); delete ev.ratingSnapshotSource; // דירוגים כפי שהיו בעת ההגרלה
          ev.learnedSnapshot = {}; teams.forEach(function (t) { t.pids.forEach(function (x) { ev.learnedSnapshot[x] = effR[x]; }); }); // הערכים ששימשו לאיזון בפועל, כדי שחישוב חוזר של ערב היסטורי לא ישתנה
          ev.stats = {}; ev.log = []; ev.mvp = {}; delete ev.base; lineupLog(ev, fixPub ? 'edit' : 'draw', { gap: ev.draw.gap });
          try { ev.prediction = perfPredict(db, teams.map(function (t) { return t.pids; })); } catch (e) { delete ev.prediction; } // תיעוד התחזית כפי שהוצגה בעת ההגרלה
          Object.keys(seenP).forEach(function (x) { ev.attendance[x] = 'yes'; });
          if (fixPub) { // ההרכב נשאר מפורסם, השחקנים רואים מי ירד ומי נוסף, ומי שירד מסומן כלא מגיע
            var removed = wasIn.filter(function (x) { return !seenP[x]; }), added = Object.keys(seenP).filter(function (x) { return wasIn.indexOf(x) < 0; }), pf = ev.pub;
            removed.forEach(function (x) { ev.attendance[x] = 'no'; });
            ev.draw.changed = now(); pf.updatedAt = now(); pf.updates = (pf.updates || []).concat([{ at: pf.updatedAt, edit: true, removed: removed, added: added }]).slice(-20);
            pubLog(ev, 'updated', 'admin', { removed: removed, added: added, players: Object.keys(seenP).length }); News().onSubstitute(napi(), db, ev);
            return done();
          }
          ev.pub = newPub(ev); pubLog(ev, 'saved', 'admin', { gap: ev.draw.gap, k: ev.draw.k, players: Object.keys(seenP).length }); // נשמר כטיוטה: גלוי למנהל בלבד עד אישור ופרסום
          News().onDraw(napi(), db, ev);
          return done();
        }
        if (method === 'POST' && sub === '/publication') { // מחזור החיים של פרסום ההרכב: אישור, תזמון, שינוי מועד, פרסום מיידי, ביטול
          needAdmin(); var pb = ev.pub; if (!pb || !ev.teams.length) throw E(409, 'אין הרכב שמור לערב הזה');
          var act = String(body.action || ''), st = pb.state;
          if (act === 'approve') {
            if (st !== 'draft') throw E(409, 'ניתן לאשר רק הרכב במצב טיוטה');
            pb.state = 'approved'; pb.approvedAt = now(); pb.approvedKey = lineupKey(ev); pubLog(ev, 'approved', 'admin'); if (body.news && ev.news && ev.news.pre && ev.news.pre.state === 'draft') News().act(napi(), db, ev, { type: 'pre', action: 'approve' }); return done();
          }
          if (act === 'schedule') {
            if (st !== 'approved' && st !== 'scheduled') throw E(409, 'יש לאשר את ההרכב סופית לפני קביעת מועד פרסום');
            var ms = ilToUtc(body.date, body.time); if (ms == null) throw E(400, 'תאריך או שעה לא תקינים');
            if (ms <= nowMs() + 30000) throw E(400, 'מועד הפרסום חייב להיות בעתיד');
            if (ms > nowMs() + 366 * 86400000) throw E(400, 'מועד הפרסום רחוק מדי');
            var was = st === 'scheduled' ? pb.publishAt : null;
            pb.publishAt = new Date(ms).toISOString(); pb.publishAtLocal = { date: body.date, time: body.time }; pb.state = 'scheduled';
            pubLog(ev, was ? 'rescheduled' : 'scheduled', 'admin', { publishAt: pb.publishAt, was: was }); return done();
          }
          if (act === 'unschedule') { if (st !== 'scheduled') throw E(409, 'אין פרסום מתוזמן'); pb.state = 'approved'; pubLog(ev, 'unscheduled', 'admin', { was: pb.publishAt }); return done(); }
          if (act === 'publish_now') {
            if (st !== 'approved' && st !== 'scheduled') throw E(409, 'יש לאשר את ההרכב סופית לפני הפרסום');
            if (pb.approvedKey !== lineupKey(ev)) throw E(409, 'ההרכב שונה אחרי האישור. יש לאשר מחדש');
            pb.state = 'published'; pb.publishedAt = now(); pb.publishedBy = 'admin'; pubLog(ev, 'published', 'admin', 'פרסום מיידי'); News().onLineupPublished(napi(), ev, 'admin'); return done();
          }
          if (act === 'cancel') { if (st === 'cancelled') throw E(409, 'ההגרלה כבר מבוטלת'); pb.state = 'cancelled'; pb.cancelledAt = now(); pubLog(ev, 'cancelled', 'admin', st === 'published' ? 'הפרסום בוטל וההרכב הוסתר מהשחקנים' : null); News().onLineupHidden(napi(), ev); return done(); }
          throw E(400, 'פעולה לא מוכרת');
        }
        if (method === 'POST' && sub === '/substitute') { // החלפת שחקן בהרכב שמור (ביטול השתתפות): שומר על שאר ההרכב, התוצאות וההיסטוריה
          needAdmin(); if (dup(ev, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          if (!ev.teams.length) throw E(409, 'אין הרכבים בערב הזה');
          var tOut = null; ev.teams.forEach(function (t) { if (t.pids.indexOf(body.out) >= 0) tOut = t; });
          if (!tOut) throw E(400, 'השחקן היוצא אינו בהרכב'); var pin = getPl(body.in); if (!pin.active) throw E(400, 'השחקן הנכנס אינו פעיל');
          if (participants(ev).indexOf(body['in']) >= 0) throw E(400, 'השחקן הנכנס כבר בהרכב');
          if (!db.official[body['in']]) throw E(400, 'לשחקן הנכנס אין דירוג');
          var so = ev.stats[body.out]; if (so && (so.goals || so.assists || DEF.some(function (f) { return so[f]; }))) throw E(409, 'לשחקן היוצא כבר נרשמו נתונים. יש לתקן אותם קודם.');
          if (Object.keys(ev.mvp || {}).length) throw E(409, 'כבר התקבלו הצבעות מצטיין בערב הזה.');
          var oldViol = violations(db.official, ev.teams.map(function (t) { return t.pids; })).map(function (v) { return ev.teams[v.team].color + ':' + v.level; });
          var nv = violations(db.official, ev.teams.map(function (t) { return t.pids.map(function (i) { return i === body.out ? body['in'] : i; }); })).map(function (v) { return ev.teams[v.team].color + ':' + v.level; }), ap = Array.isArray(body.approvedExceptions) ? body.approvedExceptions : [];
          var need = nv.filter(function (c) { return oldViol.indexOf(c) < 0 && ap.indexOf(c) < 0; });
          if (need.length) throw E(422, 'ההחלפה יוצרת חריגה מהמגבלות ודורשת אישור מנהל מפורש: ' + need.join(', ')); // נבדק לפני כל שינוי, ולכן דחייה אינה משאירה עקבות
          tOut.pids[tOut.pids.indexOf(body.out)] = body['in']; delete ev.stats[body.out]; if (ev.base) delete ev.base.stats[body.out]; ev.ratingSnapshot = ev.ratingSnapshot || {}; delete ev.ratingSnapshot[body.out]; ev.ratingSnapshot[body['in']] = snap(db.official[body['in']]); if (ev.learnedSnapshot) { delete ev.learnedSnapshot[body.out]; ev.learnedSnapshot[body['in']] = drawRatings(db)[body['in']]; } ev.ratingSnapshotSource = ev.ratingSnapshotSource || {}; delete ev.ratingSnapshotSource[body.out]; ev.ratingSnapshotSource[body['in']] = 'substitute'; ev.attendance[body['in']] = 'yes';
          ev.exceptions = (ev.exceptions || []).filter(function (x) { return nv.indexOf(x.code) >= 0 || x.code.indexOf(':') < 0 || x.code.indexOf('style:') === 0; }); nv.forEach(function (c) { if (!ev.exceptions.some(function (x) { return x.code === c; })) ev.exceptions.push({ code: c, approvedAt: now() }); });
          if (ev.draw) { // הכוח והפער מחושבים מחדש לפי צילום הדירוגים, וההרכב מסומן כמי שהשתנה אחרי ההגרלה
            var effS = {}, offS = {}; participants(ev).forEach(function (x) { offS[x] = ev.ratingSnapshot[x] || db.official[x]; effS[x] = (ev.learnedSnapshot && ev.learnedSnapshot[x]) || effOf(offS[x]); });
            var trS = {}; db.players.forEach(function (p) { trS[p.id] = p.traits; }); var evN = Eng.evaluate(Eng.buildCtx({ ids: participants(ev), ratings: effS, official: offS, traits: trS, settings: db.settings, k: ev.teams.length }), ev.teams.map(function (t) { return t.pids; }));
            ev.draw.strength = evN.scores.map(function (x) { return Math.round(x * 100) / 100; }); ev.draw.gap = Math.round(evN.gapPts * 100) / 100; ev.draw.over = evN.over; ev.draw.changed = now();
            try { ev.prediction = perfPredict(db, ev.teams.map(function (t) { return t.pids; })); } catch (e) { delete ev.prediction; }
          }
          ev.log.push({ id: ++db.seq, ts: now(), kind: 'sub', out: body.out, 'in': body['in'], undone: true }); lineupLog(ev, 'substitute', { out: body.out, 'in': body['in'] });
          if (ev.pub) {
            var pbs = ev.pub;
            if (pbs.state === 'published') { pbs.updatedAt = now(); pbs.updates = (pbs.updates || []).concat([{ at: pbs.updatedAt, out: body.out, 'in': body['in'] }]).slice(-20); pubLog(ev, 'updated', 'admin', { out: body.out, 'in': body['in'] }); }
            else if (pbs.state === 'approved' || pbs.state === 'scheduled') { pbs.state = 'draft'; delete pbs.approvedKey; pubLog(ev, 'reset', 'admin', 'ההרכב שונה אחרי האישור: נדרש אישור מחדש. הפרסום המתוזמן בוטל'); }
          }
          News().onSubstitute(napi(), db, ev);
          mark(ev, body.reqId); return done();
        }
        if (method === 'POST' && sub === '/matches') { // סדר משחקים בערב: לוח סבב בין הקבוצות ותוצאות משחק בודדות (נרשמות רק על ידי המנהל)
          needAdmin(); if (!ev.teams.length) throw E(409, 'אין הרכבים בערב הזה');
          if (body.op === 'gen') {
            var kT = ev.teams.length, rounds = Math.max(1, Math.min(4, +body.rounds || 1)), mm = [];
            for (var rr = 0; rr < rounds; rr++) for (var x1 = 0; x1 < kT; x1++) for (var y1 = x1 + 1; y1 < kT; y1++) mm.push(rr % 2 ? { a: y1, b: x1, ga: null, gb: null } : { a: x1, b: y1, ga: null, gb: null });
            if (ev.matches && ev.matches.some(function (m) { return m.ga != null; }) && !body.force) throw E(409, 'כבר נרשמו תוצאות משחקים. יצירה מחדש תמחק אותן.');
            ev.matches = mm; return done();
          }
          if (body.op === 'score') {
            var mi = ev.matches && ev.matches[body.i]; if (!mi) throw E(400, 'משחק לא קיים');
            var okS = function (v) { return v === null || (typeof v === 'number' && Math.floor(v) === v && v >= 0 && v <= 99); };
            if (!okS(body.ga) || !okS(body.gb) || (body.ga === null) !== (body.gb === null)) throw E(400, 'תוצאה לא תקינה');
            mi.ga = body.ga; mi.gb = body.gb; if (body.ga === null) { delete mi.la; delete mi.lb; delete mi.at; } else { mi.la = ev.teams[mi.a].pids.slice(); mi.lb = ev.teams[mi.b].pids.slice(); mi.at = now(); if (!mi.id) mi.id = ev.id + '-m' + (++db.seq); mi.pre = matchPre(ev, mi); } // ההרכב ששיחק נשמר עם התוצאה
            return done();
          }
          if (body.op === 'apply') { // עדכון מוני הקבוצות (ניצחון, הפסד, תיקו) לפי תוצאות המשחקים. נרשם כאירועים, ולכן אפשר לבטל
            var tb = matchTable(ev); if (!tb.some(function (r) { return r.games; })) throw E(409, 'עוד לא נרשמו תוצאות משחקים');
            setMeasured(ev); ensureBase(ev);
            tb.forEach(function (r, i) { [['wins', 'w'], ['losses', 'l'], ['draws', 'd']].forEach(function (f) { var was = ev.teams[i][f[0]] || 0, dl = r[f[1]] - was; if (!dl) return; ev.teams[i][f[0]] = r[f[1]]; addEvent(db, ev, { kind: 'result', team: i, field: f[0], prev: was, next: r[f[1]], delta: dl, from: 'matches' }); }); });
            return done();
          }
          if (body.op === 'clear') { ev.matches = []; return done(); }
          throw E(400, 'פעולה לא תקינה');
        }
        if (method === 'POST' && sub === '/measure') {
          needAdmin(); if (dup(ev, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          if (body.on) setMeasured(ev);
          else {
            if (ev.teams.some(function (t) { return (t.losses || 0) > 0 || (t.draws || 0) > 0; })) throw E(409, 'כבר נרשמו הפסדים או תיקו. כדי לסמן כלא נמדד יש לאפס אותם קודם.');
            ev.teams.forEach(function (t) { t.losses = null; t.draws = null; }); if (ev.base) ev.base.teams.forEach(function (t) { t.losses = null; t.draws = null; }); ev.log = ev.log.filter(function (a) { return !(a.kind === 'result' && a.field !== 'wins' && a.undone); });
          }
          mark(ev, body.reqId); return done();
        }
        if (method === 'POST' && sub === '/deftrack') { // מדידה אופציונלית של פעולות הגנה
          needAdmin(); if (!body.on && Object.keys(ev.stats).some(function (x) { return DEF.some(function (f) { return ev.stats[x][f]; }); })) throw E(409, 'כבר נרשמו פעולות הגנה. יש לאפס אותן לפני כיבוי המדידה.');
          if (body.on) { if (!ev.teams.length) throw E(409, 'אין הרכבים בערב הזה'); ev.defTrack = true; } else { delete ev.defTrack; Object.keys(ev.stats).forEach(function (x) { DEF.forEach(function (f) { delete ev.stats[x][f]; }); }); ev.log = ev.log.filter(function (a) { return !(a.kind === 'stat' && DEF.indexOf(a.field) >= 0); }); if (ev.base) Object.keys(ev.base.stats).forEach(function (x) { DEF.forEach(function (f) { delete ev.base.stats[x][f]; }); }); }
          return done();
        }
        if (method === 'POST' && sub === '/stat') {
          needAdmin(); if (dup(ev, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          if (participants(ev).indexOf(body.pid) < 0) throw E(400, 'השחקן לא משתתף בערב');
          if (body.field !== 'goals' && body.field !== 'assists' && !(ev.defTrack && DEF.indexOf(body.field) >= 0)) throw E(400, DEF.indexOf(body.field) >= 0 ? 'מדידת פעולות הגנה אינה פעילה בערב הזה' : 'שדה לא תקין');
          ensureBase(ev); var cur = ev.stats[body.pid] || (ev.stats[body.pid] = zeros(ev)), prev = cur[body.field] || 0, next = Math.max(0, prev + (body.delta > 0 ? 1 : -1));
          if (next !== prev) { cur[body.field] = next; addEvent(db, ev, { kind: 'stat', pid: body.pid, field: body.field, prev: prev, next: next, delta: next - prev, reqId: body.reqId ? String(body.reqId).slice(0, 40) : undefined }); }
          mark(ev, body.reqId); return done();
        }
        if (method === 'POST' && sub === '/result') {
          needAdmin(); if (dup(ev, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          var t = ev.teams[body.team]; if (!t) throw E(400, 'קבוצה לא קיימת');
          if (['wins', 'losses', 'draws'].indexOf(body.field) < 0) throw E(400, 'שדה לא תקין');
          var pv = t[body.field];
          if (body.field !== 'wins' && pv == null) throw E(409, 'הפסדים ותיקו לא מסומנים כנמדדים בערב הזה');
          var nx = Math.max(0, (pv || 0) + (body.delta > 0 ? 1 : -1));
          ensureBase(ev); if (nx !== pv) { t[body.field] = nx; addEvent(db, ev, { kind: 'result', team: body.team, field: body.field, prev: pv, next: nx, delta: nx - (pv || 0), reqId: body.reqId ? String(body.reqId).slice(0, 40) : undefined }); }
          mark(ev, body.reqId); return done();
        }
        if (method === 'POST' && sub === '/undo') {
          needAdmin(); if (dup(ev, body.reqId)) return { status: 200, data: { state: publicState(db, who) } };
          var lastA = null; for (var i = ev.log.length - 1; i >= 0; i--) if (!ev.log[i].undone && LIVE[ev.log[i].kind]) { lastA = ev.log[i]; break; }
          if (lastA) { lastA.undone = true; var cu = computeLive(ev); if (cu.negative.length) { lastA.undone = false; throw E(409, 'הביטול יוצר ערך שלילי'); } applyLive(ev, cu); }
          mark(ev, body.reqId); return done();
        }
        if (method === 'POST' && sub === '/status') { needAdmin(); if (body.status !== 'played' && body.status !== 'upcoming') throw E(400, 'סטטוס לא תקין'); if (body.status === 'played' && ev.pub && (ev.pub.state === 'draft' || ev.pub.state === 'approved' || ev.pub.state === 'scheduled')) throw E(409, 'יש לפרסם את ההרכבים או לבטל אותם לפני סיום הערב'); ev.status = body.status; if (ev.status === 'played') News().onPlayed(napi(), db, ev); return done(); }
        if (method === 'POST' && sub === '/votes') { needAdmin(); if (body.closed) ev.votesClosed = now(); else delete ev.votesClosed; return done(); } // סגירת ההצבעות: מצטיין ראשוני הופך לסופי. אפשר לפתוח מחדש
        if (method === 'POST' && sub === '/award') { // בחירה ידנית של שחקן המחזור: מתועדת בנפרד עם נימוק, ואינה מוצגת כבחירת האלגוריתם
          needAdmin(); if (body.clear) { delete ev.awardOverride; return done(); }
          if (participants(ev).indexOf(body.pid) < 0) throw E(400, 'אפשר לבחור רק שחקן שהשתתף בערב'); var rsn = String(body.reason || '').trim(); if (rsn.length < 3) throw E(400, 'יש לכתוב נימוק לבחירה הידנית');
          ev.awardOverride = { pid: body.pid, reason: rsn.slice(0, 300), by: 'מנהל', ts: now() }; return done();
        }
        if (method === 'POST' && sub === '/mvp') {
          if (admin) throw E(403, 'הצבעה לשחקנים בלבד');
          var part = participants(ev);
          if (part.indexOf(who.pid) < 0) throw E(403, 'רק מי ששיחק בערב יכול להצביע');
          if (ev.votesClosed) throw E(409, 'ההצבעה נסגרה');
          if (part.indexOf(body.candidate) < 0 || body.candidate === who.pid) throw E(400, 'בחירה לא תקינה');
          ev.mvp[who.pid] = body.candidate; return done();
        }
      }
      if (method === 'POST' && path === '/api/players') {
        needAdmin(); var name = String(body.name || '').trim(); if (!name) throw E(400, 'חסר שם');
        if (db.players.some(function (p) { return p.name === name; })) throw E(400, 'שחקן בשם הזה כבר קיים');
        var mt = cleanMetrics(body.metrics, true), nid = 'p' + String(100 + (++db.seq));
        db.players.push({ id: nid, name: name, key: randKey(12), active: true, traits: String(body.traits || ''), created: now() }); if (body.temp) db.players[db.players.length - 1].temp = true; // דירוג זמני: מסומן עד שהמנהל שומר דירוג סופי
        db.official[nid] = mt; db.ratingHistory.push({ id: 'h' + (++db.seq), pid: nid, ts: now(), by: 'מנהל', source: 'שחקן חדש', note: '', before: null, after: clone(mt) });
        return done();
      }
      if ((m = path.match(/^\/api\/players\/([^/]+)(\/rating|\/rekey|\/complete|\/photo|\/lines)?$/))) {
        needAdmin(); var p = getPl(m[1]);
        if (method === 'GET' && m[2] === '/lines') return { status: 200, data: { lines: News().linesOf(db, p.id) } };
        if (method === 'PUT' && m[2] === '/photo') { // תמונה קטנה, מוקטנת בדפדפן. נשמרת עם השחקן
          if (!body.photo) { delete p.photo; delete p.photoV; return done(); }
          if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(body.photo)) || body.photo.length > 40000) throw E(400, 'תמונה לא תקינה או גדולה מדי');
          p.photo = body.photo; p.photoV = ++db.seq; return done();
        }
        if (method === 'PUT' && !m[2]) {
          if (body.name != null) { var nn = String(body.name).trim(); if (!nn) throw E(400, 'שם ריק'); p.name = nn; }
          if (body.active != null) p.active = !!body.active; if (body.traits != null) p.traits = String(body.traits);
          if (body.profile != null) { try { p.profile = Pers().clean(body.profile); } catch (e) { throw E(400, e.message); } }
          return done();
        }
        if (method === 'POST' && m[2] === '/rekey') { p.key = randKey(12); return done(); } // הקישור הישן מפסיק לעבוד מיד
        if (method === 'POST' && m[2] === '/complete') { // משלים רק מדדים לא ידועים. לעולם לא דורס דירוג קיים
          var cur0 = db.official[p.id] || {}, nw = clone(cur0), filled = 0;
          MKEYS.forEach(function (k) { var v = Number(body.metrics && body.metrics[k]); if (cur0[k] == null && okStar(v)) { nw[k] = v; filled++; } });
          var lpF = db.settings && db.settings.legacyPassing, conf = !!(body.confirmPassing && lpF && lpF[p.id]); if (conf) delete lpF[p.id]; // המנהל אישר שהמדד המשולב הישן מתאים כדירוג המסירות
          if (!filled && conf) return done();
          if (!filled) throw E(400, 'לא נבחרו מדדים חסרים להשלמה');
          db.official[p.id] = nw;
          db.ratingHistory.push({ id: 'h' + (++db.seq), pid: p.id, ts: now(), by: 'מנהל', source: 'השלמת דירוג', note: '', before: clone(cur0), after: clone(nw) });
          return done();
        }
        if (method === 'PUT' && m[2] === '/rating') {
          var nm = cleanMetrics(body.metrics, true), before = db.official[p.id] || null; delete p.temp; if (db.settings && db.settings.legacyPassing && nm.passing != null) delete db.settings.legacyPassing[p.id]; // דירוג שהמנהל שמר במסך שמונת המדדים כבר אינו "מקור משולב קודם"
          if (before && MKEYS.every(function (k) { return before[k] === nm[k]; })) return done();
          db.official[p.id] = nm;
          db.ratingHistory.push({ id: 'h' + (++db.seq), pid: p.id, ts: now(), by: 'מנהל', source: String(body.source || 'עדכון מנהל'), note: String(body.note || ''), before: before ? clone(before) : null, after: clone(nm) });
          return done();
        }
      }
      if (method === 'POST' && path === '/api/ratings') {
        getPl(body.target); var mm = cleanMetrics(body.metrics);
        db.submissions.push({ id: ++db.seq, ts: now(), date: now().slice(0, 10), evening: currentEvening(db), rater: admin ? 'admin' : who.pid, target: body.target, metrics: mm });
        return done();
      }
      if (method === 'POST' && path === '/api/settings') { // הגדרות מנוע האיזון: משקלים (סכום 100%), גמישות, העדפות סגנון
        needAdmin(); var ns; try { ns = Eng.normalizeSettings(body); } catch (e) { throw E(400, e.message); }
        Object.keys(db.settings || {}).forEach(function (k) { if (!(k in ns)) ns[k] = db.settings[k]; }); // פרמטרי מודל התחזית אינם חלק מהגדרות האיזון ונשמרים
        db.settings = ns; return done();
      }
      if (method === 'POST' && path === '/api/learning/decide') { needAdmin(); decideLearning(db, body.items); return done(); }
      if (method === 'POST' && path === '/api/learning/settings') { needAdmin(); db.settings = db.settings || Eng.defaultSettings(); if (body.learnedDraw === false) db.settings.learnedDraw = false; else delete db.settings.learnedDraw; return done(); }
      if (method === 'POST' && path === '/api/dismiss') { needAdmin(); if (db.dismissed.indexOf(body.key) < 0) db.dismissed.push(String(body.key)); return done(); }
      throw E(404, 'נתיב לא קיים');
    } catch (e) {
      if (e.status) return { status: e.status, data: { error: e.message } };
      throw e;
    }
  }


  function handle(db, method, url, key, body) {
    var t = tick(db), r = handleCore(db, method, url, key, body);
    if (t && r) r.save = true;
    return r;
  }

  Object.assign(root, { tick: tick, setClock: function (ms) { CLOCK = ms == null ? null : +ms; }, ilToUtc: ilToUtc, lineupKey: lineupKey, perfOf: perfOf, perfPredict: perfPredict, auth: auth, METRICS: METRICS, MKEYS: MKEYS, COLORS: COLORS, SEED_EVENING: SEED_EVENING, newDb: newDb, ensureSeed: ensureSeed, handle: handle, computeStats: computeStats, currentSeason: currentSeason, seasonView: seasonView, suggestRatings: suggestRatings, makeDraw: makeDraw, effRatings: effRatings, evalTeams: evalTeams, teamScore: teamScore, DRAW_W: DRAW_W, violations: violations, globalConflict: globalConflict, drawColors: drawColors, participants: participants, matchTable: matchTable, DEF: DEF, tally: tally, validateDb: validateDb, currentEvening: currentEvening });
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.Core = {}));
