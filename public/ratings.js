/* קובץ שנוצר אוטומטית מ-src/domain/ratings/ratings.js באמצעות scripts/build.js. אין לערוך כאן. */
/* מודול הדירוגים. עצמאי: בלי UI, בלי מסד נתונים ובלי שרת. פונקציות טהורות שאינן משנות את הקלט.
 *
 * שבעת מקורות המידע נשמרים בנפרד ולא נערבבים בלי תיעוד:
 *   official (הדירוג הרשמי), self (הערכה עצמית), peers (הערכות חברים, לפי ערבים), admin (הערכת מנהל),
 *   stats (סטטיסטיקה), fitness (מדד כושר משחק), recommendations (המלצות), history (היסטוריית שינויים).
 * המודול רק ממליץ. שינוי דירוג רשמי נעשה אך ורק בפעולת מנהל מפורשת (PUT /api/players/:id/rating).
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Ratings = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MKEYS = ['general', 'attack', 'defense', 'fitness', 'control', 'passing', 'technique', 'teamwork'];
  // משקלי ההמלצה. קבועים ומתועדים, כדי שכל המלצה תהיה ניתנת לשחזור ידני
  var WEIGHTS = { official: 0.45, admin: 0.25, peers: 0.15, self: 0.05, stats: 0.10, team: 0.10 };
  var LABEL = { official: 'דירוג רשמי', admin: 'הערכת מנהל', peers: 'הערכות חברים', self: 'הערכה עצמית', stats: 'ביצועים אישיים', team: 'תוצאות קבוצתיות' };
  var MIN = { peerEvenings: 2, peerRaters: 3, statNights: 3, teamNights: 3, teamPopulation: 3 };
  var FORMULA = 'ציון משוקלל = Σ(ערך מקור × משקל) / Σ(משקלים של המקורות הקיימים). משקלים: רשמי 45%, מנהל 25%, חברים 15%, ביצועים 10%, תוצאות קבוצה 10%, עצמי 5%. מוצע שינוי של חצי כוכב בכל פעם, ורק אם |ציון − רשמי| ≥ 0.5.';

  function avg(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function pct(vals, v) { var below = vals.filter(function (x) { return x < v; }).length, eq = vals.filter(function (x) { return x === v; }).length; return (below + eq / 2) / vals.length; }

  // ודאות ההמלצה לפי כמות וגיוון הראיות העצמאיות (לא לפי גודל השינוי)
  function certaintyOf(inputs, sample) {
    var ind = inputs.filter(function (x) { return x.source !== 'official' && x.source !== 'self'; }).length;
    if (ind >= 3 && sample.peerEvenings >= 3) return 'high';
    if (ind >= 2) return 'medium';
    return 'low';
  }

  /* מקורות המידע לשחקן אחד, כל אחד בנפרד. input: { pid, official, submissions, peerSubs, stat, form, history } */
  function sourcesFor(inp) {
    var pid = inp.pid, subs = inp.submissions || [];
    var last = function (f) { return subs.filter(f).slice(-1)[0] || null; };
    var adm = last(function (x) { return x.rater === 'admin' && x.target === pid; }), self = last(function (x) { return x.rater === pid && x.target === pid; });
    var peers = (inp.peerSubs || []).filter(function (x) { return x.rater !== 'admin' && x.rater !== pid && x.target === pid; });
    var evSet = {}, rSet = {}; peers.forEach(function (x) { evSet[x.evening] = 1; rSet[x.rater] = 1; });
    return { official: inp.official || null, self: self ? self.metrics : null, admin: adm ? adm.metrics : null, peers: peers, peerEvenings: Object.keys(evSet).length, peerRaters: Object.keys(rSet).length, stats: inp.stat || null, fitness: inp.form || null, history: (inp.history || []).filter(function (h) { return h.pid === pid; }) };
  }

  /* המלצות לעדכון. input: { players, official, submissions, peerSubs, stats (תוצאת computeStats), dismissed }
     כל המלצה: { key, pid, metric, current, suggested, blended, why, inputs[{source,label,value,weight}], formula, sample, certainty } */
  function recommend(inp) {
    var st = inp.stats, out = [], dismissed = inp.dismissed || [];
    var elig = Object.keys(st.players).filter(function (id) { return st.players[id].nights >= MIN.statNights; });
    var gVals = elig.map(function (id) { return st.players[id].avgGoals; }), aVals = elig.map(function (id) { return st.players[id].avgAssists; });
    var tVals = Object.keys(st.players).filter(function (id) { var x = st.players[id]; return x.mNights >= MIN.teamNights && x.successPct != null; }).map(function (id) { return st.players[id].successPct; });
    inp.players.forEach(function (p) {
      if (!p.active) return; var off = inp.official[p.id]; if (!off) return;
      var src = sourcesFor({ pid: p.id, official: off, submissions: inp.submissions, peerSubs: inp.peerSubs }), sp = st.players[p.id];
      var peerOk = src.peerEvenings >= MIN.peerEvenings && src.peerRaters >= MIN.peerRaters; // הערכות מאותו ערב אינן "לאורך זמן"
      MKEYS.forEach(function (k) {
        var o = off[k]; if (o == null) return; // מדד לא ידוע: אין הצעת שינוי, רק השלמה
        var inputs = [{ source: 'official', label: LABEL.official, value: o, weight: WEIGHTS.official }], why = [];
        if (src.admin && src.admin[k] != null) { inputs.push({ source: 'admin', label: LABEL.admin, value: src.admin[k], weight: WEIGHTS.admin }); why.push('הערכת מנהל: ' + src.admin[k]); }
        if (peerOk) {
          var byEv = {}; src.peers.forEach(function (x) { if (x.metrics[k] != null) (byEv[x.evening] = byEv[x.evening] || []).push(x.metrics[k]); });
          var means = Object.keys(byEv).map(function (e) { return avg(byEv[e]); });
          if (means.length) { inputs.push({ source: 'peers', label: LABEL.peers, value: r2(avg(means)), weight: WEIGHTS.peers, n: means.length }); why.push('הערכות חברים מ-' + means.length + ' ערבים'); }
        }
        if (sp && sp.nights >= MIN.statNights && (k === 'attack' || k === 'passing') && (k === 'attack' ? gVals : aVals).length) { // סטטיסטיקה רק מעלה, לא מורידה
          var sc = 1 + 4 * pct(k === 'attack' ? gVals : aVals, k === 'attack' ? sp.avgGoals : sp.avgAssists);
          if (sc > o) { inputs.push({ source: 'stats', label: LABEL.stats, value: r2(sc), weight: WEIGHTS.stats, n: sp.nights }); why.push('ביצועים אישיים ב-' + sp.nights + ' ערבים'); }
        }
        if ((k === 'general' || k === 'passing') && sp && sp.mNights >= MIN.teamNights && sp.successPct != null && tVals.length >= MIN.teamPopulation) {
          var tc = 1 + 4 * pct(tVals, sp.successPct);
          if (tc > o) { inputs.push({ source: 'team', label: LABEL.team, value: r2(tc), weight: WEIGHTS.team, n: sp.mNights }); why.push('תוצאות קבוצתיות'); }
        }
        if (inputs.length < 2) return; // אין ראיה עצמאית מעבר לדירוג הקיים
        if (src.self && src.self[k] != null) inputs.push({ source: 'self', label: LABEL.self, value: src.self[k], weight: WEIGHTS.self });
        var tw = inputs.reduce(function (z, c) { return z + c.weight; }, 0), b = inputs.reduce(function (z, c) { return z + c.value * c.weight; }, 0) / tw;
        if (Math.abs(b - o) < 0.5) return;
        var sug = o + (b > o ? 0.5 : -0.5); if (sug < 0.5 || sug > 5) return;
        var key = p.id + ':' + k + ':' + sug; if (dismissed.indexOf(key) >= 0) return;
        var sample = { peerEvenings: src.peerEvenings, peerRaters: src.peerRaters, nights: sp ? sp.nights : 0, teamNights: sp ? sp.mNights : 0, adminAssessments: src.admin ? 1 : 0 };
        out.push({ key: key, pid: p.id, metric: k, current: o, suggested: sug, blended: r2(b), why: why, inputs: inputs, formula: FORMULA, sample: sample, certainty: certaintyOf(inputs, sample), requiresAdminApproval: true });
      });
    });
    return out;
  }

  /* שינוי דירוג רשמי: פונקציה טהורה שמחזירה את הדירוג החדש ורשומת היסטוריה. הקורא (פעולת מנהל) הוא שמחיל אותם */
  function applyChange(before, after, meta) {
    var diff = MKEYS.filter(function (k) { return (before ? before[k] : null) !== after[k]; });
    return { changed: diff.length > 0, fields: diff, entry: { by: meta.by || 'מנהל', source: meta.source || 'עדכון מנהל', note: meta.note || '', before: before ? JSON.parse(JSON.stringify(before)) : null, after: JSON.parse(JSON.stringify(after)) } };
  }

  return { MKEYS: MKEYS, WEIGHTS: WEIGHTS, MIN: MIN, FORMULA: FORMULA, sourcesFor: sourcesFor, recommend: recommend, applyChange: applyChange, certaintyOf: certaintyOf };
});
