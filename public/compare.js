/* קובץ שנוצר אוטומטית מ-src/domain/team-draw/compare.js באמצעות scripts/build.js. אין לערוך כאן. */
/* השוואת שיטות חלוקה על אותם משתתפים: אקראית, לפי כוכבים בלבד, לפי כלל היכולות, ולפי יכולות, ביצועים והתאמה.
   כל השיטות נמדדות באותו סרגל. קריאה בלבד: אין שינוי בהרכבים, בדירוגים או במשקלים. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, Eng = node ? require('./engine.js') : root.Engine;
  function rngOf(seed) { var a = seed >>> 0; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function r2(x) { return Math.round(x * 100) / 100; }
  /* inp: { ids, k, ratings, traits, settings, adj, chem, prevTeams, samples } */
  function methods(inp) {
    var rd = rngOf(inp.seed || 7), base = Object.assign({}, inp, { adj: null, chem: null, prevTeams: null }), ruler = Eng.buildCtx(base), out = [];
    var m = function (id, label, evs) { var av = function (f) { return r2(evs.reduce(function (s, e) { return s + f(e); }, 0) / evs.length); }; out.push({ id: id, label: label, gap: av(function (e) { return e.gapPts; }), imbalance: av(function (e) { return e.imb; }), worstMetric: av(function (e) { return 5 * Math.max.apply(0, e.perMetric); }), violations: av(function (e) { return e.hv45; }), samples: evs.length }); };
    var rnd = [], n = inp.samples || 300; for (var i = 0; i < n; i++) { var a = inp.ids.slice(), p = 0; for (var j = a.length - 1; j > 0; j--) { var x = Math.floor(rd() * (j + 1)), t = a[j]; a[j] = a[x]; a[x] = t; } rnd.push(Eng.evaluate(ruler, ruler.caps.map(function (c) { var q = a.slice(p, p + c); p += c; return q; }))); }
    m('random', 'חלוקה אקראית (ממוצע ' + n + ' הגרלות)', rnd);
    var run = function (ctx) { var o = Eng.search(ctx, { rng: rd, flex: 0, timeLimit: 3000 }); return Eng.evaluate(ruler, o.best); }, st = Eng.normalizeSettings(inp.settings);
    var stars = JSON.parse(JSON.stringify(st)); Object.keys(stars.weights).forEach(function (k) { stars.weights[k] = k === 'general' ? 100 : 0; }); stars.metricCap = 0; stars.styles.forEach(function (s) { s.enabled = false; });
    var flat = {}; inp.ids.forEach(function (id) { var g = inp.ratings[id].general; flat[id] = { general: g, attack: g, defense: g, fitness: g, control: g, passing: g, technique: g, teamwork: g }; });
    m('stars', 'לפי כוכבים בלבד', [run(Eng.buildCtx(Object.assign({}, base, { settings: stars, ratings: flat })))]);
    m('abilities', 'לפי כלל היכולות', [run(ruler)]);
    m('full', 'לפי יכולות, ביצועים והתאמה', [run(Eng.buildCtx(inp))]);
    return out;
  }
  // מה קרה בפועל, לפי סדר הערבים, עם הדירוגים שהיו בעת ההגרלה. אין שימוש בנתונים מאוחרים
  function history(evenings) {
    return evenings.filter(function (e) { return e.status === 'played' && e.teams.length > 1; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (e) {
      var w = e.teams.map(function (t) { return t.wins || 0; }), tot = w.reduce(function (a, b) { return a + b; }, 0), gm = (e.matches || []).filter(function (x) { return x.ga != null; }), d = gm.map(function (x) { return Math.abs(x.ga - x.gb); });
      return { date: e.date, predictedGap: e.draw && e.draw.gap != null ? e.draw.gap : null, wins: w, winSpread: Math.max.apply(0, w) - Math.min.apply(0, w), topShare: tot ? r2(Math.max.apply(0, w) / tot) : null, avgGoalDiff: d.length ? r2(d.reduce(function (a, b) { return a + b; }, 0) / d.length) : null, oneSided: d.length ? d.filter(function (x) { return x >= 3; }).length : null, games: d.length };
    });
  }
  var api = { methods: methods, history: history };
  if (node) module.exports = api; else root.DrawCompare = api;
})(typeof window !== 'undefined' ? window : {});
