'use strict';
// התאמה בין שחקנים במנוע ההגרלה: שובר שוויון בלבד. אינה פוגעת באיזון הדירוגים ואינה מקרבת שילוב מצליח
const E = require('../../src/domain/team-draw/engine.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const lcg = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
function gen(n, seed) { const r = lcg(seed), R = {}; for (let i = 0; i < n; i++) { const g = 1 + Math.floor(r() * 4), m = () => Math.max(1, Math.min(5, g + Math.floor(r() * 3) - 1)); R['p' + i] = { general: g, attack: m(), defense: m(), fitness: m(), control: m(), passing: m() }; } return R; }
let moreBal = 0, trials = 0, sameRaw = 0, chemUsed = 0;
for (let seed = 1; seed <= 12; seed++) {
  const n = 12, k = 3, R = gen(n, seed), ids = Object.keys(R), r2 = lcg(seed * 77), chem = {};
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) chem[ids[i] + '|' + ids[j]] = (r2() - 0.5) * 4; // ערכים גדולים, אבל הקוד חוסם
  const c0 = E.buildCtx({ ids, ratings: R, k }), c1 = E.buildCtx({ ids, ratings: R, k, chem, chemCap: 1.5 });
  const a = E.search(c0, { rng: lcg(5), timeLimit: 20000 }), b = E.search(c1, { rng: lcg(5), timeLimit: 20000 });
  trials++;
  if (Math.abs(a.eval.cost - b.eval.cost) < 1e-9 && Math.abs(a.eval.gapPts - b.eval.gapPts) < 1e-12) sameRaw++;
  if (b.chemUsed) chemUsed++;
  const e0 = E.evaluate(c1, a.best); if (b.eval.predGapPts <= e0.predGapPts + 1e-9) moreBal++;
  ok(b.complete && a.complete, 'חיפוש מלא (' + seed + ')');
}
ok(sameRaw === trials, 'עם התאמה: עלות האיזון ופער הדירוגים זהים בדיוק לבלי התאמה (' + sameRaw + '/' + trials + ')');
ok(chemUsed === trials, 'ההתאמה סומנה כמשמשת בתוצאה');
ok(moreBal === trials, 'בין הרכבים שקולים נבחר זה עם פער הכוח הצפוי הקטן ביותר, בכל ' + trials + ' הניסיונות');
// ביטול המנגנון הישן: synergy בקלט אינו משנה כלום
{ const R = gen(12, 3), ids = Object.keys(R), syn = {}; ids.forEach((x, i) => ids.forEach((y, j) => { if (i < j) syn[x + '|' + y] = 5; }));
  const a = E.search(E.buildCtx({ ids, ratings: R, k: 3 }), { rng: lcg(9) }), b = E.search(E.buildCtx({ ids, ratings: R, k: 3, synergy: syn }), { rng: lcg(9) });
  ok(E.keyOf(a.best) === E.keyOf(b.best), 'בונוס השילוב הישן (שיעור ניצחונות גולמי) בוטל: אינו משפיע על ההגרלה'); }
// חסם: ערכי התאמה קיצוניים לא מזיזים את הכוח הצפוי מעבר לחסם
{ const R = gen(9, 4), ids = Object.keys(R), chem = {}; ids.forEach((x, i) => ids.forEach((y, j) => { if (i < j) chem[x + '|' + y] = 50; }));
  const c = E.buildCtx({ ids, ratings: R, k: 3, chem, chemCap: 1.5 }), t = [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6, 9)], ev = E.evaluate(c, t);
  ok(ev.predScores.every((p, i) => Math.abs(p - ev.scores[i]) <= 1.5 + 1e-9), 'התאמה קיצונית חסומה ב-±1.5 נק׳ לכל קבוצה'); }
// בלי נתוני התאמה: אין שינוי התנהגות (predGap=null)
{ const R = gen(9, 4), ids = Object.keys(R), c = E.buildCtx({ ids, ratings: R, k: 3 }); ok(E.evaluate(c, [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6, 9)]).predGapPts === null, 'בלי נתוני התאמה אין חישוב צפוי'); }
console.log('\n' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
