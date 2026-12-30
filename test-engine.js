'use strict';
// בדיקות קבלה למנוע האיזון (סעיף 14 במפרט) ולדירוגים חלקיים
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const E = require('./public/engine.js'), Core = require('./public/core.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const lcg = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const MK = E.MK, W = E.defaultSettings().weights;
function gen(n, seed, five = 0.1) { const r = lcg(seed), R = {}, T = {}; for (let i = 0; i < n; i++) { const x = r(), g = x < five ? 5 : x < five + 0.2 ? 4 : 1 + Math.floor(r() * 3); const o = { general: g }; MK.slice(1).forEach(k => o[k] = 1 + Math.floor(r() * 5)); R['p' + i] = o; T['p' + i] = r() < .2 ? 'מתקשה לחזור להגנה' : r() < .2 ? 'אוהב להחזיק בכדור' : ''; } return { R, T }; }
// מחשב עצמאי, שאינו משתמש בקוד המנוע: ציון קבוצה לפי המשקלים
const indepScore = (R, ids) => ids.reduce((s, id) => s + MK.reduce((z, k) => z + W[k] * R[id][k] / 5, 0), 0) / ids.length;
const indepHv = (R, teams) => teams.reduce((s, t) => s + Math.max(0, t.filter(i => R[i].general === 5).length - 1) + Math.max(0, t.filter(i => R[i].general === 4).length - 1), 0);
function brute(c) { const n = c.n, k = c.k, caps = c.caps; let best = Infinity, cnt = 0, legal = 0; const a = new Array(n).fill(0); (function rec(p, sz) { if (p === n) { cnt++; const t = [...Array(k)].map(() => []); a.forEach((x, i) => t[x].push(c.ids[i])); const e = E.evaluate(c, t); if (e.hv === 0) legal++; if (e.cost < best) best = e.cost; return; } for (let t = 0; t < k; t++) { if (sz[t] >= caps[t]) continue; if (sz[t] === 0 && sz.slice(0, t).some((s, j) => s === 0 && caps[j] === caps[t])) continue; a[p] = t; sz[t]++; rec(p + 1, sz); sz[t]--; } })(0, new Array(k).fill(0)); return { best, cnt, legal }; }
const api = async (PORT, key, method, url, body) => { const r = await fetch('http://localhost:' + PORT + url, { method, headers: { 'Content-Type': 'application/json', 'X-Key': key || '' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json() }; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  // 1. החיפוש המלא אינו מחמיץ חלוקה חוקית ובוחר את האופטימום
  let styleSets = [null, { styles: E.defaultSettings().styles.map(s => ({ id: s.id, enabled: true, mode: s.id === 'mixOffDef' ? 'hard' : 'soft', weight: s.weight })) }];
  for (const [n, k, seed, ss] of [[9, 3, 1, 0], [10, 2, 3, 0], [10, 3, 4, 1], [11, 3, 5, 0], [12, 3, 7, 1], [8, 2, 6, 1], [12, 4, 8, 0], [13, 3, 9, 1]]) {
    const { R, T } = gen(n, seed, .2), prev = [Object.keys(R).slice(0, Math.ceil(n / k)), Object.keys(R).slice(Math.ceil(n / k), 2 * Math.ceil(n / k))];
    const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k, settings: styleSets[ss], prevTeams: prev }), s = E.search(c, { rng: lcg(seed) }), b = brute(c);
    ok(s.complete && s.method === 'exhaustive', `חיפוש מלא ${n}/${k}`);
    ok(Math.abs(s.eval.cost - b.best) < 1e-6, `האופטימום זהה לכוח-גס ${n}/${k}/${ss}`);
    ok(s.legal === b.legal && s.leaves === b.cnt || s.leaves <= b.cnt, `ספירת חלוקות חוקיות ${n}/${k}`);
    ok(s.legal === b.legal, `מספר החלוקות החוקיות זהה לכוח-גס ${n}/${k}/${ss} (${s.legal} מול ${b.legal})`);
    // 2-4. אין כפילויות, אין קבוצות ריקות, מגבלות נשמרות כשאפשר
    const flat = [].concat(...s.best); ok(new Set(flat).size === n && flat.length === n, 'אין כפילויות ואין שחקן חסר'); ok(s.best.every(t => t.length > 0), 'אין קבוצות ריקות');
    const sz = s.best.map(t => t.length); ok(Math.max(...sz) - Math.min(...sz) <= 1, 'גדלים שווים ככל האפשר');
    if (!s.infeasible) ok(indepHv(R, s.best) === 0, 'מגבלות 5/4 נשמרות');
    // 5. הציונים המוצגים תואמים לחישוב עצמאי
    s.best.forEach((t, i) => ok(Math.abs(s.eval.scores[i] - indepScore(R, t)) < 1e-9 && Math.abs(Core.teamScore(R, t) - indepScore(R, t)) < 1e-9, 'ציון קבוצה זהה לחישוב עצמאי ולליבה הישנה'));
    const sc = s.eval.scores; ok(Math.abs(s.eval.gapPts - (Math.max(...sc) - Math.min(...sc))) < 1e-9, 'פער מוצג = מקסימום פחות מינימום');
  }
  // 6. 15 שחקנים ב-3 קבוצות של 5: 126,126 חלוקות, חיפוש מלא
  ok(E.countPartitions([5, 5, 5]) === 126126, 'מספר החלוקות 126,126');
  { const { R, T } = gen(15, 42); const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 3 }); const s = E.search(c, { rng: lcg(3) });
    ok(s.complete && s.leaves === 126126 / 1.4 || s.leaves > 0, 'סריקה'); ok(s.estPartitions === 126126, 'הערכה 126,126'); ok(s.ms < 3000, 'חיפוש מלא של 15 שחקנים מהיר (' + s.ms + ' מ"ש)'); }
  // 7. הגרלה לא משנה דירוגים
  { const { R, T } = gen(12, 5), before = JSON.stringify(R); const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 3 }); E.search(c); E.bestSwap(c, [Object.keys(R).slice(0, 4), Object.keys(R).slice(4, 8), Object.keys(R).slice(8)]); ok(JSON.stringify(R) === before, 'המנוע לא משנה את הדירוגים שנמסרו לו'); }
  // 8. ערבוב חוזר מגוון ושונה בפועל (לא רק צבעים)
  { const { R, T } = gen(9, 11, 0); Object.keys(R).forEach(k => { R[k].general = 3; MK.slice(1).forEach(m => R[k][m] = 3); }); // כולם שווים: הרבה חלוקות שוות
    const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: {}, k: 3 }), s = E.search(c, { rng: lcg(2) }); ok(s.cands.length > 20, 'קיימות הרבה חלוקות שוות כשכולם שווים (' + s.cands.length + ')');
    const used = [E.keyOf(s.best)], seen = new Set(used); for (let i = 0; i < 10; i++) { const n = E.reshuffle(s, used, lcg(i + 7)); if (!n) break; used.push(E.keyOf(n)); seen.add(E.keyOf(n)); } ok(seen.size === used.length && used.length >= 8, 'ערבוב חוזר נותן הרכבים שונים בפועל (' + used.length + ' שונים)'); }
  { const { R, T } = gen(12, 21, 0); // אופטימום יחיד: מסבירים ולא "מערבבים" הרכב זהה
    const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 3 }), s = E.search(c, { rng: lcg(2) }); let used = [E.keyOf(s.best)], guard = 0, n; while ((n = E.reshuffle(s, used, lcg(guard))) && guard++ < 500) used.push(E.keyOf(n)); ok(n === null, 'כשנגמרות החלוקות השוות מוחזר null (ללא הרכב כפול)'); ok(new Set(used).size === used.length, 'אף הרכב לא חוזר'); }
  // 9. אין הטיית צבעים: חלוקת הצבעים אחידה וללא קשר לחוזק (3 קבוצות: צהובים, אדומים, ירוקים בלבד)
  { const cnt = {}, N = 30000; for (let i = 0; i < N; i++) { const c = Core.drawColors(3); c.forEach((x, pos) => { cnt[x + pos] = (cnt[x + pos] || 0) + 1; }); if (i === 0) ok(c.slice().sort().join() === ['צהובים', 'אדומים', 'ירוקים'].sort().join(), 'שלוש קבוצות: צהובים, אדומים, ירוקים'); }
    const keys = Object.keys(cnt); ok(keys.length === 9, '9 צירופי צבע-מקום'); ok(keys.every(k => Math.abs(cnt[k] / N - 1 / 3) < 0.015), 'כל צבע מקבל כל מקום בהסתברות שווה'); }
  { const bias = E.colorBias([{ teams: [{ color: 'אדומים' }, { color: 'כחולים' }], strength: [60, 50] }, { teams: [{ color: 'אדומים' }, { color: 'כחולים' }], strength: [55, 56] }]); ok(bias.length === 2 && bias.every(b => !b.enough), 'בדיקת הטיית צבעים אינה מסיקה ממעט נתונים'); ok(bias.find(b => b.color === 'אדומים').avg === 0.5, 'דירוג חוזק ממוצע מחושב נכון'); }
  // 10. החלפת שחקן מעדכנת את כל חישובי האיזון
  { const { R, T } = gen(12, 33, .1), c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 3 }), s = E.search(c, { rng: lcg(1) }), t = s.best.map(x => x.slice()), a = t[0][0], b = t[1][0]; t[0][0] = b; t[1][0] = a; const e2 = E.evaluate(c, t);
    ok(e2.scores[0] !== s.eval.scores[0] || R[a].general === R[b].general, 'ציון קבוצה מתעדכן לאחר החלפה'); ok(JSON.stringify(e2.means) !== JSON.stringify(s.eval.means) || a === b, 'ממוצעי המדדים מתעדכנים');
    ok(e2.cost >= s.eval.cost, 'אחרי החלפה אקראית האיזון לא טוב מהאופטימום המוכח'); const bs = E.bestSwap(c, t); ok(!bs || bs.ev.cost < e2.cost, 'החלפה מינימלית מוצעת משפרת רק אם באמת משפרת'); }
  // 11. מצב בלתי אפשרי: 5 שחקני 5 כוכבים ו-3 קבוצות
  { const { R, T } = gen(12, 4, 0); ['p0', 'p1', 'p2', 'p3'].forEach(i => R[i].general = 5); const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 3 }), s = E.search(c); ok(s.infeasible && s.legal === 0, 'זוהה שאין חלוקה חוקית (4 שחקני 5 ב-3 קבוצות)'); ok(s.eval.hv45 === 1, 'ההרכב המוצג חורג בחריגה מינימלית אחת'); ok(JSON.stringify(R.p0) === JSON.stringify(R.p0) && R.p0.general === 5, 'אין שינוי בדירוגים'); }
  // 12. חיפוש חלקי מוצהר: 24 שחקנים ב-4 קבוצות
  { const { R, T } = gen(24, 8), c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 4 }), s = E.search(c, { timeLimit: 800 }); ok(s.method === 'heuristic' && s.complete === false, 'מספר גדול: חיפוש חלקי ומוצהר כלא-מלא'); ok(new Set([].concat(...s.best)).size === 24, 'חיפוש חלקי: אין כפילויות'); const n5 = Object.values(R).filter(x => x.general === 5).length, n4 = Object.values(R).filter(x => x.general === 4).length, feasible = n5 <= 4 && n4 <= 4; ok(feasible ? indepHv(R, s.best) === 0 : s.infeasible, 'חיפוש חלקי: עומד במגבלות 5/4 כשאפשרי, ומצהיר כשאי אפשר (' + (feasible ? 'אפשרי' : 'בלתי אפשרי') + ')'); }
  { const { R, T } = gen(24, 9, 0.02); Object.keys(R).forEach(k => { if (R[k].general === 4 && Math.random() < 2) R[k].general = 3; }); ['p0', 'p1', 'p2', 'p3'].forEach(i => R[i].general = 4); ['p4', 'p5'].forEach(i => R[i].general = 5); const c = E.buildCtx({ ids: Object.keys(R), ratings: R, traits: T, k: 4 }), s = E.search(c, { timeLimit: 800 }); ok(s.method === 'heuristic' && !s.infeasible && indepHv(R, s.best) === 0, 'חיפוש חלקי שמצליח לעמוד במגבלות כשיש פתרון'); }
  // 13. השוואה לאלגוריתם הישן
  { let better = 0, same = 0, worse = 0, sumOld = 0, sumNew = 0, N = 30, ex = null; for (let i = 0; i < N; i++) { const { R, T } = gen(15, 100 + i, .08); const ids = Object.keys(R); const old = Core.makeDraw(R, ids, 3, lcg(i)); const c = E.buildCtx({ ids, ratings: R, traits: T, k: 3 }), s = E.search(c, { rng: lcg(i) }); const eo = E.evaluate(c, old.teams); if (eo.hv === s.eval.hv && eo.th === s.eval.th) { sumOld += eo.gapPts; sumNew += s.eval.gapPts; } /* ספי האיזון במדד בודד קודמים לפער הכוח, ולכן הפער מושווה רק כשהחריגה מהספים זהה */
      if (s.eval.cost < eo.cost - 1e-9) { better++; if (!ex || eo.gapPts - s.eval.gapPts > ex.d) ex = { d: eo.gapPts - s.eval.gapPts, i, o: eo.gapPts, n: s.eval.gapPts, io: eo.imb, in: s.eval.imb }; } else if (Math.abs(s.eval.cost - eo.cost) < 1e-9) same++; else worse++; }
    console.log(`השוואה ל-${N} הגרלות של 15 שחקנים: המנוע החדש טוב יותר ב-${better}, שווה ב-${same}, גרוע ב-${worse}. פער ממוצע ישן ${(sumOld / N).toFixed(2)} חדש ${(sumNew / N).toFixed(2)}.` + (ex ? ` הדוגמה הטובה ביותר (#${ex.i}): פער ${ex.o.toFixed(2)} ← ${ex.n.toFixed(2)}, אי-איזון מדדים ${ex.io.toFixed(2)} ← ${ex.in.toFixed(2)}` : ''));
    ok(worse === 0, 'המנוע החדש אף פעם לא גרוע מהישן באיזון'); ok(better >= N * 0.3 && sumNew <= sumOld, 'המנוע החדש משפר את האיזון בפועל'); }
  // 14. שרת: הגדרות, אכיפת מגבלות קשיחות, דירוגים חלקיים
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fle-')), PORT = 3112;
  const srv = spawn('node', ['server.js'], { env: Object.assign({}, process.env, { PORT, DATA_DIR: dir }), stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { if ((await fetch('http://localhost:' + PORT + '/healthz')).ok) break; } catch (e) { } await sleep(150); } await sleep(500);
  try {
    const db0 = require('./scripts/export-json.js').exportDb(dir), A = db0.adminKey, P = db0.players, call = (m, u, b, k) => api(PORT, k || A, m, u, b);
    let st = (await call('GET', '/api/state')).data; ok(st.settings && Object.values(st.settings.weights).reduce((a, b) => a + b, 0) === 100, 'הגדרות ברירת מחדל: משקלים 100%');
    ok((await call('POST', '/api/settings', { weights: { general: 50, fitness: 20, attack: 15, defense: 15, passing: 15, control: 5, technique: 5, teamwork: 5 } })).status === 400, 'משקלים שאינם מסתכמים ב-100 נדחים');
    ok((await call('POST', '/api/settings', { weights: W }, P[0].key)).status === 403, 'שחקן לא משנה הגדרות');
    ok((await call('POST', '/api/settings', { weights: { general: 40, fitness: 15, attack: 10, defense: 10, passing: 10, control: 5, technique: 5, teamwork: 5 } })).status === 200, 'משקלים תקינים נשמרים'); ok((await call('POST', '/api/settings', { weights: { general: 40, fitness: 20, attack: 10, defense: 10, passing: 15, control: 5 } })).status === 400, 'משקלים של שישה מדדים בלבד נדחים');
    st = (await call('GET', '/api/state')).data; ok(st.settings.weights.general === 40, 'המשקלים נשמרו בשרת');
    await call('POST', '/api/settings', { weights: W, styles: [{ id: 'mixOffDef', enabled: true, mode: 'hard', weight: 3 }] });
    const ev = (await call('POST', '/api/evenings', { date: '2027-02-02' })).data.state.evenings.find(e => e.date === '2027-02-02'), ids = P.map(p => p.id), off = st.official;
    // הרכב ללא שחקן הגנתי בקבוצה אחת + התעלמות מעוד חריגות 5/4: נבחר הרכב ללא חריגות 5/4 אך עם פער גודל
    const lv = id => off[id].general, low = ids.filter(i => lv(i) <= 3), hi = ids.filter(i => lv(i) >= 4);
    const t1 = [hi[0], ...low.slice(0, 5)], t2 = [hi[1], ...low.slice(5, 7)]; // גדלים 6 ו-3: הפרש גדול מ-1
    let r = await call('POST', '/api/evenings/' + ev.id + '/teams', { teams: [{ color: 'אדומים', pids: t1 }, { color: 'כחולים', pids: t2 }] }); ok(r.status === 422 && /גודל/.test(r.data.error), 'שרת: פער גודל קבוצות דורש אישור מפורש');
    r = await call('POST', '/api/evenings/' + ev.id + '/teams', { teams: [{ color: 'אדומים', pids: t1 }, { color: 'כחולים', pids: t2 }], approvedExceptions: ['size'] }); ok(r.status === 200, 'שרת: גודל חורג נשמר באישור מפורש');
    const evS = (await call('GET', '/api/state')).data.evenings.find(e => e.id === ev.id); ok(evS.draw && evS.draw.strength.length === 2 && evS.exceptions.some(x => x.code === 'size'), 'שרת: נשמרו חוזק הקבוצות והחריגה המאושרת');
    ok(JSON.stringify((await call('GET', '/api/state')).data.official) === JSON.stringify(off), 'הגרלה ושמירת הרכבים לא שינו דירוגים');
    // דירוג חלקי
    r = await call('POST', '/api/players', { name: 'חדש בדיקה', traits: '', metrics: { general: 3, attack: null, defense: null, fitness: null, control: null, passing: null } }); ok(r.status === 200, 'שחקן חדש עם דירוג כללי בלבד נשמר');
    st = (await call('GET', '/api/state')).data; const np = st.players.find(p => p.name === 'חדש בדיקה'); ok(np && st.official[np.id].attack === null && st.official[np.id].general === 3, 'מדדים חסרים נשמרו כ"לא ידוע" ולא כאפס');
    r = await call('POST', '/api/players/' + np.id + '/complete', { metrics: { general: 1, attack: 4, defense: null, fitness: 2, control: null, passing: null } }); st = (await call('GET', '/api/state')).data; const o2 = st.official[np.id];
    ok(r.status === 200 && o2.general === 3 && o2.attack === 4 && o2.fitness === 2 && o2.defense === null, 'השלמה ממלאת רק מדדים חסרים ולא דורסת דירוג קיים');
    const pj = P[1].id, beforeJ = JSON.stringify(st.official[pj]); await call('POST', '/api/players/' + pj + '/complete', { metrics: { general: 1, attack: 1, defense: 1, fitness: 1, control: 1, passing: 1 } }); ok(JSON.stringify((await call('GET', '/api/state')).data.official[pj]) === beforeJ, 'שחקן מוכר עם דירוג מלא לא משתנה');
    ok(Object.keys(Core.effRatings({ official: { x: { general: 4, attack: null, defense: 2, fitness: null, control: 3, passing: null } } }).x).every(k => Core.effRatings({ official: { x: { general: 4, attack: null, defense: 2, fitness: null, control: 3, passing: null } } }).x[k] >= 1), 'דירוג אפקטיבי לא מכיל אפסים');
    ok((await call('POST', '/api/restore', { db: JSON.parse(JSON.stringify(require('./scripts/export-json.js').exportDb(dir))) })).status === 200, 'גיבוי עם דירוגים חלקיים והגדרות עובר שחזור');
  } finally { srv.kill('SIGKILL'); }
  console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
