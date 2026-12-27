'use strict';
// V3.2: מצטייני המחזור, הצבעות, בחירה ידנית והיכל התהילה דרך הליבה. נתונים סינתטיים בלבד.
const pub = f => require('../../public/' + f + '.js'), Core = pub('core'), { league } = require('../helpers/synth.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
function mkDb(opt) { const L = league(opt), db = Core.newDb(); db.players = L.players.map((p, i) => Object.assign({ key: 'synthkey' + String(1000 + i), created: '2027-01-01T00:00:00.000Z' }, p));
  db.official = L.official; db.ratingHistory = []; db.evenings = L.evenings; db.submissions = []; db.dismissed = []; db.settings.legacyPassing = {}; db.rev++; return db; }
const db = mkDb({ nights: 6, seed: 4 }), A = db.adminKey, call = (key, m, u, b) => Core.handle(db, m, u, key, b || {});
const key = id => db.players.find(p => p.id === id).key, state = k => call(k || A, 'GET', '/api/state').data, evOf = (s, id) => s.evenings.find(e => e.id === id);
const last = db.evenings[db.evenings.length - 1], E = '/api/evenings/' + last.id, ids = last.teams[0].pids.concat(last.teams[1].pids, last.teams[2].pids);

// --- מצב ציבורי ---
{ const s = state(), a = evOf(s, last.id).awards;
  ok(s.evenings.filter(e => e.status === 'played').every(e => e.awards && e.awards.awards.mvp), 'לכל ערב ששוחק יש מצטיינים');
  ok(a.status === 'preliminary' && a.table.length === ids.length && a.awards.team.title === 'קבוצת המחזור', 'מנהל רואה את טבלת המועמדים המלאה');
  const p = state(key(ids[0])), pa = evOf(p, last.id).awards;
  ok(pa && !pa.table && pa.awards.mvp.winners.join() === a.awards.mvp.winners.join(), 'שחקן רואה את הזוכים בלי טבלת המועמדים');
  ok(!evOf(p, last.id).learnedSnapshot && JSON.stringify(pa).indexOf('הערכת מנהל ') < 0, 'אין חשיפה של הערכת מנהל או של דירוג מחושב לשחקנים');
  ok(s.hall && s.hall.current === 1 && s.hall.seasons[1].evenings === 6 && s.hall.all.evenings === 6 && p.hall.seasons[1].titles.goldenBoot, 'היכל התהילה לעונה ולכל התקופות, גם לשחקנים'); }

// --- הצבעות ---
{ const [v1, v2, v3, v4, c] = ids;
  ok(call(key(v1), 'POST', E + '/mvp', { candidate: v1 }).status === 400, 'אין הצבעה עצמית');
  ok(call(A, 'POST', E + '/mvp', { candidate: c }).status === 403, 'מנהל אינו מצביע כשחקן');
  ok(call(key(v1), 'POST', E + '/mvp', { candidate: 'nobody' }).status === 400, 'אין הצבעה למי שלא שיחק');
  [v1, v2, v3].forEach(v => call(key(v), 'POST', E + '/mvp', { candidate: c })); call(key(v1), 'POST', E + '/mvp', { candidate: c });
  ok(Object.keys(last.mvp).length === 3 && evOf(state(), last.id).awards.voters === 3, 'הצבעה חוזרת אינה נספרת פעמיים');
  ok(call(key(v1), 'POST', E + '/mvp', { candidate: v2 }).status === 200 && last.mvp[v1] === v2, 'אפשר לשנות הצבעה עד הסגירה');
  ok(call(key(v1), 'POST', E + '/votes', { closed: true }).status === 403, 'רק מנהל סוגר הצבעות');
  ok(call(A, 'POST', E + '/votes', { closed: true }).status === 200 && evOf(state(), last.id).awards.status === 'final', 'סגירת ההצבעות: מצטיין סופי');
  ok(call(key(v4), 'POST', E + '/mvp', { candidate: c }).status === 409 && !last.mvp[v4], 'אחרי הסגירה אין הצבעות');
  ok(call(A, 'POST', E + '/votes', { closed: false }).status === 200 && evOf(state(), last.id).awards.status === 'preliminary', 'אפשר לפתוח מחדש'); }

// --- תיקון תוצאה מעדכן את המצטיינים, ואין שינוי דירוג ---
{ const before = evOf(state(), last.id).awards, offBefore = JSON.stringify(db.official), histBefore = db.ratingHistory.length;
  const low = before.table[before.table.length - 1].pid; let st = 200;
  for (let i = 0; i < 9 && st === 200; i++) st = call(A, 'POST', E + '/stat', { pid: low, field: 'goals', delta: 1 }).status;
  const after = evOf(state(), last.id).awards;
  ok(st === 200 && after.awards.topScorer.winners.join() === low && after.awards.topScorer.value >= 9, 'תיקון שערים מעדכן את מלך השערים');
  ok(JSON.stringify(after.table) !== JSON.stringify(before.table) && state().hall.all.records[0].holders.some(h => h.pid === low), 'הציונים והשיאים מחושבים מחדש אחרי תיקון');
  ok(JSON.stringify(db.official) === offBefore && db.ratingHistory.length === histBefore, 'תואר אינו משנה דירוג רשמי'); }

// --- אין בונוס כפול: התואר אינו מזין את מנוע הלמידה ---
{ const l0 = JSON.stringify(state().learning.players), c = ids[5];
  ok(call(A, 'POST', E + '/award', { pid: c, reason: 'x' }).status === 400 && call(A, 'POST', E + '/award', { pid: 'nobody', reason: 'סיבה מלאה' }).status === 400, 'בחירה ידנית מחייבת נימוק ושחקן שהשתתף');
  ok(call(key(c), 'POST', E + '/award', { pid: c, reason: 'סיבה מלאה' }).status === 403, 'רק מנהל בוחר ידנית');
  ok(call(A, 'POST', E + '/award', { pid: c, reason: 'הוביל את הקבוצה בהגנה' }).status === 200, 'בחירה ידנית נשמרת');
  const m = evOf(state(key(ids[0])), last.id).awards.awards.mvp;
  ok(m.manual && m.manual.pid === c && m.manual.reason === 'הוביל את הקבוצה בהגנה' && Array.isArray(m.manual.algorithm) && Array.isArray(m.winners), 'הבחירה הידנית מוצגת בנפרד מבחירת האלגוריתם, עם הנימוק');
  ok(state().hall.all.mvpTable.some(x => x.pid === c), 'היכל התהילה סופר את הבחירה הסופית');
  ok(JSON.stringify(state().learning.players) === l0, 'אין בונוס כפול: זכייה בתואר אינה משנה את הדירוג המחושב');
  ok(call(A, 'POST', E + '/award', { clear: true }).status === 200 && !evOf(state(), last.id).awards.awards.mvp.manual, 'ביטול הבחירה הידנית'); }

// --- אידמפוטנטיות ---
{ const a = JSON.stringify(state().evenings.map(e => e.awards)), h = JSON.stringify(state().hall); const rev = db.rev;
  ok(JSON.stringify(state().evenings.map(e => e.awards)) === a && JSON.stringify(state().hall) === h && db.rev === rev, 'חישוב חוזר אינו יוצר כפילויות ואינו משנה את המסד'); }

// --- תארים נשמרים בין עונות ---
{ const h1 = JSON.stringify(state().hall.seasons[1].titles);
  ok(call(A, 'POST', '/api/season', { action: 'start' }).status === 200, 'עונה חדשה');
  const s = state();
  ok(s.hall.current === 2 && JSON.stringify(s.hall.seasons[1].titles) === h1, 'תארי העונה הקודמת נשמרים');
  ok(s.hall.seasons[2].evenings === 0 && Object.values(s.hall.seasons[2].titles).every(t => t.none) && s.hall.all.evenings === 6, 'העונה החדשה מתחילה ריקה, וכל התקופות כוללות את ההיסטוריה'); }

console.log('awards-core: ' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
