'use strict';
// דירוגים בעת ההגרלה נשמרים בצילום; שינוי דירוג אחר כך לא משנה משחק היסטורי. כולל מעבר דרך SQLite.
const fs = require('fs'), path = require('path'), os = require('os');
const Core = require('../../public/core.js'), Eng = require('../../public/engine.js');
const { openRepo, canon } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-snap-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey, call = (m, u, b, k) => { const r = Core.handle(db, m, u, k || A, b || {}); if (r.save) repo.save(db); return r; };
let r = call('POST', '/api/evenings', { date: '2027-03-03' }); ok(r.status === 200, 'ערב נפתח');
const ev = db.evenings.find(e => e.date === '2027-03-03'), ids = db.players.slice(0, 12).map(p => p.id);
ids.forEach(id => call('POST', '/api/evenings/' + ev.id + '/attendance', { pid: id, status: 'yes' }));
const out = Eng.search(Eng.buildCtx({ ids, ratings: Core.effRatings(db), traits: {}, settings: db.settings, k: 3 }), {});
const teams = out.best.map((pids, i) => ({ color: ['אדומים', 'כחולים', 'ירוקים'][i], pids }));
r = call('POST', '/api/evenings/' + ev.id + '/teams', { teams, approvedExceptions: ['size', 'אדומים:5', 'כחולים:5', 'ירוקים:5', 'אדומים:4', 'כחולים:4', 'ירוקים:4'] });
ok(r.status === 200, 'הרכבים נשמרו: ' + (r.data && r.data.error));
let e = db.evenings.find(x => x.id === ev.id), p0 = e.teams[0].pids[0], snap0 = JSON.stringify(e.ratingSnapshot[p0]), str0 = JSON.stringify(e.draw.strength);
ok(Object.keys(e.ratingSnapshot).length === 12, 'צילום דירוגים לכל 12 המשתתפים');
ok(snap0 === JSON.stringify(db.official[p0]), 'הצילום זהה לדירוג הרשמי בעת ההגרלה');
r = call('PUT', '/api/players/' + p0 + '/rating', { metrics: { general: 1, attack: 1, defense: 1, fitness: 1, control: 1, passing: 1 }, source: 'בדיקה' });
ok(r.status === 200 && db.official[p0].general === 1, 'הדירוג הרשמי השתנה');
e = db.evenings.find(x => x.id === ev.id); ok(JSON.stringify(e.ratingSnapshot[p0]) === snap0 && JSON.stringify(e.draw.strength) === str0, 'משחק היסטורי לא הושפע משינוי הדירוג');
// התמדה דרך SQLite
repo.store.close(); repo = openRepo(dir); const d2 = repo.load(Core.newDb, Core.ensureSeed), e2 = d2.evenings.find(x => x.id === ev.id);
ok(canon(e2.ratingSnapshot) === canon(e.ratingSnapshot), 'צילום הדירוגים שרד סגירה ופתיחה של SQLite');
ok(canon(e2.draw) === canon(e.draw), 'נתוני ההגרלה (strength/gap/meta) שרדו');
// החלפת שחקן: הנכנס מצולם, היוצא נמחק
db = d2; const bench = db.players.find(p => ids.indexOf(p.id) < 0 && p.active), outP = e2.teams[1].pids[0];
r = call('POST', '/api/evenings/' + ev.id + '/substitute', { out: outP, 'in': bench.id, approvedExceptions: ['אדומים:5', 'כחולים:5', 'ירוקים:5', 'אדומים:4', 'כחולים:4', 'ירוקים:4'], reqId: 'r1' });
if (r.status === 200) { const e3 = db.evenings.find(x => x.id === ev.id); ok(!e3.ratingSnapshot[outP] && JSON.stringify(e3.ratingSnapshot[bench.id]) === JSON.stringify(db.official[bench.id]) && e3.ratingSnapshotSource[bench.id] === 'substitute', 'החלפה: היוצא הוסר, הנכנס צולם'); const rr = openRepo(dir); const d4 = rr.load(Core.newDb, Core.ensureSeed); ok(canon(d4.evenings.find(x => x.id === ev.id).ratingSnapshot) === canon(e3.ratingSnapshot) && rr.store.integrity().ok, 'צילום אחרי החלפה נשמר ב-SQLite ושלמות תקינה'); }
else ok(false, 'החלפה נכשלה: ' + r.data.error);
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
