'use strict';
// מעבר עונה: ארכיון בלי מחיקה, ספירה מאפס, ביטול, הרשאות, התמדה ב-SQLite
const fs = require('fs'), path = require('path'), os = require('os');
const Core = require('../../public/core.js'), SM = require('../../public/summary.js');
const { openRepo, canon } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-season-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey, P = db.players[0], call = (k, m, u, b) => Core.handle(db, m, u, k, b || {}), season = (k, a) => call(k, 'POST', '/api/season', { action: a });
const state = k => call(k, 'GET', '/api/state').data, E = id => db.evenings.find(e => e.id === id), sum = (st, f) => Object.values(st.players).reduce((s, x) => s + x[f], 0);
const first = db.evenings[0], evBefore = canon(first), total = sum(Core.computeStats(db), 'goals'), official = canon(db.official), keys = db.players.map(p => p.key).join();

// לפני מעבר
ok(Core.currentSeason(db) === 1, 'ליגה קיימת בלי סימון עונות היא בעונה 1');
ok(canon(Core.seasonView(db).evenings) === canon(db.evenings), 'בעונה הראשונה כל הערבים נספרים');
ok(season(P.key, 'start').status === 403 && season(P.key, 'undo').status === 403, 'שחקן לא יכול לפתוח או לבטל עונה');
ok(season('bad', 'start').status === 401, 'בלי מפתח תקין: 401');
ok(season(A, 'undo').status === 409, 'אין עונה קודמת לבטל'); ok(season(A, 'x').status === 400, 'פעולה לא מוכרת: 400');

// ערב פתוח עם תוצאות חוסם, ערב קרוב בלי תוצאות לא
call(A, 'POST', '/api/evenings', { date: '2026-12-20' }); const up = 'e-20261220', ids = db.players.map(p => p.id);
call(P.key, 'POST', '/api/evenings/' + up + '/rsvp', { status: 'yes' });
E(up).teams = [{ color: 'אדומים', pids: ids.slice(0, 5), wins: 1, losses: null, draws: null }, { color: 'כחולים', pids: ids.slice(5, 10), wins: 0, losses: null, draws: null }];
let r = season(A, 'start'); ok(r.status === 409 && /20\.12\.2026/.test(r.data.error) && !first.season, 'ערב פתוח עם תוצאות חוסם את המעבר, ולא משנה דבר');
E(up).teams[0].wins = 0;

// המעבר
r = season(A, 'start'); ok(r.status === 200 && r.save === true, 'פתיחת עונה חדשה נשמרת'); ok(Core.currentSeason(db) === 2, 'העונה הנוכחית: 2');
ok(first.season === 1, 'הערב שהסתיים עבר לארכיון של עונה 1'); ok(!E(up).season && E(up).attendance[P.id] === 'yes' && E(up).teams.length === 2, 'הערב הקרוב עבר לעונה החדשה עם האישורים וההרכבים');
{ const c = JSON.parse(JSON.stringify(first)); delete c.season; ok(canon(c) === evBefore, 'נתוני הערב בארכיון לא השתנו'); }
ok(canon(db.official) === official && db.players.map(p => p.key).join() === keys, 'דירוגים וקישורים אישיים לא השתנו');
const cur = Core.computeStats(Core.seasonView(db)); ok(['goals', 'assists', 'wins', 'nights', 'mvpTitles'].every(f => sum(cur, f) === 0), 'הספירה בעונה החדשה מתחילה מאפס');
ok(sum(Core.computeStats(Core.seasonView(db, 1)), 'goals') === total && sum(Core.computeStats(Core.seasonView(db, 'all')), 'goals') === total, 'עונה 1 וכל העונות מציגות את הסך המקורי');
ok(season(A, 'start').status === 409 && Core.currentSeason(db) === 2, 'לחיצה כפולה לא פותחת שתי עונות');
const sp = state(P.key); ok(sp.evenings.find(e => e.id === first.id).season === 1, 'השחקן רואה את הארכיון'); ok(Object.values(sp.perf.players).every(p => p.nights === 0), 'מדדי ההצלחה האישיים נספרים מחדש');
ok(state(A).perf.meta.evenings === 1, 'מודל התחזית ממשיך ללמוד מכל העונות');

// התמדה, גיבוי ושחזור
repo.save(db); const repo2 = openRepo(dir), db2 = repo2.load(Core.newDb, Core.ensureSeed); ok(canon(db2) === canon(db), 'העונות נשמרות אחרי הפעלה מחדש');
const bk = JSON.parse(JSON.stringify(call(A, 'GET', '/api/backup').data)), bad = JSON.parse(JSON.stringify(bk)); bad.evenings[0].season = 0;
ok(call(A, 'POST', '/api/restore', { db: bad }).status === 400, 'גיבוי עם מספר עונה פסול נדחה'); ok(call(A, 'POST', '/api/restore', { db: bk }).status === 200 && Core.currentSeason(db) === 2, 'גיבוי ושחזור שומרים את העונות');

// ביטול
r = season(A, 'undo'); ok(r.status === 200 && Core.currentSeason(db) === 1 && canon(db.evenings[0]) === evBefore, 'ביטול המעבר מחזיר בדיוק את המצב הקודם');
season(A, 'start'); const e2 = E(up); e2.teams[0].wins = 2; e2.stats[ids[0]] = { goals: 1, assists: 0 }; e2.status = 'played';
ok(season(A, 'undo').status === 409, 'אחרי ערב שהסתיים בעונה החדשה אי אפשר לבטל');
ok(sum(Core.computeStats(Core.seasonView(db)), 'goals') === 1 && sum(Core.computeStats(db), 'goals') === total + 1, 'העונה החדשה סופרת רק את הערבים שלה');
const pro = SM.professional(db, up, { baseUrl: 'https://x.test/' }); ok(/הערב הראשון בעונה/.test(pro), 'סיכום הערב: שיאי העונה נמדדים מול העונה הנוכחית בלבד');
r = season(A, 'start'); ok(r.status === 200 && Core.currentSeason(db) === 3 && e2.season === 2 && db.evenings[0].season === 1, 'אפשר להמשיך לעונה שלישית והארכיונים נפרדים');
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
