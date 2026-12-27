/* קובץ שנוצר אוטומטית מ-src/domain/ratings/computed.js באמצעות scripts/build.js. אין לערוך כאן. */
/* RatingEngine: הדירוג המחושב. מדד פנימי רציף (0 עד 100) שנבנה מהדירוג הרשמי ומהביצועים, ואינו משנה את הדירוג הרשמי לעולם.
 *
 * משקלי יעד: יכולות 40, תרומה להצלחת הקבוצה 20, שערים ובישולים 15, התאמה לצירופים 15, מגמה 10.
 * ההתאמה לצירופים תלויה בהרכב ולא בשחקן, ולכן היא נשארת במנוע ההגרלה ובתחזית. ברמת השחקן משקלה עובר ליכולות.
 * כל רכיב נכנס לפי הביטחון בו: conf = n / (n + 20). המשקל שלא נוצל חוזר ליכולות, כך שערב אחד כמעט אינו משפיע.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Computed = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TARGET = { ability: 40, team: 20, output: 15, chem: 15, trend: 10 }, N0 = 20, MAX_DELTA = 3, MIN_NIGHTS = 3;
  var W = { general: 0.25, attack: 0.15, defense: 0.15, fitness: 0.15, passing: 0.10, technique: 0.05, control: 0.05, teamwork: 0.10 };
  var LEVELS = { initial: 'נתונים ראשוניים', growing: 'נתונים מצטברים', solid: 'נתונים מבוססים' };
  function confidence(n) { return n > 0 ? n / (n + N0) : 0; }
  function level(n) { var c = confidence(n); return c < 1 / 3 ? 'initial' : c < 0.6 ? 'growing' : 'solid'; } // 10 ו-30 תצפיות
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function ability(o) { var s = 0; Object.keys(W).forEach(function (k) { s += W[k] * (o[k] == null ? o.general : o[k]); }); return s * 20; }
  // גיוון הרכבים: כמה שותפים שונים מתוך כל ההזדמנויות. ערבים עם אותם חברים נחשבים פחות
  function effectiveN(nights, mates, slots) { return nights ? nights * (0.5 + 0.5 * (slots ? Math.min(1, mates / slots) : 0)) : 0; }
  /* in: { players, official, evenings, stats (computeStats.players), perf (Performance.analyze.players) } */
  function compute(inp) {
    var out = {}, played = inp.evenings.filter(function (e) { return e.status === 'played' && e.teams.length; }), rate = {}, pool = [];
    var isDef = function (o) { return o.defense != null && o.attack != null && o.defense >= 4 && o.defense > o.attack; };
    inp.players.forEach(function (p) { var s = inp.stats[p.id], o = inp.official[p.id]; if (!s || !o || !s.nights) return; rate[p.id] = (s.goals + 0.7 * s.assists) / s.nights; if (s.nights >= MIN_NIGHTS && !isDef(o)) pool.push(rate[p.id]); });
    inp.players.forEach(function (p) {
      var o = inp.official[p.id]; if (!o) return;
      var s = inp.stats[p.id] || { nights: 0 }, pf = (inp.perf || {})[p.id] || {}, ab = ability(o), mates = {}, slots = 0;
      played.forEach(function (e) { e.teams.forEach(function (t) { if (t.pids.indexOf(p.id) < 0) return; t.pids.forEach(function (q) { if (q !== p.id) { mates[q] = 1; slots++; } }); }); });
      var n = effectiveN(s.nights, Object.keys(mates).length, slots), conf = confidence(n), ok = s.nights >= MIN_NIGHTS, C = [];
      var put = function (id, label, value, why) { var use = value != null && ok; C.push({ id: id, label: label, target: TARGET[id], weight: use ? TARGET[id] * conf : 0, value: use ? r1(value) : null, why: use ? why : 'אין עדיין מספיק נתונים' }); };
      // תרומה לקבוצה: תוצאות מול הצפוי לפי כוח הקבוצה, החברים והיריבים. לא ניצחונות גולמיים
      var im = pf.impact && pf.impact.status === 'ok' ? pf.impact.value : null;
      put('team', 'תרומה להצלחת הקבוצה', im == null ? null : clamp(ab + im, 0, 100), 'השפעה משוערת ' + (im > 0 ? '+' : '') + im + ' מעבר לצפוי לפי ההרכבים');
      // שערים ובישולים: אחוזון בליגה. שחקן הגנתי אינו נמדד כאן, ולכן אינו נפגע
      var pc = null; if (ok && !isDef(o) && pool.length >= 4) { var v = rate[p.id], b = pool.filter(function (x) { return x < v; }).length, e = pool.filter(function (x) { return x === v; }).length; pc = (b + e / 2) / pool.length; }
      put('output', 'שערים ובישולים', pc == null ? null : clamp(ab + (pc - 0.5) * 30, 0, 100), 'אחוזון ' + Math.round(100 * (pc || 0)) + ' בליגה, ל-' + s.nights + ' ערבים');
      if (isDef(o)) C[C.length - 1].why = 'שחקן הגנתי אינו נמדד לפי שערים';
      var tr = pf.trend && pf.trend.status === 'ok' ? pf.trend.value : null;
      put('trend', 'מגמה בתקופה האחרונה', tr == null ? null : clamp(ab + (tr === 'up' ? 10 : tr === 'down' ? -10 : 0), 0, 100), tr === 'up' ? 'במגמת עלייה' : tr === 'down' ? 'במגמת ירידה' : 'יציב');
      var used = C.reduce(function (z, c) { return z + c.weight; }, 0);
      C.unshift({ id: 'ability', label: 'יכולות ודירוג מקצועי', target: TARGET.ability, weight: 100 - used, value: r1(ab), why: 'ממוצע משוקלל של ששת המדדים הרשמיים' });
      var val = C.reduce(function (z, c) { return z + (c.weight ? c.weight * c.value : 0); }, 0) / 100;
      out[p.id] = { pid: p.id, value: r1(val), stars: r1(val / 20), ability: r1(ab), delta: r1(clamp(val - ab, -MAX_DELTA, MAX_DELTA)), n: s.nights, effectiveN: r1(n), confidence: Math.round(conf * 100) / 100, level: level(n), levelText: LEVELS[level(n)], components: C.map(function (c) { c.weight = r1(c.weight); return c; }) };
    });
    return out;
  }
  return { TARGET: TARGET, LEVELS: LEVELS, MIN_NIGHTS: MIN_NIGHTS, MAX_DELTA: MAX_DELTA, confidence: confidence, level: level, effectiveN: effectiveN, compute: compute };
});
