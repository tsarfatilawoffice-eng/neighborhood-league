/* קובץ שנוצר אוטומטית מ-src/domain/commentary/team-analysis.js באמצעות scripts/build.js. אין לערוך כאן. */
/* TeamAnalysis: ניתוח הרכבים שכבר נקבעו. קריאה בלבד: אינו מציע החלפות ואינו משפיע על השיבוץ. */
(function (root) {
  'use strict';
  var AX = [['attack', 'התקפה'], ['defense', 'הגנה'], ['fitness', 'כושר וריצה'], ['control', 'שליטה בכדור'], ['passing', 'מסירות'], ['technique', 'טכניקה'], ['teamwork', 'קבוצתיות']];
  function axLabel(k) { return AX.filter(function (a) { return a[0] === k; })[0][1]; }
  // תחום נחשב רק כשהוא באמת דורג אצל לפחות חצי משחקני כל קבוצה. מדד שלא דורג אינו הופך לחוזקה או לחולשה
  function known(R, ids, k) { return ids.filter(function (i) { return R[i] && R[i][k] != null; }).length * 2 >= ids.length; }
  function avg(R, ids, k) { var v = ids.map(function (i) { var r = R[i] || {}; return r[k] == null ? r.general : r[k]; }).filter(function (x) { return x != null; }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; }
  // חוזקות וחולשות של קבוצה ביחס לממוצע שאר הקבוצות. ברמת קבוצה בלבד, בלי מספרים אישיים
  function axes(R, teams, ti) {
    var d = AX.filter(function (a) { return teams.every(function (t) { return known(R, t, a[0]); }); }).map(function (a) { var o = teams.filter(function (_, i) { return i !== ti; }); return { k: a[0], v: avg(R, teams[ti], a[0]) - o.reduce(function (s, t) { return s + avg(R, t, a[0]); }, 0) / o.length }; }).sort(function (a, b) { return b.v - a.v; });
    return { strong: d.filter(function (x) { return x.v >= 0.2; }).slice(0, 2).map(function (x) { return x.k; }), weak: d.filter(function (x) { return x.v <= -0.2; }).slice(-2).reverse().map(function (x) { return x.k; }) };
  }
  // שילובים לפי מאפיינים ידועים. tr: {pid: רשימת מזהי מאפיינים}
  function combos(pids, tr) {
    var has = function (i, l) { return l.some(function (x) { return (tr[i] || []).indexOf(x) >= 0; }); }, who = function (l) { return pids.filter(function (i) { return has(i, l); }); }, out = [];
    var hogs = who(['hog']), pass = who(['passer']), att = who(['finisher', 'attacker']), back = who(['slowback']), def = who(['anchor', 'defender']), run = who(['runs']), slow = who(['lowrun', 'tires', 'lowfit']), tech = who(['tech']), team = who(['teamplay']);
    var pair = function (id, A, B) { for (var i = 0; i < A.length; i++) for (var j = 0; j < B.length; j++) if (A[i] !== B[j]) { out.push({ id: id, a: A[i], b: B[j] }); return; } };
    var two = function (id, A) { if (A.length >= 2) out.push({ id: id, a: A[0], b: A[1] }); };
    two('hogs', hogs); pair('supply', pass, att); pair('cover', back, def.filter(function (i) { return back.indexOf(i) < 0; }));
    if (run.length >= 3) out.push({ id: 'engines', list: run }); two('wall', def); pair('lungs', run.filter(function (i) { return slow.indexOf(i) < 0; }), slow); two('artists', tech); two('generous', pass); pair('maestro', tech.filter(function (i) { return team.indexOf(i) < 0; }), team.filter(function (i) { return tech.indexOf(i) < 0; }));
    pair('teach', pass.filter(function (i) { return hogs.indexOf(i) < 0; }), hogs.filter(function (i) { return pass.indexOf(i) < 0; }));
    return out;
  }
  // הערב האחרון שבו שני שחקנים מההרכב היו באותה קבוצה (עובדה מהרישום)
  function together(pids, evs) {
    for (var e = 0; e < evs.length; e++) for (var t = 0; t < evs[e].teams.length; t++) { var m = evs[e].teams[t].pids.filter(function (i) { return pids.indexOf(i) >= 0; }); if (m.length >= 2) return { ids: m, date: evs[e].date, wins: evs[e].teams[t].wins || 0, color: evs[e].teams[t].color }; }
    return null;
  }
  var api = { AX: AX, axLabel: axLabel, axes: axes, combos: combos, together: together };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TeamAnalysis = api;
})(typeof window !== 'undefined' ? window : {});
