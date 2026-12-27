'use strict';
// V3.2: שמונה מדדים, הגירה, המלצות ואישור מנהל, והדירוג הלומד במנוע האיזון. דרך הליבה ומסד הנתונים. נתונים סינתטיים בלבד.
const fs = require('fs'), path = require('path'), os = require('os'), pub = f => require('../../public/' + f + '.js');
const Core = pub('core'), Eng = pub('engine'), { league } = require('../helpers/synth.js');
const { openRepo } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const STAR = 's08';
function mkDb(opt) { // ליגה סינתטית בתוך מסד ריק: בלי שחקני הזריעה
  const L = league(opt), db = Core.newDb(); db.players = L.players.map((p, i) => Object.assign({ key: 'synthkey' + String(1000 + i), created: '2027-01-01T00:00:00.000Z' }, p));
  db.official = L.official; db.ratingHistory = []; db.evenings = L.evenings; db.submissions = []; db.dismissed = []; db.settings.legacyPassing = {}; db.rev++; return db;
}
const mkCall = (db, repo) => (key, m, u, b) => { const r = Core.handle(db, m, u, key, b || {}); if (r.save && repo) repo.save(db); return r; };

// --- הגירה: מסד חדש ושדרוג גיבוי ישן של שישה מדדים ---
{ const db = Core.newDb(), ids = Object.keys(db.official);
  ok(Core.MKEYS.length === 8 && Core.METRICS.some(m => m[0] === 'technique') && Core.METRICS.some(m => m[0] === 'teamwork'), 'שמונה מדדים בליבה');
  ok(Core.METRICS.find(m => m[0] === 'passing')[1] === 'מסירות', 'מסירות היא מדד נפרד מקבוצתיות');
  ok(ids.every(i => db.official[i].technique === null && db.official[i].teamwork === null), 'טכניקה וקבוצתיות אינן מומצאות');
  ok(db.settings.abilities === 8 && ids.filter(i => db.official[i].passing != null).every(i => db.settings.legacyPassing[i]), 'המדד המשולב הישן מסומן כמקור קודם למסירות');
  const old = JSON.parse(JSON.stringify(db)); Object.values(old.official).forEach(o => { delete o.technique; delete o.teamwork; }); delete old.settings.abilities; delete old.settings.legacyPassing; old.settings.weights = { general: 30, fitness: 20, attack: 15, defense: 15, passing: 15, control: 5 };
  const six = JSON.stringify(Object.keys(old.official).sort().map(i => ['general', 'attack', 'defense', 'fitness', 'control', 'passing'].map(k => old.official[i][k])));
  const call = mkCall(db), r = call(db.adminKey, 'POST', '/api/restore', { db: old });
  ok(r.status === 200, 'גיבוי ישן של שישה מדדים משוחזר (' + r.status + (r.data.error ? ' ' + r.data.error : '') + ')');
  const st = call(db.adminKey, 'GET', '/api/state').data;
  ok(JSON.stringify(Object.keys(st.official).sort().map(i => ['general', 'attack', 'defense', 'fitness', 'control', 'passing'].map(k => st.official[i][k]))) === six, 'כל הדירוגים הישנים נשמרו במלואם אחרי השדרוג');
  ok(Object.values(st.official).every(o => o.technique === null && o.teamwork === null) && st.settings.weights.technique === 5 && st.settings.weights.teamwork === 10 && Object.values(st.settings.weights).reduce((a, b) => a + b, 0) === 100, 'משקלי הפתיחה החדשים: שמונה מדדים, 100%');
  ok(st.learning.missing.length === Object.keys(st.official).length && st.learning.missing.every(x => x.missing.includes('technique') && x.missing.includes('teamwork')), 'מסך ההשלמה מציג את כל מי שחסרים לו מדדים'); }

// --- אחסון: שמונה מדדים, חצאים ו-NULL ---
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-learn-')), repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed), call = mkCall(db, repo), A = db.adminKey, p = db.players[0].id;
  const m = Object.assign({}, db.official[p], { technique: 4.5, teamwork: 0.5 });
  ok(call(A, 'PUT', '/api/players/' + p + '/rating', { metrics: m }).status === 200, 'דירוג בשמונה מדדים נשמר');
  ok(call(A, 'PUT', '/api/players/' + db.players[1].id + '/rating', { metrics: Object.assign({}, db.official[db.players[1].id], { technique: 0, teamwork: '' }) }).status === 200 && db.official[db.players[1].id].technique === null, '0 או ריק בקלט נשמרים כלא ידוע');
  [5.5, 3.3, -1, 'x'].forEach(v => ok(call(A, 'PUT', '/api/players/' + p + '/rating', { metrics: Object.assign({}, m, { technique: v }) }).status === 400, 'דירוג טכניקה לא חוקי נדחה: ' + v));
  const d2 = openRepo(dir).load(Core.newDb, Core.ensureSeed); ok(d2.official[p].technique === 4.5 && d2.official[p].teamwork === 0.5 && d2.official[db.players[1].id].technique === null && d2.official[db.players[2].id].teamwork === null, 'חצאי כוכבים ו-NULL נשמרים ונטענים מהמסד');
  ok(!d2.settings.legacyPassing[p] && d2.settings.legacyPassing[db.players[2].id], 'שמירת דירוג מלא מסירה את סימון המקור המשולב לשחקן הזה בלבד');
  const q = db.players[3].id, was = JSON.stringify(db.official[q]);
  ok(call(A, 'POST', '/api/players/' + q + '/complete', { metrics: { technique: 3.5, general: 1 } }).status === 200 && db.official[q].technique === 3.5 && JSON.stringify(Object.assign({}, db.official[q], { technique: null })) === was, 'השלמה ממלאת רק מדד חסר ואינה דורסת דירוג קיים');
  ok(call(A, 'POST', '/api/players/' + q + '/complete', { confirmPassing: true }).status === 200 && !db.settings.legacyPassing[q], 'המנהל מאשר את המדד הישן כדירוג המסירות');
  ok(call(db.players[5].key, 'POST', '/api/players/' + q + '/complete', { metrics: { teamwork: 3 } }).status === 403, 'שחקן אינו משלים דירוגים');
  ok(call(A, 'POST', '/api/players', { name: 'בדיקה חדש', metrics: { general: 3.5, technique: 2.5 }, temp: true }).status === 200 && Object.values(db.official).some(o => o.general === 3.5 && o.technique === 2.5 && o.attack === null), 'שחקן חדש: כללי חובה, שאר שבעת המדדים אופציונליים');
  const sub = { general: 3, attack: 3, defense: 3, fitness: 3, control: 3, passing: 3 }; ok(call(db.players[5].key, 'POST', '/api/ratings', { target: q, metrics: sub }).status === 200 && db.submissions.slice(-1)[0].metrics.technique === null, 'שאלון בלי שני המדדים החדשים מתקבל, והם נשארים לא ידועים'); }

// --- המלצה, אישור ודחייה ---
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-learn2-')), repo = openRepo(dir), db = mkDb({ nights: 8, seed: 3, trueAttack: { [STAR]: 4.5 } }); repo.save(db);
  const call = mkCall(db, repo), A = db.adminKey, PK = db.players[0].key;
  let st = call(A, 'GET', '/api/state').data, r = st.learning.recommendations.find(x => x.pid === STAR && x.metric === 'attack');
  ok(r && r.suggested === 3.5 && r.current === 3, 'המנהל רואה המלצת העלאה בחצי כוכב');
  ok(db.official[STAR].attack === 3 && db.ratingHistory.length === 0, 'המלצה אינה משנה דירוג רשמי בלי אישור');
  const ps = call(PK, 'GET', '/api/state').data; ok(ps.learning === undefined && !JSON.stringify(ps).includes('"recommendations"'), 'המלצות ודירוג מחושב אינם נשלחים לשחקן');
  ok(call(PK, 'POST', '/api/learning/decide', { items: [{ key: r.key, action: 'approve' }] }).status === 403 && db.official[STAR].attack === 3, 'שחקן אינו מאשר המלצות');
  ok(call(A, 'POST', '/api/learning/decide', { items: [{ key: 'L:zz:attack:4', action: 'approve' }] }).status === 409 && call(A, 'POST', '/api/learning/decide', { items: [] }).status === 400, 'המלצה שאינה בתוקף נדחית');
  const others = st.learning.recommendations.filter(x => x.key !== r.key), revBefore = JSON.stringify(db.official);
  ok(call(A, 'POST', '/api/learning/decide', { items: [{ key: r.key, action: 'approve' }, { key: 'L:zz:attack:4', action: 'approve' }] }).status === 409 && JSON.stringify(db.official) === revBefore, 'אישור מרוכז עם פריט לא תקין אינו משנה דבר');
  const batch = [{ key: r.key, action: 'approve' }].concat(others.slice(0, 1).map(x => ({ key: x.key, action: 'reject' })));
  ok(call(A, 'POST', '/api/learning/decide', { items: batch }).status === 200, 'אישור ודחייה מרוכזים');
  const h = db.ratingHistory.slice(-1)[0];
  ok(db.official[STAR].attack === 3.5 && h.pid === STAR && h.before.attack === 3 && h.after.attack === 3.5 && h.source === 'המלצת מערכת הלמידה' && h.learning && h.learning.metric === 'attack' && h.note, 'אישור מעלה חצי כוכב ונרשם בהיסטוריה עם הנימוק והנתונים');
  ok(Core.MKEYS.filter(k => k !== 'attack').every(k => h.before[k] === h.after[k]), 'רק המדד שאושר השתנה');
  st = call(A, 'GET', '/api/state').data; ok(!st.learning.recommendations.some(x => x.pid === STAR && x.metric === 'attack'), 'אחרי האישור אין המלצה חוזרת מאותן ראיות');
  if (others.length) ok(!st.learning.recommendations.some(x => x.key === others[0].key) && db.dismissed.length === 1, 'המלצה שנדחתה אינה מוצגת שוב');
  const d2 = openRepo(dir).load(Core.newDb, null), h2 = d2.ratingHistory.slice(-1)[0]; ok(d2.official[STAR].attack === 3.5 && h2.learning && h2.learning.computed === h.learning.computed && d2.dismissed.length === db.dismissed.length, 'השינוי, פרטי ההמלצה והדחיות נשמרים במסד');
  // תיקון נתון היסטורי
  const c0 = st.learning.players[STAR].metrics.attack.computed; db.evenings.forEach(e => { e.stats[STAR].goals = 0; }); db.rev++; ok(call(A, 'GET', '/api/state').data.learning.players[STAR].metrics.attack.computed < c0, 'תיקון נתוני עבר מעדכן את הדירוג המחושב'); }

// --- הדירוג הלומד במנוע האיזון ---
{ const db = mkDb({ nights: 12, seed: 3, trueAttack: { [STAR]: 5 } }), call = mkCall(db), A = db.adminKey, ids = db.players.map(p => p.id);
  const st = call(A, 'GET', '/api/state').data, comp = st.learning.players[STAR].metrics.attack.computed; ok(comp > 3.5 && st.learning.on === true, 'הדירוג המחושב גבוה מהרשמי ביותר מחצי כוכב');
  const teams = ['אדומים', 'כחולים', 'ירוקים'].map((color, i) => ({ color, pids: ids.filter((_, j) => j % 3 === i) })), EXC = ['size'].concat(['5', '4'].flatMap(l => teams.map(t => t.color + ':' + l)));
  call(A, 'POST', '/api/evenings', { date: '2027-06-01', time: '20:00' }); const ev = db.evenings.find(e => e.date === '2027-06-01');
  ok(call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams, approvedExceptions: EXC }).status === 200, 'שמירת הרכבים');
  ok(ev.learnedSnapshot[STAR].attack === 3.5 && ev.ratingSnapshot[STAR].attack === 3, 'האיזון משתמש בדירוג הלומד, חסום לחצי כוכב, והצילום הרשמי נשמר בנפרד');
  ok(ev.draw.learned > 0 && ev.draw.algo === Eng.VERSION && Object.keys(ev.draw.settings.weights).length === 8, 'גרסת המודל והמשקלים ששימשו נשמרים עם ההגרלה');
  ok(ev.learnedSnapshot[STAR].technique === ev.learnedSnapshot[STAR].general, 'מדד שלא דורג מקבל אומדן זהיר לחישוב בלבד');
  const ctx = Eng.buildCtx({ ids, ratings: ev.learnedSnapshot, official: db.official, k: 3 }), evl = Eng.evaluate(ctx, ev.teams.map(t => t.pids));
  ok(Math.abs(evl.gapPts - ev.draw.gap) < 0.006 && evl.scores.every((x, i) => Math.abs(x - ev.draw.strength[i]) < 0.006), 'הכוח והפער שנשמרו תואמים לחישוב עצמאי מהדירוג הלומד');
  // מגבלות הכוכבים לפי הרשמי
  const five = ids.filter(i => db.official[i].general === 5); const fake = {}; ids.forEach(i => { fake[i] = Object.assign({}, ev.learnedSnapshot[i]); }); fake[five[0]].general = 4.6;
  const c2 = Eng.buildCtx({ ids, ratings: fake, official: db.official, k: 3 }); ok(c2.lvl[c2.pidx[five[0]]] === 5, 'מגבלת חמישה כוכבים נקבעת לפי הדירוג הרשמי גם כשהמחושב נמוך יותר');
  ok(JSON.stringify(db.official[STAR]) === JSON.stringify(st.official[STAR]), 'ההגרלה אינה משנה דירוג רשמי');
  ok(call(A, 'POST', '/api/learning/settings', { learnedDraw: false }).status === 200 && call(A, 'GET', '/api/state').data.learning.on === false, 'המנהל יכול לכבות את השימוש בדירוג הלומד');
  call(A, 'POST', '/api/evenings', { date: '2027-06-08', time: '20:00' }); const ev2 = db.evenings.find(e => e.date === '2027-06-08'); call(A, 'POST', '/api/evenings/' + ev2.id + '/teams', { teams, approvedExceptions: EXC });
  ok(ev2.learnedSnapshot[STAR].attack === 3 && ev2.draw.learned === 0, 'כשהלמידה כבויה האיזון מחושב מהדירוג הרשמי בלבד');
  ok(ev.learnedSnapshot[STAR].attack === 3.5, 'ערב שכבר הוגרל שומר את הערכים ששימשו אותו');
  ok(call(db.players[0].key, 'POST', '/api/learning/settings', { learnedDraw: true }).status === 403, 'שחקן אינו משנה הגדרות למידה'); }

// --- השוואת שיטות החלוקה כוללת את הדירוג הנלמד (סעיף 46) ---
{ const Cmp = pub('compare'), db = mkDb({ nights: 10, seed: 6, trueAttack: { [STAR]: 4.5, s03: 2.5 } }), st = Core.handle(db, 'GET', '/api/state', db.adminKey, {}).data, ids = db.players.map(p => p.id), tr = {}; ids.forEach(i => { tr[i] = ''; });
  const rows = Cmp.methods({ ids, k: 3, ratings: st.official, traits: tr, settings: st.settings, adj: null, chem: null, prevTeams: [], samples: 60, seed: 6, learned: st.learning.draw }), by = {}; rows.forEach(r => { by[r.id] = r; });
  ok(by.random && by.learned && by.learnedChem && rows.length >= 5, 'ההשוואה כוללת אקראי, כוכבים, המנוע הקודם, נלמד ונלמד עם התאמה');
  ok(rows.every(r => typeof r.learnedGap === 'number' && r.trueGap === null), 'לכל שיטה מוצג גם הפער לפי הסרגל הנלמד, ואין "פער אמיתי" בלי נתוני אמת');
  ok(by.learned.learnedGap <= by.random.learnedGap && by.learned.violations === 0 && by.learnedChem.violations === 0, 'החלוקה הנלמדת מאוזנת מאקראית לפי הסרגל הנלמד ואינה מפרה את מגבלות הכוכבים');
  const plain = Cmp.methods({ ids, k: 3, ratings: st.official, traits: tr, settings: st.settings, adj: null, chem: null, prevTeams: [], samples: 60, seed: 6 });
  ok(!plain.some(r => r.id === 'learned') && plain.every(r => r.learnedGap === null), 'בלי דירוג נלמד ההשוואה נשארת כפי שהייתה'); }

console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
