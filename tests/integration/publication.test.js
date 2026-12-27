'use strict';
// פרסום מתוזמן של הרכבים: מצבים, הסתרה בשרת, חשיפה במועד בלי מנהל, שורד הפעלה מחדש, שינוי מועד, ביטול, החלפה אחרי פרסום, אזור זמן ישראל
const fs = require('fs'), path = require('path'), os = require('os');
const Core = require('../../public/core.js');
const { openRepo } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-pub-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey, P = db.players[0].key, me = db.players[0].id;
const T0 = Date.UTC(2027, 0, 10, 9, 0, 0); // 10.1.2027 09:00 UTC = 11:00 בישראל
Core.setClock(T0);
const call = (key, m, u, b) => { const r = Core.handle(db, m, u, key, b || {}); if (r.save) repo.save(db); return r; };
const ids = db.players.slice(0, 15).map(p => p.id);
const TEAMS = [{ color: 'אדומים', pids: ids.slice(0, 5) }, { color: 'כחולים', pids: ids.slice(5, 10) }, { color: 'ירוקים', pids: ids.slice(10, 15) }];
const EXC = ['size'].concat(['5', '4'].flatMap(l => ['אדומים', 'כחולים', 'ירוקים'].map(c => c + ':' + l)));
const mk = (date) => { call(A, 'POST', '/api/evenings', { date, time: '20:00', place: 'מגרש' }); return db.evenings.find(e => e.date === date); };
const save = (ev) => call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams: TEAMS, approvedExceptions: EXC });
const pub = (ev, b, key) => call(key || A, 'POST', '/api/evenings/' + ev.id + '/publication', b);
const view = (key, ev) => call(key, 'GET', '/api/state').data.evenings.find(e => e.id === ev.id);
const sameTeams = t => JSON.stringify(t.map(x => [x.color, x.pids]));

// אזור זמן ישראל
ok(Core.ilToUtc('2027-01-17', '18:30') === Date.UTC(2027, 0, 17, 16, 30), 'חורף: 18:30 בישראל = 16:30 UTC');
ok(Core.ilToUtc('2027-07-01', '18:30') === Date.UTC(2027, 6, 1, 15, 30), 'קיץ: 18:30 בישראל = 15:30 UTC');
ok(Core.ilToUtc('2027-03-26', '02:30') === null, 'שעה שאינה קיימת במעבר לשעון קיץ נדחית');
ok(Core.ilToUtc('2027-02-30', '10:00') === null && Core.ilToUtc('x', '10:00') === null && Core.ilToUtc('2027-01-01', '25:00') === null, 'תאריך או שעה לא תקינים נדחים');

// 1. שמירה מראש = טיוטה, מוסתרת
const ev = mk('2027-01-10'); let r = save(ev); ok(r.status === 200, 'הגרלה נשמרה (' + r.status + ' ' + (r.data.error || '') + ')');
ok(ev.pub && ev.pub.state === 'draft', 'נשמר כטיוטה');
let pv = view(P, ev), av = view(A, ev);
ok(pv.teams.length === 0 && pv.draw === undefined && pv.ratingSnapshot === undefined && pv.pub === undefined && !/pids/.test(JSON.stringify(pv)), 'טיוטה: השחקן לא מקבל הרכבים, הגרלה או מצב');
ok(av.teams.length === 3 && av.pub.state === 'draft', 'המנהל רואה את הטיוטה');
ok(call(P, 'POST', '/api/evenings/' + ev.id + '/publication', { action: 'approve' }).status === 403, 'שחקן לא יכול לשנות פרסום');
ok(pub(ev, { action: 'publish_now' }).status === 409 && pub(ev, { action: 'schedule', date: '2027-01-10', time: '18:00' }).status === 409, 'אי אפשר לפרסם או לתזמן לפני אישור סופי');
// 2. אישור
ok(pub(ev, { action: 'approve' }).status === 200 && ev.pub.state === 'approved', 'אושר סופית');
ok(view(P, ev).teams.length === 0 && view(P, ev).pub === undefined, 'מאושרת אך לא מתוזמנת: עדיין מוסתרת, בלי רמז לשחקן');
// 3. תזמון: ולידציה
ok(pub(ev, { action: 'schedule', date: '2027-01-10', time: '10:00' }).status === 400, 'מועד בעבר נדחה');
ok(pub(ev, { action: 'schedule', date: '2027-01-10', time: '99:00' }).status === 400, 'שעה לא תקינה נדחית');
r = pub(ev, { action: 'schedule', date: '2027-01-10', time: '18:30' }); ok(r.status === 200 && ev.pub.state === 'scheduled' && ev.pub.publishAt === new Date(Date.UTC(2027, 0, 10, 16, 30)).toISOString(), 'תוזמן ל-18:30 שעון ישראל, נשמר כ-UTC');
let pe; const draw0 = JSON.stringify(ev.draw), snap0 = JSON.stringify(ev.ratingSnapshot), saved = sameTeams(ev.teams);
pv = view(P, ev); ok(pv.pub.state === 'scheduled' && pv.pub.publishAt === ev.pub.publishAt && pv.teams.length === 0 && !/pids/.test(JSON.stringify(pv)) && call(P, 'GET', '/api/state').data.serverNow === T0, 'מתוזמנת: השחקן מקבל רק מועד וזמן שרת, בלי הרכבים');
// 4. לפני המועד: מוסתר
Core.setClock(Date.UTC(2027, 0, 10, 16, 29, 59)); ok(view(P, ev).teams.length === 0 && ev.pub.state === 'scheduled', 'שנייה לפני המועד: עדיין מוסתר');
// 5. במועד: חשיפה בבקשה של שחקן, בלי מנהל, בלי הגרלה חדשה
Core.setClock(Date.UTC(2027, 0, 10, 16, 30, 1)); r = call(P, 'GET', '/api/state'); pe = r.data.evenings.find(e => e.id === ev.id);
ok(r.save === true && ev.pub.state === 'published' && ev.pub.publishedBy === 'auto', 'במועד הפרסום השרת מפרסם לבד (ללא מנהל מחובר)');
ok(sameTeams(pe.teams) === saved && pe.pub.state === 'published' && pe.draw && pe.draw.gap != null, 'מתפרסמים בדיוק ההרכבים שאושרו, עם מדדי השוויוניות');
ok(JSON.stringify(ev.draw) === draw0 && JSON.stringify(ev.ratingSnapshot) === snap0, 'מדדי השוויוניות והדירוגים נשארו כפי שהיו בהגרלה');
ok(Core.tick(db) === false, 'אין פרסום כפול');
ok(!JSON.stringify(pe).includes('approvedKey') && !JSON.stringify(pe).includes('history'), 'הפרסום לא חושף מידע פנימי של המנהל');
// 6. החלפה אחרי פרסום
const out = ev.teams[0].pids[0], inn = db.players[15].id, tBefore = ev.teams[0].pids.slice();
r = call(A, 'POST', '/api/evenings/' + ev.id + '/substitute', { out, in: inn, approvedExceptions: EXC }); ok(r.status === 200, 'החלפה אחרי פרסום (' + r.status + ' ' + (r.data.error || '') + ')');
pe = view(P, ev); ok(ev.pub.state === 'published' && pe.pub.updatedAt && pe.pub.updates.length === 1 && pe.pub.updates[0].out === out && pe.teams[0].pids.includes(inn) && !pe.teams[0].pids.includes(out), 'השחקנים רואים שההרכב עודכן ומתי');
ok(call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams: TEAMS, approvedExceptions: EXC }).status === 409, 'הגרלה חדשה אחרי פרסום נחסמת עד ביטול הפרסום');
// --- תיקון הרכב מפורסם: ביטולים של הרגע האחרון ---
{ const U = '/api/evenings/' + ev.id + '/teams', before = JSON.stringify(ev.teams), was = ev.teams.flatMap(t => t.pids), extra = db.players[15].id;
  const FIX = [{ color: 'אדומים', pids: ids.slice(0, 4) }, { color: 'כחולים', pids: ids.slice(5, 9).concat([extra]) }, { color: 'ירוקים', pids: ids.slice(10, 15) }];
  ok(call(P, 'POST', U, { teams: FIX, approvedExceptions: EXC, keepPublished: true }).status === 403, 'שחקן אינו מתקן הרכב מפורסם');
  ok(call(A, 'POST', U, { teams: FIX, approvedExceptions: EXC }).status === 409 && JSON.stringify(ev.teams) === before, 'בלי אישור מפורש ההרכב המפורסם לא משתנה');
  const now2 = FIX.flatMap(t => t.pids), gone = was.filter(x => !now2.includes(x)), came = now2.filter(x => !was.includes(x));
  const r = call(A, 'POST', U, { teams: FIX, approvedExceptions: EXC, keepPublished: true }); ok(r.status === 200, 'המנהל מתקן הרכב מפורסם: ' + JSON.stringify(r.data.error || ''));
  ok(ev.pub.state === 'published' && ev.pub.updatedAt && ev.teams[0].pids.length === 4 && ev.teams[1].pids.indexOf(extra) >= 0, 'ההרכב נשאר מפורסם ומכיל את התיקון');
  const u = ev.pub.updates[ev.pub.updates.length - 1]; ok(u.edit && gone.length === 2 && came.length === 1 && JSON.stringify(u.removed.slice().sort()) === JSON.stringify(gone.slice().sort()) && JSON.stringify(u.added.slice().sort()) === JSON.stringify(came.slice().sort()), 'נרשם מי ירד ומי נוסף');
  ok(gone.every(g => ev.attendance[g] === 'no') && ev.attendance[extra] === 'yes', 'מי שירד מסומן כלא מגיע, ומי שנוסף כמגיע');
  const pv = call(P, 'GET', '/api/state').data.evenings.find(e => e.id === ev.id); ok(pv.teams.length === 3 && pv.teams[0].pids.length === 4 && pv.pub.updates.slice(-1)[0].removed.length === gone.length, 'שחקן רואה מיד את ההרכב המתוקן ואת העדכון');
  ok(ev.pub.history.slice(-1)[0].action === 'updated' && ev.lineupHistory.slice(-1)[0].kind === 'edit', 'התיקון נרשם בהיסטוריה');
  call(A, 'POST', '/api/evenings/' + ev.id + '/result', { team: 0, field: 'wins', delta: 1, reqId: 'fixpub-res' }); ok(call(A, 'POST', U, { teams: TEAMS, approvedExceptions: EXC, keepPublished: true }).status === 409, 'אחרי שנרשמו תוצאות אי אפשר לתקן הרכב');
  call(A, 'POST', '/api/evenings/' + ev.id + '/result', { team: 0, field: 'wins', delta: -1, reqId: 'fixpub-res2' });
  ok(call(A, 'POST', U, { teams: TEAMS, approvedExceptions: EXC, keepPublished: true }).status === 200 && JSON.stringify(ev.teams.map(t => t.pids)) === JSON.stringify(TEAMS.map(t => t.pids)) && ev.pub.state === 'published', 'אפשר להחזיר את ההרכב המקורי'); }
// 7. ביטול הפרסום מסתיר, והגרלה חדשה יוצרת טיוטה
ok(pub(ev, { action: 'cancel' }).status === 200 && view(P, ev).teams.length === 0 && view(P, ev).pub === undefined, 'ביטול מסתיר את ההרכב מהשחקנים');
ok(save(ev).status === 200 && ev.pub.state === 'draft', 'אחרי ביטול אפשר להגריל מחדש (טיוטה חדשה)');
ok(ev.pub.history.length >= 6, 'ההיסטוריה נשמרת לאורך ההגרלות (' + ev.pub.history.length + ')');

// 8. שינוי מועד, ביטול תזמון, ביטול הגרלה
const ev2 = mk('2027-01-12'); save(ev2); pub(ev2, { action: 'approve' }); Core.setClock(T0 + 3600e3);
pub(ev2, { action: 'schedule', date: '2027-01-11', time: '12:00' }); const first = ev2.pub.publishAt;
pub(ev2, { action: 'schedule', date: '2027-01-12', time: '09:00' }); ok(ev2.pub.publishAt !== first && ev2.pub.state === 'scheduled' && ev2.pub.history.some(h => h.action === 'rescheduled'), 'שינוי מועד הפרסום פועל');
Core.setClock(Date.parse(first) + 1000); Core.tick(db); ok(ev2.pub.state === 'scheduled', 'המועד הישן אינו מפרסם אחרי שהוחלף');
ok(pub(ev2, { action: 'unschedule' }).status === 200 && ev2.pub.state === 'approved', 'ביטול פרסום מתוזמן מחזיר למאושרת');
Core.setClock(Date.parse(ev2.pub.publishAt) + 1000); Core.tick(db); ok(view(P, ev2).teams.length === 0, 'אחרי ביטול תזמון לא מתפרסם');
pub(ev2, { action: 'schedule', date: '2027-01-13', time: '09:00' }); ok(pub(ev2, { action: 'cancel' }).status === 200 && ev2.pub.state === 'cancelled', 'ביטול הגרלה מתוזמנת');
Core.setClock(Date.UTC(2027, 0, 14)); Core.tick(db); ok(ev2.pub.state === 'cancelled' && view(P, ev2).teams.length === 0, 'הגרלה מבוטלת אינה מתפרסמת ואינה מוצגת');
ok(pub(ev2, { action: 'publish_now' }).status === 409, 'אי אפשר לפרסם הגרלה מבוטלת');

// 9. החלפה לפני פרסום מבטלת אישור ותזמון, וההרכב לא מתפרסם בלי אישור מחדש
Core.setClock(T0 + 7200e3); const ev3 = mk('2027-01-20'); save(ev3); pub(ev3, { action: 'approve' }); pub(ev3, { action: 'schedule', date: '2027-01-20', time: '12:00' });
r = call(A, 'POST', '/api/evenings/' + ev3.id + '/substitute', { out: ev3.teams[1].pids[0], in: db.players[15].id, approvedExceptions: EXC }); ok(r.status === 200 && ev3.pub.state === 'draft', 'החלפה אחרי אישור מחזירה לטיוטה');
Core.setClock(Date.UTC(2027, 0, 20, 12)); Core.tick(db); ok(view(P, ev3).teams.length === 0 && ev3.pub.state === 'draft', 'הרכב ששונה אחרי האישור לא מתפרסם');
// 10. הגנה: שינוי ישיר בנתונים אחרי אישור לא מתפרסם
Core.setClock(T0 + 8000e3); const ev4 = mk('2027-01-25'); save(ev4); pub(ev4, { action: 'approve' }); pub(ev4, { action: 'schedule', date: '2027-01-25', time: '12:00' });
{ const a = ev4.teams[0].pids[0]; ev4.teams[0].pids[0] = ev4.teams[1].pids[0]; ev4.teams[1].pids[0] = a; } Core.setClock(Date.UTC(2027, 0, 25, 12)); Core.tick(db); ok(ev4.pub.state === 'draft' && ev4.pub.history.some(h => h.action === 'blocked'), 'הרכב שאינו זהה לאושר נעצר ולא מתפרסם');
// 11. סיום ערב בלי פרסום נחסם
ok(call(A, 'POST', '/api/evenings/' + ev3.id + '/status', { status: 'played' }).status === 409, 'אי אפשר לסיים ערב שההרכב שלו לא פורסם');
// 12. הפעלה מחדש של השרת אינה מבטלת את מועד הפרסום
Core.setClock(Date.UTC(2027, 1, 1)); const ev5 = mk('2027-02-03'); save(ev5); pub(ev5, { action: 'approve' }); pub(ev5, { action: 'schedule', date: '2027-02-03', time: '15:00' }); const at5 = ev5.pub.publishAt, id5 = ev5.id, saved5 = sameTeams(ev5.teams);
repo.save(db); const repo2 = openRepo(dir), db2 = repo2.load(Core.newDb, Core.ensureSeed); const e5 = db2.evenings.find(e => e.id === id5);
ok(e5.pub.state === 'scheduled' && e5.pub.publishAt === at5 && e5.pub.history.length >= 3, 'אחרי הפעלה מחדש המועד והמצב נשמרו');
Core.setClock(Date.parse(at5) + 5000); const rr = Core.handle(db2, 'GET', '/api/state', P, {}); const p5 = rr.data.evenings.find(e => e.id === id5); ok(sameTeams(p5.teams) === saved5 && e5.pub.state === 'published', 'אחרי הפעלה מחדש ההרכב נחשף במועד, בלי מנהל');
ok(!JSON.stringify(rr.data).includes('"key":"' + db.adminKey) && rr.data.players.every(p => p.key === undefined), 'הפרסום לא חושף מפתחות');
// 13. גיבוי ושחזור שומרים מצב פרסום
const bk = call(A, 'GET', '/api/backup').data; ok(JSON.parse(JSON.stringify(bk)).evenings.find(e => e.id === id5).pub.state === 'published', 'גיבוי כולל את מצב הפרסום');
// 14. ערב ישן בלי pub (נתונים קיימים) נשאר גלוי
const old = db.evenings.find(e => e.id === Core.SEED_EVENING); ok(!old.pub && view(P, old).teams.length > 0, 'ערבים קיימים ללא מצב פרסום נשארים גלויים');
console.log('\n' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
