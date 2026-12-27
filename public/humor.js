/* קובץ שנוצר אוטומטית מ-src/domain/commentary/humor.js באמצעות scripts/build.js. אין לערוך כאן. */
/* HumorEngine: בחירת תבנית לפי מאפיינים ידועים, רמת הומור והיסטוריית שימוש. פונקציות טהורות, בלי שירות חיצוני. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, T = node ? require('./templates.js') : root.TemplateLibrary, P = node ? require('./personality.js') : root.Personality;
  var LEVELS = [{ id: 'mild', n: 1, label: 'קליל' }, { id: 'hood', n: 2, label: 'מצחיק' }, { id: 'wild', n: 3, label: 'עקיצות חבריות' }];
  function levelN(id) { var l = LEVELS.filter(function (x) { return x.id === id; })[0]; return l ? l.n : 2; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = hash(String(seed)); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function fill(t, o) { return t.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function gt(g) { return g === 1 ? 'שער אחד' : g + ' שערים'; }
  function at(a) { return a === 1 ? 'בישול אחד' : a + ' בישולים'; }
  function wt(w) { return w === 1 ? 'ניצחון אחד' : w + ' ניצחונות'; }
  function stat(g, a) { return g && a ? gt(g) + ' ו' + (a === 1 ? 'בישול אחד' : '-' + a + ' בישולים') : g ? gt(g) : at(a); }
  function names(l) { return l.length < 2 ? (l[0] || '') : l.slice(0, -1).join(', ') + ' ו' + l[l.length - 1]; }

  /* ctx: { rd, lvl, usage: {'owner:tpl': מספר סידורי, גבוה = לאחרונה}, picks: [], inText: {} }
     owner = מזהה שחקן, או '*' למשפט כללי. תבנית שכבר נראתה אצל אותו שחקן נבחרת שוב רק כשכל האחרות נוצלו, והוותיקה ביותר קודם. */
  function ctx(seed, level, usage) { return { rd: rng(seed), lvl: levelN(level), usage: usage || {}, picks: [], inText: {} }; }
  function cands(prefix, pool, w) { return (pool || []).map(function (t, i) { return { id: prefix + i, lvl: t[0], t: t[1], w: w || 1 }; }); }
  function pick(c, owner, list) {
    var ok = list.filter(function (x) { return x.lvl <= c.lvl; }); if (!ok.length) ok = list.filter(function (x) { return x.lvl === Math.min.apply(0, list.map(function (y) { return y.lvl; })); }); if (!ok.length) return null;
    var uniq = ok.filter(function (x) { return !c.inText[x.id]; }); if (uniq.length) ok = uniq; // אותה תבנית לא מופיעה פעמיים באותה כתבה
    var age = function (x) { return c.usage[owner + ':' + x.id] || 0; }, mn = Math.min.apply(0, ok.map(age)), pool = ok.filter(function (x) { return age(x) === mn; });
    var ws = pool.map(function (x) { return x.w * (x.lvl === c.lvl ? 4 : 1); }), r = c.rd() * ws.reduce(function (a, b) { return a + b; }, 0), i = 0;
    while (i < pool.length - 1 && (r -= ws[i]) > 0) i++;
    var p = pool[i]; c.inText[p.id] = 1; c.picks.push(owner + ':' + p.id); return p;
  }
  // משפט אישי לפני המשחק. f: { n, traits:{ids,custom,nick,position}, facts:{king,lastgoals,lastassist,debut} }
  function playerPre(c, pid, f) {
    var l = [], v = { n: f.n, k: f.traits.nick };
    f.traits.ids.forEach(function (id) { l = l.concat(cands('PRE.' + id, T.PRE[id], 2)); });
    f.traits.custom.forEach(function (t) { l = l.concat(cands('CUSTOM.c', T.CUSTOM, 2).map(function (x) { x.t = x.t.replace('{t}', t.replace(/[.\s]+$/, '')); return x; })); });
    if (f.traits.nick) l = l.concat(cands('NICKP.k', T.NICKP, 1));
    if (f.traits.position) l = l.concat(cands('POS.' + f.traits.position, T.POS[f.traits.position], 1));
    var facts = f.facts || {};
    if (facts.debut) l = l.concat(cands('FACT.debut', T.FACT.debut, 4));
    if (facts.king) { v.g = facts.king; l = l.concat(cands('FACT.king', T.FACT.king, 3)); }
    if (facts.lastgoals) { v.gt = gt(facts.lastgoals); l = l.concat(cands('FACT.lastgoals', T.FACT.lastgoals, 2)); }
    if (facts.streak) { v.s = facts.streak; l = l.concat(cands('FACT.streak', T.FACT.streak, 3)); }
    if (facts.drought) { v.s = facts.drought; l = l.concat(cands('FACT.drought', T.FACT.drought, 2)); }
    if (facts.mvp) l = l.concat(cands('FACT.mvp', T.FACT.mvp, 3));
    if (facts.improved) l = l.concat(cands('FACT.improved', T.FACT.improved, 2));
    if (facts.lastassist) { v.at = at(facts.lastassist); l = l.concat(cands('FACT.lastassist', T.FACT.lastassist, 2)); }
    if (!l.length) l = cands('GEN.g', T.GEN, 1);
    return fill(pick(c, pid, l).t, v);
  }
  // תבניות מאפיין לסיכום הערב, רק מה שמתאים למה שנרשם
  function postCands(ids, g, a) {
    var l = [];
    ids.forEach(function (id) { var o = T.POST[id]; if (!o) return; Object.keys(o).forEach(function (w) {
      var fit = w === 'g' ? g > 0 : w === 'a' ? a > 0 : w === 'i' ? g + a > 0 : w === 'x' ? g > 0 && !a : g + a === 0;
      if (fit) l = l.concat(cands('POST.' + id + '.' + w, o[w], 2)); }); });
    return l;
  }
  var api = { LEVELS: LEVELS, levelN: levelN, rng: rng, fill: fill, gt: gt, at: at, wt: wt, stat: stat, names: names, ctx: ctx, cands: cands, pick: pick, playerPre: playerPre, postCands: postCands, traitsOf: P.forCommentary };
  if (node) module.exports = api; else root.HumorEngine = api;
})(typeof window !== 'undefined' ? window : {});
