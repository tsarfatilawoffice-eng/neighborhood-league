'use strict';
// מנוע הצלחה והתאמה בשרת: הרשאות, פרטיות, תחזית שמורה, כיול באישור בלבד, התמדה ב-SQLite, אי-שינוי דירוגים
const fs = require('fs'), path = require('path'), os = require('os');
const Core = require('../../public/core.js');
const { openRepo } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-perf-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey, pk = db.players[0].key, other = db.players[1].id, me = db.players[0].id;
const call = (key, m, u, b) => { const r = Core.handle(db, m, u, key, b || {}); if (r.save) repo.save(db); return r; };
const ratingsBefore = JSON.stringify(db.official);

// 1. מצב הליגה האמיתי (ערב אחד, הפסדים/תיקו לא נמדדו): הכול "טרם נאסף מספיק מידע"
let st = call(A, 'GET', '/api/state').data;
ok(st.perf && st.perf.meta.evenings === 1 && st.perf.meta.measuredGames === 0, 'מצב: ערב אחד ואפס משחקים שנמדדו');
ok(Object.values(st.perf.players).every(p => ['winPct', 'lossPct', 'drawPct', 'winsPerNight', 'teamPerformance', 'trend', 'impact'].every(k => p[k].status === 'insufficient')), 'כל מדדי ההצלחה האישיים: טרם נאסף מספיק מידע');
ok(Object.values(st.perf.players).every(p => p.bestPartners.status === 'insufficient'), 'שילובים מוצלחים: טרם נאסף מספיק מידע');
ok(st.perf.drawModel.basis === 'assumed' && /הנחה|טרם נמדד/.test(st.perf.drawModel.note), 'מודל התיקו מוצהר כהנחה');
ok(Object.keys(st.perf.chem).length === 0, 'אין מפת התאמה להגרלה עד שיש מספיק ערבים');
ok(st.perf.pairs.every(q => q.score === null), 'צמדים: אין ציון התאמה מערב אחד');

// 2. פרטיות והרשאות
const ps = call(pk, 'GET', '/api/state').data;
ok(ps.perf.pairs === undefined && ps.perf.chem === undefined, 'שחקן אינו מקבל את רשימת הצמדים המלאה ואת מפת ההתאמה');
ok(ps.perf.players[me].impact !== undefined && ps.perf.players[other].impact === undefined && ps.perf.players[other].formPts === undefined, 'השפעה אישית וכושר מוצגים לשחקן עצמו ולמנהל בלבד');
ok(ps.evenings.every(e => e.prediction === undefined), 'תחזית ההרכבים אינה חשופה לשחקנים');
ok(call(pk, 'GET', '/api/performance').status === 403 && call(pk, 'POST', '/api/predict', { teams: [[me], [other]] }).status === 403 && call(pk, 'POST', '/api/performance/calibrate', { apply: true, tau: 12 }).status === 403, 'נתיבי ניתוח, תחזית וכיול: מנהל בלבד');
ok(call('wrong', 'GET', '/api/performance').status === 401, 'מפתח לא מזוהה נדחה');

// 3. תחזית ידנית ובדיקות קלט
const ids = db.players.map(p => p.id);
let r = call(A, 'POST', '/api/predict', { teams: [ids.slice(0, 5), ids.slice(5, 10), ids.slice(10, 15)] });
ok(r.status === 200 && r.data.prediction.ok && r.data.prediction.matches.length === 3, 'שלוש קבוצות: נבדקים כל שלושת המפגשים');
ok(r.data.prediction.matches.every(m => Math.abs(m.pWin + m.pDraw + m.pLoss - 1) < 0.003), 'סכום ההסתברויות 100%');
ok(r.data.prediction.certainty === 'low' && r.data.prediction.drawBasis === 'assumed', 'תחזית לא מכוילת: ודאות נמוכה, תיקו הנחה');
ok(call(A, 'POST', '/api/predict', { teams: [[me]] }).status === 400 && call(A, 'POST', '/api/predict', { teams: [[me], [me]] }).status === 400 && call(A, 'POST', '/api/predict', { teams: [[me], ['nope']] }).status === 404, 'קלט לא תקין נדחה (קבוצה אחת, שחקן כפול, שחקן לא קיים)');

// 4. הגרלה שומרת תחזית (למנהל בלבד) ואינה משנה דירוגים
call(A, 'POST', '/api/evenings', { date: '2027-05-05' }); const ev = db.evenings.find(e => e.date === '2027-05-05');
r = call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams: [{ color: 'אדומים', pids: ids.slice(0, 5) }, { color: 'כחולים', pids: ids.slice(5, 10) }, { color: 'ירוקים', pids: ids.slice(10, 15) }], approvedExceptions: ['size', 'אדומים:5', 'כחולים:5', 'ירוקים:5', 'אדומים:4', 'כחולים:4', 'ירוקים:4'] });
ok(r.status === 200 || r.status === 422, 'הרכבים נשלחו (' + r.status + ')');
if (r.status === 422) r = call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams: [{ color: 'אדומים', pids: ids.slice(0, 5) }, { color: 'כחולים', pids: ids.slice(5, 10) }, { color: 'ירוקים', pids: ids.slice(10, 15) }], approvedExceptions: (r.data.error.match(/(אדומים|כחולים|ירוקים)[^;]*/g) || []).length ? ['size'].concat(['5', '4'].flatMap(l => ['אדומים', 'כחולים', 'ירוקים'].map(c => c + ':' + l))) : [] });
ok(r.status === 200, 'הרכבים נשמרו ' + (r.data.error || ''));
call(A, 'POST', '/api/evenings/' + ev.id + '/publication', { action: 'approve' }); call(A, 'POST', '/api/evenings/' + ev.id + '/publication', { action: 'publish_now' });
const evA = call(A, 'GET', '/api/state').data.evenings.find(e => e.id === ev.id), evP = call(pk, 'GET', '/api/state').data.evenings.find(e => e.id === ev.id);
ok(evA.prediction && evA.prediction.ok && evA.prediction.teams.length === 3 && evA.prediction.at, 'תחזית נשמרה בהגרלה עם חותמת זמן');
ok(evP.prediction === undefined, 'שחקן אינו רואה את התחזית');
ok(JSON.stringify(db.official) === ratingsBefore, 'שום דירוג רשמי לא השתנה כתוצאה מניתוח, תחזית או הגרלה');

// 5. כיול: רק בפעולה מפורשת, עם אימות
r = call(A, 'POST', '/api/performance/calibrate', {}); ok(r.status === 200 && r.data.evaluation.status === 'insufficient' && /טרם נאסף מספיק מידע/.test(r.data.evaluation.text), 'בדיקת דיוק עם מעט ערבים: טרם נאסף מספיק מידע');
ok(call(A, 'POST', '/api/performance/calibrate', { apply: true }).status === 409, 'החלה בלי הצעה וללא τ מפורש נדחית');
ok(call(A, 'POST', '/api/performance/calibrate', { apply: true, tau: 1 }).status === 400, 'τ לא תקין נדחה');
ok(db.settings.perf === undefined, 'שום פרמטר לא הוחל בלי אישור');
r = call(A, 'POST', '/api/performance/calibrate', { apply: true, tau: 14 }); ok(r.status === 200 && db.settings.perf.tau === 14 && r.data.state.perf.params.tau === 14, 'כיול הוחל באישור מפורש ומשפיע על התחזיות');
r = call(A, 'POST', '/api/settings', Core.handle(db, 'GET', '/api/state', A).data.settings); ok(r.status === 200 && db.settings.perf && db.settings.perf.tau === 14, 'שמירת הגדרות איזון אינה מוחקת את פרמטרי המודל');
const p14 = call(A, 'POST', '/api/predict', { teams: [ids.slice(0, 5), ids.slice(5, 10)] }).data.prediction; ok(p14.params.tau === 14, 'התחזית משתמשת ב-τ שכוילה');

// 6. התמדה: אחרי שמירה וטעינה מ-SQLite הפרמטרים והתחזית השמורה נשארים; הניתוח זהה
repo.save(db); const repo2 = openRepo(dir), db2 = repo2.load(Core.newDb, Core.ensureSeed);
ok(db2.settings.perf.tau === 14 && db2.evenings.find(e => e.id === ev.id).prediction.teams.length === 3, 'פרמטרי המודל והתחזית השמורה שורדים שמירה וטעינה');
ok(JSON.stringify(Core.perfOf(db).players) === JSON.stringify(Core.perfOf(db2).players), 'הניתוח זהה אחרי טעינה מהמסד');
// 7. גיבוי ושחזור שומרים את הפרמטרים
const bk = call(A, 'GET', '/api/backup').data; ok(bk.settings.perf.tau === 14, 'הגיבוי כולל פרמטרי מודל'); r = call(A, 'POST', '/api/restore', { db: JSON.parse(JSON.stringify(bk)) }); ok(r.status === 200 && db.settings.perf.tau === 14, 'שחזור מגיבוי שומר את הפרמטרים');
// 8. מטמון: שינוי נתונים מעדכן את הניתוח
const n0 = Core.perfOf(db).meta.teamNights; call(A, 'POST', '/api/evenings/' + ev.id + '/status', { status: 'played' }); ok(Core.perfOf(db).meta.teamNights === n0 + 3, 'סיום ערב מעדכן את הניתוח (המטמון אינו מיושן)');
ok(JSON.stringify(db.official) === ratingsBefore, 'דירוגים נשארו ללא שינוי גם בסוף התהליך');
console.log('\n' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
