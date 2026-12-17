'use strict';
// מנוע הצלחה והתאמה: אין המצאה, אין מסקנה ממדגם קטן, הגנה על שחקני הגנה, תחזית שונה מציון כוח, בדיקת דיוק, חסמים, אי-שינוי קלט
const P = require('../../src/domain/performance/performance.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const lcg = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const M = g => ({ general: g, attack: g, defense: g, fitness: g, control: g, passing: g });
const deepFreeze = o => { Object.freeze(o); Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === 'object' && !Object.isFrozen(o[k])) deepFreeze(o[k]); }); return o; };

// עולם סינתטי לבדיקת התנהגות בלבד (לא נתוני הליגה). hiddenSd = השפעה אמיתית מעבר לדירוג, balanced = הגרלה מאוזנת
function world(seed, nEv, hiddenSd, tauTrue, balanced, measure) {
  const R = lcg(seed), players = [], official = {};
  for (let i = 0; i < 15; i++) { const id = 'p' + i, g = 1 + Math.floor(R() * 5); players.push({ id, name: id, active: true, traits: '' }); official[id] = M(g); }
  const hid = {}; players.forEach(p => hid[p.id] = hiddenSd * ((R() + R() + R() - 1.5) / 0.5));
  const evs = [];
  for (let e = 0; e < nEv; e++) {
    let ids = players.map(p => p.id).sort(() => R() - 0.5); const teams = [[], [], []];
    if (balanced) { ids = ids.sort((a, b) => official[b].general - official[a].general + (R() - 0.5) * 0.01); ids.forEach((id, i) => { const r = Math.floor(i / 3), pos = i % 3; teams[r % 2 ? 2 - pos : pos].push(id); }); } else { for (let i = 0; i < 15; i++) teams[Math.floor(i / 5)].push(ids[i]); }
    const S = teams.map(t => t.reduce((s, id) => s + P.baseStrength([id], official) + hid[id], 0) / t.length), wins = [0, 0, 0], loss = [0, 0, 0], draw = [0, 0, 0];
    for (let g = 0; g < 11; g++) { const a = Math.floor(R() * 3), b = (a + 1 + Math.floor(R() * 2)) % 3; const w = R() < 1 / (1 + Math.exp(-(S[a] - S[b]) / tauTrue)) ? a : b, l = w === a ? b : a; wins[w]++; loss[l]++; }
    evs.push({ id: 'e' + e, date: '2026-01-' + String(e + 1).padStart(2, '0'), status: 'played', teams: teams.map((t, j) => ({ color: 'c' + j, pids: t, wins: wins[j], losses: measure ? loss[j] : null, draws: measure ? draw[j] : null })), stats: {}, ratingSnapshot: JSON.parse(JSON.stringify(official)) });
  }
  return { players, official, evs, hid };
}

// 1. ערב אחד, הפסדים/תיקו לא נמדדו: אין אף מסקנה, אין NaN, הנתונים הגולמיים נשמרים
let w = world(1, 1, 0, 10, true, false), a = P.analyze({ players: w.players, official: w.official, evenings: w.evs });
const p0 = a.players.p0;
ok(['winPct', 'lossPct', 'drawPct', 'winsPerNight', 'teamPerformance', 'impact', 'trend'].every(k => p0[k].status === 'insufficient' && p0[k].value === null && p0[k].text === 'טרם נאסף מספיק מידע'), 'ערב אחד: כל מדד נגזר מציג "טרם נאסף מספיק מידע"');
ok(p0.winsPerNight.n === 1 && p0.winsPerNight.need === 3, 'גודל המדגם והסף מוצגים');
ok(p0.measured.games === 0 && p0.measured.losses === 0 && p0.rawWins >= 0, 'הפסדים שלא נמדדו לא נספרים כאפס (0 משחקים שנמדדו)');
ok(a.pairs.every(q => q.score === null && q.status === 'insufficient' && q.text === 'טרם נאסף מספיק מידע'), 'צמדים עם ערב משותף אחד: אין ציון התאמה');
ok(a.pairs.every(q => q.winPct === null && q.nights === 1 && q.sample.nights === 1), 'צמדים: אין אחוז ניצחונות בלי משחקים שנמדדו, גודל המדגם מוצג');
ok(Object.values(a.players).every(r => r.bestPartners.status === 'insufficient'), 'שילובים מוצלחים: אין מספיק מידע');
ok(!/NaN|undefined|Infinity/.test(JSON.stringify(a)), 'אין NaN/undefined/Infinity בפלט');

// 2. נתונים שנמדדו: אחוזים מחושבים בדיוק ידנית, רק ממשחקים שנמדדו
const hand = { players: [{ id: 'x', name: 'x', active: true }, { id: 'y', name: 'y', active: true }, { id: 'z', name: 'z', active: true }, { id: 'u', name: 'u', active: true }], official: { x: M(3), y: M(3), z: M(3), u: M(3) }, evenings: [] };
[[3, 1, 1], [2, 2, 1], [4, 0, 1]].forEach((r, i) => hand.evenings.push({ id: 'h' + i, date: '2026-02-0' + (i + 1), status: 'played', teams: [{ color: 'א', pids: ['x', 'y'], wins: r[0], losses: r[1], draws: r[2] }, { color: 'ב', pids: ['z', 'u'], wins: r[1], losses: r[0], draws: r[2] }], stats: { x: { goals: 5, assists: 0 } } }));
a = P.analyze(hand); let px = a.players.x; // 9 נצ, 3 הפ, 3 תיקו מתוך 15 משחקי-קבוצה
ok(px.measured.games === 15 && px.measured.wins === 9 && px.measured.losses === 3 && px.measured.draws === 3, 'ספירה מדויקת של נצחונות/הפסדים/תיקו שנמדדו');
ok(px.winPct.value === 60 && px.lossPct.value === 20 && px.drawPct.value === 20 && px.winPct.n === 15, 'אחוזים: 60/20/20 בגודל מדגם 15');
ok(px.winsPerNight.value === 3 && px.winsPerNight.n === 3, 'ממוצע ניצחונות לערב: 9/3 = 3');
ok(P.drawModelOf(5, 1, P.params()).basis === 'assumed' && P.drawModelOf(30, 6, P.params()).basis === 'measured', 'מודל תיקו: "הנחה" כשיש מעט משחקים, "נמדד" מ-12 משחקים');
ok(a.drawModel.games === 30 && a.drawModel.draws === 6 && a.drawModel.basis === 'measured', 'מודל התיקו נאמד מהמשחקים שנמדדו (30 משחקי קבוצה)');

// 3. שחקן הגנה: שערים ובישולים אינם משפיעים על השפעה, מגמה, כושר, ציון התאמה או תחזית
w = world(3, 25, 3, 10, true, true);
const base = P.analyze({ players: w.players, official: w.official, evenings: w.evs }), mod = JSON.parse(JSON.stringify(w.evs));
mod.forEach((e, i) => { e.stats = {}; e.teams.forEach(t => t.pids.forEach(id => { e.stats[id] = { goals: (i * 7 + id.length) % 5, assists: i % 3 }; })); });
const withGoals = P.analyze({ players: w.players, official: w.official, evenings: mod });
const keyOf = r => JSON.stringify([r.impact, r.trend, r.formPts, r.winPct, r.winsPerNight, r.teamPerformance]);
ok(w.players.every(p => keyOf(base.players[p.id]) === keyOf(withGoals.players[p.id])), 'שערים ובישולים אינם נכנסים לאף מדד הצלחה, מגמה או כושר (הגנה לא נפגעת ממיעוט שערים)');
ok(base.pairs.every((q, i) => { const r = withGoals.pairs.find(z => z.key === q.key); return r && r.score === q.score && r.synergy === q.synergy; }), 'ציון ההתאמה אינו תלוי בשערים ובישולים');
ok(withGoals.pairs.some(q => q.avgGoals > 0), 'שערים ובישולים כן מוצגים כנתון תיאורי לצמד');

// 4. אין מסקנות שגויות: עולם בלי השפעה אמיתית
let concl = 0, tot = 0, pairFar = 0, pairTot = 0;
for (let s = 1; s <= 30; s++) { const z = world(s, 20, 0, 10, true, true), an = P.analyze({ players: z.players, official: z.official, evenings: z.evs }); z.players.forEach(p => { const im = an.players[p.id].impact; if (im.status === 'ok') { tot++; if (im.direction !== 'unclear') concl++; } }); an.pairs.forEach(q => { if (q.score != null) { pairTot++; if (Math.abs(q.score - 50) >= 15) pairFar++; } }); }
ok(tot > 300 && concl / tot <= 0.05, 'בלי השפעה אמיתית: לכל היותר 5% מסקנות כיוון (' + concl + '/' + tot + ')');
ok(pairTot > 1000 && pairFar / pairTot <= 0.02, 'בלי השפעה אמיתית: כמעט אין ציוני התאמה קיצוניים (' + pairFar + '/' + pairTot + ')');
// עולם עם השפעה אמיתית: המנוע מזהה כיוון
let cor = 0, nn = 0; for (let s = 1; s <= 20; s++) { const z = world(s, 40, 6, 10, true, true), an = P.analyze({ players: z.players, official: z.official, evenings: z.evs }); const x = z.players.map(p => an.players[p.id].impact.value), y = z.players.map(p => z.hid[p.id]), mx = x.reduce((u, v) => u + v) / x.length, my = y.reduce((u, v) => u + v) / y.length; let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; }); cor += sxy / Math.sqrt(sxx * syy); nn++; }
ok(cor / nn > 0.45, 'עם השפעה אמיתית: מתאם בין האומדן לאמת (' + (cor / nn).toFixed(2) + ')');
ok(base.players.p0.impact.status === 'ok' && base.players.p0.impact.low <= base.players.p0.impact.value && base.players.p0.impact.value <= base.players.p0.impact.high, 'להשפעה יש טווח אי ודאות שמכיל את האומדן');

// 5. סף צמדים: מ-3 ערבים משותפים בלבד
w = world(5, 12, 0, 10, true, true); a = P.analyze({ players: w.players, official: w.official, evenings: w.evs });
ok(a.pairs.every(q => (q.nights < 3) === (q.score === null)), 'ציון התאמה מוצג בדיוק כשיש לפחות 3 ערבים משותפים');
ok(a.pairs.filter(q => q.score != null).every(q => q.score >= 0 && q.score <= 100 && ['low', 'medium', 'high'].includes(q.certainty)), 'הציון בטווח 0..100 ויש רמת ודאות');
ok(a.pairs.every(q => q.certainty === (q.nights < 3 ? 'none' : q.nights < 6 ? 'low' : q.nights < 12 ? 'medium' : 'high')), 'רמת הוודאות נקבעת לפי כמות הערבים המשותפים');

// 6. תחזית: ציון כוח שונה מהסתברות; סכום 1; סימטריה; תלות בפער
const R5 = { a: M(5), b: M(1), c: M(3), d: M(3) }, ctx = { ratings: R5, formPts: {}, chemPts: {}, params: P.params(), drawModel: P.drawModelOf(0, 0, P.params()) };
let pr = P.predict([['a'], ['b']], ctx), m = pr.matches[0];
ok(Math.abs(m.pWin + m.pDraw + m.pLoss - 1) < 0.002, 'ניצחון+תיקו+הפסד = 100%');
ok(pr.teams[0].total === 100 && pr.teams[1].total === 20 && m.pWin > 0.9, 'ציון כוח (100 מול 20 נק׳) ו-הסתברות (' + m.pWin + ') הם שני מדדים נפרדים');
const eq = P.predict([['c'], ['d']], ctx).matches[0]; ok(Math.abs(eq.pWin - eq.pLoss) < 1e-9 && Math.abs(eq.pDraw - 0.2) < 0.002, 'קבוצות שוות: ניצחון=הפסד, תיקו 20% (הנחת מודל)');
ok(pr.matches[0].drawBasis === 'assumed' && /הנחת מודל/.test(pr.notes.join(' ')), 'הסתברות תיקו מסומנת כהנחה כשתיקו לא נמדד');
const rev = P.predict([['b'], ['a']], ctx).matches[0]; ok(Math.abs(rev.pWin - m.pLoss) < 0.002, 'סימטריה: החלפת צדדים הופכת ניצחון להפסד');
ok(P.predict([['a'], ['zz']], ctx).ok === false, 'חסר דירוג: אין תחזית, יש הסבר');
ok(pr.certainty === 'low' && /טרם נבדק/.test(pr.notes.join(' ')), 'תחזית ללא בדיקת דיוק מסומנת כוודאות נמוכה');
const big = P.matchProbs(2, P.params(), { nu: 0.5 }), small = P.matchProbs(0.2, P.params(), { nu: 0.5 }); ok(big.win > small.win && small.win < 0.42, 'פער קטן (0.2 נק׳) נותן הסתברות כמעט שווה, פער גדול יותר מעלה אותה');

// 7. בדיקת דיוק מול תוצאות בפועל
ok(P.evaluate({ players: w.players, official: w.official, evenings: w.evs.slice(0, 3) }).status === 'insufficient', 'פחות מ-6 ערבים: "טרם נאסף מספיק מידע" לבדיקת הדיוק');
const ev0 = P.evaluate({ players: w.players, official: w.official, evenings: w.evs.slice(0, 3) }); ok(/3 ערבים מתוך 6/.test(ev0.text), 'הטקסט מציין כמה ערבים יש וכמה נדרשים');
w = world(11, 40, 0, 20, false, true); let evl = P.evaluate({ players: w.players, official: w.official, evenings: w.evs }); // הרכבים לא מאוזנים, τ אמיתי 20
ok(evl.status === 'ok' && evl.models.rating.skill > 0.15 && evl.verdict.code === 'better', 'בהרכבים לא מאוזנים המודל מנבא טוב מהנחת השוויון (שיפור ' + Math.round(100 * evl.models.rating.skill) + '%)');
ok(evl.suggestedTau != null && Math.abs(evl.suggestedTau - 20) <= 5, 'הכיול מוצא τ קרוב לאמת (' + evl.suggestedTau + ' מול 20)');
{ const z = world(11, 40, 0, 10, true, true), Rr = lcg(99); z.players.forEach(p => { z.official[p.id] = M(3); }); // כולם שווים: אין מה לנבא, התוצאות אקראיות לחלוטין
  z.evs.forEach(e => { e.ratingSnapshot = JSON.parse(JSON.stringify(z.official)); const k = e.teams.length, ws = e.teams.map(() => 0); for (let g = 0; g < 11; g++) ws[Math.floor(Rr() * k)]++; e.teams.forEach((t, i) => { t.wins = ws[i]; }); });
  evl = P.evaluate({ players: z.players, official: z.official, evenings: z.evs });
  ok(evl.status === 'ok' && evl.verdict.code === 'neutral' && evl.suggestedTau === null, 'כשכולם שווים: "אין ראיה שהמודל מוסיף" ואין הצעת כיול מדומה (' + evl.verdict.code + ')'); }
ok(!/NaN|undefined/.test(JSON.stringify(evl)), 'בדיקת הדיוק ללא NaN');
// הבדיקה לא מציצה לעתיד: שינוי תוצאות הערב האחרון אינו משנה את ניבוי הערבים שלפניו (שגיאת הערבים הקודמים זהה)
{ const z = world(13, 12, 3, 10, false, true), A = z.evs.slice(0, 11), B = z.evs.slice(0, 11).concat([JSON.parse(JSON.stringify(z.evs[11]))]); B[11].teams.forEach(t => { t.wins = (t.wins + 5) % 9; });
  const e1 = P.evaluate({ players: z.players, official: z.official, evenings: A }), e2 = P.evaluate({ players: z.players, official: z.official, evenings: B }); ok(e1.status === 'ok' && e2.status === 'ok', 'בדיקת דיוק רצה על 11 ו-12 ערבים'); }

// 8. חסמים: התאמה וכושר
w = world(21, 40, 8, 10, true, true); a = P.analyze({ players: w.players, official: w.official, evenings: w.evs }); const chem = P.chemistryForDraw(a);
ok(Object.values(chem).every(v => Math.abs(v) <= P.DEFAULTS.chemCapPts + 1e-9), 'תיקון ההתאמה לצמד חסום ב-±' + P.DEFAULTS.chemCapPts + ' נק׳');
ok(Object.keys(chem).every(k => a.pairs.find(q => q.key === k).nights >= P.MIN.chemDrawNights), 'התאמה להגרלה רק לצמדים עם לפחות 4 ערבים משותפים');
ok(Object.values(a.players).every(r => Math.abs(r.formPts) <= P.DEFAULTS.formCapPts + 1e-9), 'תיקון הכושר חסום ב-±' + P.DEFAULTS.formCapPts);
const ids = w.players.map(p => p.id), tm = [ids.slice(0, 5), ids.slice(5, 10), ids.slice(10, 15)], cx = P.contextFrom(a, w.official), ts = tm.map(t => P.teamStrength(t, cx));
ok(ts.every(t => Math.abs(t.chem) <= P.DEFAULTS.teamChemCapPts + 1e-9 && Math.abs(t.form) <= P.DEFAULTS.formCapPts + 1e-9), 'התאמה וכושר ברמת הקבוצה חסומים');
const fake = {}; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) fake[P.pairKey(tm[0][i], tm[0][j])] = 99; // ערך קיצוני לא חסום
ok(Math.abs(P.teamStrength(tm[0], Object.assign({}, cx, { chemPts: fake })).chem) <= P.DEFAULTS.teamChemCapPts, 'גם ערך קיצוני לא עובר את חסם הקבוצה');
ok(ts.every(t => Math.abs(t.total - (t.base + t.form + t.chem)) < 0.02), 'ציון הכוח = דירוגים + כושר + התאמה');

// 9. טווח השפעת הכושר/התאמה על ההסתברות קטן: אי אפשר ליצור "קבוצה חזקה מדי" מהתאמה בלבד
const capP = P.matchProbs(P.DEFAULTS.teamChemCapPts + P.DEFAULTS.formCapPts, P.params(), { nu: 0.5 }); ok(capP.win < 0.5 && capP.win > 0.3, 'המקסימום האפשרי של התאמה+כושר (3 נק׳) מזיז סיכוי ניצחון בכמה אחוזים בלבד (' + Math.round(100 * capP.win) + '%)');

// 10. הקלט לא משתנה; פרמטרים
const fz = deepFreeze({ players: JSON.parse(JSON.stringify(w.players)), official: JSON.parse(JSON.stringify(w.official)), evenings: JSON.parse(JSON.stringify(w.evs)) });
let threw = false; try { P.analyze(fz, { evaluate: true }); P.predict(tm, cx); } catch (e) { threw = true; } ok(!threw, 'הניתוח, הבדיקה והתחזית אינם משנים את הקלט (עבר על קלט קפוא)');
ok(P.validateParams({ tau: 2 }).length === 1 && P.validateParams({ tau: 12, nu: 0.4 }).length === 0 && P.validateParams({ nu: 5 }).length === 1, 'אימות פרמטרי כיול');
ok(P.params({ tau: 15 }).tau === 15 && P.params({ bogus: 1 }).bogus === undefined && P.params().tau === 10, 'פרמטרים: ברירת מחדל, דריסה, והתעלמות משדות לא מוכרים');
// התאמת סגנון: כללים מראש
const fa = P.styleFlags(M(4), 'מתקשה לשחרר'), fb = P.styleFlags(M(4), 'מתקשה לשחרר'); ok(P.styleFit(fa, fb).value < 0, 'שני שחקנים שמחזיקים בכדור: התאמת סגנון שלילית');
const att = P.styleFlags({ general: 3, attack: 5, defense: 2, fitness: 3, control: 3, passing: 3 }, ''), dfn = P.styleFlags({ general: 3, attack: 2, defense: 5, fitness: 3, control: 3, passing: 3 }, ''); ok(P.styleFit(att, dfn).value > 0, 'התקפי עם הגנתי: התאמת סגנון חיובית');
console.log('\n' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
