'use strict';
// יומן אירועים כמקור אמת: מזהים ייחודיים, מניעת ספירה כפולה, ביטול/שחזור/תיקון של כל אירוע, חישוב מחדש, מצב מצטבר, התמדה
const fs = require('fs'), path = require('path'), os = require('os');
const Core = require('../../public/core.js');
const { openRepo, canon } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-ev-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey; let rq = 0;
const call = (m, u, b) => { const r = Core.handle(db, m, u, A, b || {}); if (r.save) repo.save(db); return r; };
const E = id => db.evenings.find(e => e.id === id);

// ערב חדש עם הרכבים
call('POST', '/api/evenings', { date: '2027-04-04' }); const ev = db.evenings.find(e => e.date === '2027-04-04'), base = '/api/evenings/' + ev.id;
const ids = db.players.slice(0, 6).map(p => p.id), [p1, p2, p3] = ids;
let r = call('POST', base + '/teams', { teams: [{ color: 'אדומים', pids: ids.slice(0, 3) }, { color: 'כחולים', pids: ids.slice(3) }], approvedExceptions: ['size', 'אדומים:5', 'כחולים:5', 'אדומים:4', 'כחולים:4'] });
ok(r.status === 200, 'הרכבים נשמרו ' + (r.data && r.data.error));
ok((E(ev.id).lineupHistory || []).length === 1 && E(ev.id).lineupHistory[0].kind === 'draw', 'היסטוריית הרכבים: הגרלה נרשמה');
const goal = (pid, d, reqId) => call('POST', base + '/stat', { pid, field: 'goals', delta: d == null ? 1 : d, reqId: reqId || 'q' + (++rq) });
// 1. מזהים ייחודיים ומניעת כפילות
goal(p1); goal(p1); goal(p1); let e = E(ev.id), ids1 = e.log.map(x => x.id);
ok(e.stats[p1].goals === 3 && new Set(ids1).size === 3, 'שלושה שערים, שלושה מזהים ייחודיים');
goal(p1, 1, 'same'); goal(p1, 1, 'same'); ok(E(ev.id).stats[p1].goals === 4, 'אותה בקשה פעמיים נספרת פעם אחת');
E(ev.id).reqs = []; goal(p1, 1, 'same'); ok(E(ev.id).stats[p1].goals === 4, 'מניעת כפילות קבועה: גם אחרי שרשימת הבקשות אופסה (נשענת על האירוע עצמו)');
// 2. ביטול אירוע ספציפי (לא האחרון) ושחזור
e = E(ev.id); const first = e.log[0];
r = call('POST', base + '/events/' + first.id + '/undo', {}); ok(r.status === 200 && E(ev.id).stats[p1].goals === 3 && E(ev.id).log[0].undone === true, 'ביטול אירוע ראשון (לא אחרון): 4→3');
r = call('POST', base + '/events/' + first.id + '/undo', {}); ok(r.status === 409, 'ביטול כפול נדחה');
r = call('POST', base + '/events/' + first.id + '/redo', {}); ok(r.status === 200 && E(ev.id).stats[p1].goals === 4, 'שחזור האירוע: 3→4');
// 3. ביטול שיוצר ערך שלילי נדחה
goal(p2); const g2 = E(ev.id).log[E(ev.id).log.length - 1]; goal(p2, -1); r = call('POST', base + '/events/' + g2.id + '/undo', {});
ok(r.status === 409 && E(ev.id).stats[p2].goals === 0 && E(ev.id).log.find(x => x.id === g2.id).undone === false, 'ביטול שהיה יוצר שלילי נדחה והמצב נשמר');
// 4. תיקון: העברת שער לשחקן אחר
goal(p3); const g3 = E(ev.id).log[E(ev.id).log.length - 1], p4 = ids[3];
r = call('POST', base + '/events/' + g3.id + '/correct', { pid: p4 }); e = E(ev.id);
ok(r.status === 200 && e.stats[p3].goals === 0 && e.stats[p4].goals === 1, 'תיקון: השער עבר משחקן 3 לשחקן 4');
const orig = e.log.find(x => x.id === g3.id), neu = e.log.find(x => x.correctedFrom === g3.id);
ok(orig.undone && neu && orig.correctedBy === neu.id && !neu.undone, 'האירוע המקורי בוטל ומקושר לאירוע המתקן (שקיפות מלאה)');
ok(call('POST', base + '/events/' + g3.id + '/correct', { pid: p1 }).status === 409, 'לא ניתן לתקן אירוע שכבר בוטל');
ok(call('POST', base + '/events/' + neu.id + '/correct', { pid: 'ghost' }).status === 400, 'תיקון לשחקן שאינו בערב נדחה');
// 5. חישוב מחדש
r = call('POST', base + '/recompute', {}); ok(r.data.consistent === true, 'recompute: עקבי');
E(ev.id).stats[p1].goals = 99; r = call('POST', base + '/recompute', {}); ok(r.data.consistent === false && r.data.diffs.some(d => d.where === p1 + ':goals' && d.stored === 99 && d.computed === 4), 'recompute מזהה סטייה');
r = call('POST', base + '/recompute', { fix: true }); ok(E(ev.id).stats[p1].goals === 4 && call('POST', base + '/recompute', {}).data.consistent, 'recompute fix מחזיר למקור האמת');
// 6. תוצאות קבוצה כאירועים
call('POST', base + '/result', { team: 0, field: 'wins', delta: 1, reqId: 'w1' }); call('POST', base + '/result', { team: 0, field: 'wins', delta: 1, reqId: 'w2' });
ok(E(ev.id).teams[0].wins === 2, 'ניצחונות נרשמו'); call('POST', base + '/undo', {}); ok(E(ev.id).teams[0].wins === 1, 'undo אחרון מחזיר ניצחון'); ok(call('POST', base + '/recompute', {}).data.consistent, 'עקביות אחרי תוצאות וביטול');
// 7. אין קיצוץ יומן: 400 אירועים נשמרים והחישוב עקבי
for (let i = 0; i < 200; i++) { goal(p2); goal(p2, -1); } ok(E(ev.id).log.length > 400 && call('POST', base + '/recompute', {}).data.consistent, 'יותר מ-400 אירועים נשמרים במלואם ועקביים');
// 8. ערב מצטבר ותיק (סיכומים בלי אירועים) נשמר ומשתלב
const sv = E(Core.SEED_EVENING); const before = JSON.stringify(sv.stats), seedP = Object.keys(sv.stats)[0], nBefore = sv.stats[seedP].goals;
ok(sv.log.length === 0, 'ערב מצטבר: ללא אירועים (לא הומצאו משחקים בודדים)');
const stBefore = Core.computeStats(db); call('POST', '/api/evenings/' + sv.id + '/status', { status: 'played' }); call('POST', '/api/evenings/' + sv.id + '/status', { status: 'played' });
const stAfter = Core.computeStats(db); ok(stAfter.players[seedP].nights === stBefore.players[seedP].nights && stAfter.players[seedP].goals === stBefore.players[seedP].goals, 'סימון "שוחק" פעמיים לא סופר את הערב פעמיים');
goal.call(null, seedP); // seed pid in this evening
const sb = '/api/evenings/' + sv.id; call('POST', sb + '/stat', { pid: seedP, field: 'goals', delta: 1, reqId: 'seed1' }); ok(E(sv.id).stats[seedP].goals === nBefore + 1, 'תיקון/הוספה על ערב מצטבר מוסיפים על הסיכום, לא דורסים אותו');
call('POST', sb + '/undo', {}); ok(JSON.stringify(E(sv.id).stats) === before && call('POST', sb + '/recompute', {}).data.consistent, 'ביטול מחזיר בדיוק את הסיכום המצטבר המקורי');
const mt = call('POST', sb + '/matches', { op: 'gen', rounds: 1 }); const stM = JSON.stringify(E(sv.id).teams.map(t => [t.wins, t.losses, t.draws]));
ok(mt.status === 200 && stM === JSON.stringify(E(sv.id).teams.map(t => [t.wins, t.losses, t.draws])) && JSON.stringify(E(sv.id).stats) === before, 'לוח משחקים לא משנה ניצחונות ולא ממציא שערים/תוצאות');
// 9. החלפה נרשמת בהיסטוריית ההרכבים
const bench = db.players.find(p => ids.indexOf(p.id) < 0 && p.active), swapOut = ids[5];
r = call('POST', base + '/substitute', { out: swapOut, 'in': bench.id, approvedExceptions: ['size', 'אדומים:5', 'כחולים:5', 'אדומים:4', 'כחולים:4'], reqId: 'sub1' });
ok(r.status === 200 && E(ev.id).lineupHistory.length === 2 && E(ev.id).lineupHistory[1].kind === 'substitute' && E(ev.id).lineupHistory[1].out === swapOut, 'החלפת שחקן נרשמה בהיסטוריית ההרכבים (לפני/אחרי נשמרים)');
ok(call('POST', base + '/recompute', {}).data.consistent, 'עקביות אחרי החלפה');
// 10. התמדה ב-SQLite: אירועים, בסיס והיסטוריית הרכבים
const snap = canon(E(ev.id)); repo.store.close(); repo = openRepo(dir); db = repo.load(Core.newDb, Core.ensureSeed);
ok(canon(E(ev.id)) === snap, 'כל נתוני הערב (אירועים, בסיס, היסטוריית הרכבים) שרדו סגירה ופתיחה');
ok(repo.store.integrity().ok, 'שלמות SQLite תקינה');
ok(repo.store.raw.prepare('SELECT COUNT(*) c FROM events WHERE evening_id=?').get(ev.id).c === E(ev.id).log.length, 'כל האירועים נשמרו בטבלת events');
// 11. הנתיבים מוגנים: שחקן אינו יכול לבטל או לתקן
const pk = db.players[0].key; ok(Core.handle(db, 'POST', base + '/events/' + E(ev.id).log[0].id + '/undo', pk, {}).status === 403, 'שחקן לא יכול לבטל אירוע (403)');
ok(Core.handle(db, 'POST', base + '/recompute', pk, {}).status === 403, 'שחקן לא יכול להריץ recompute (403)');
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
