'use strict';
// כתבות: תוכן לפי ההרכב, כיסוי כל משתתף, בלי דירוגים ומידע פרטי, גרסאות, אישור, חשיפה יחד עם ההרכבים, החלפה, סיכום, תזמון, שמירה והפעלה מחדש
const fs = require('fs'), path = require('path'), os = require('os'), pub = f => require('../../public/' + f + '.js');
const Core = pub('core'), PZ = pub('personality'), SH = pub('share'), TL = pub('templates');
const { openRepo } = require('../../src/infrastructure/database/repository.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-news-')); let repo = openRepo(dir), db = repo.load(Core.newDb, Core.ensureSeed);
const A = db.adminKey, me = db.players[0], P = me.key, T0 = Date.UTC(2027, 0, 10, 9, 0, 0); let clock = T0; Core.setClock(clock);
const call = (key, m, u, b) => { const r = Core.handle(db, m, u, key, b || {}); if (r.save) repo.save(db); return r; };
const nm = i => db.players.find(p => p.id === i).name, ids = db.players.slice(0, 15).map(p => p.id), sub = db.players[15].id, COL = ['אדומים', 'כחולים', 'ירוקים'];
const EXC = ['size'].concat(['5', '4'].flatMap(l => COL.map(c => c + ':' + l)));
const teams = COL.map((color, i) => ({ color, pids: ids.filter((_, j) => j % 3 === i) }));
const mk = d => { call(A, 'POST', '/api/evenings', { date: d, time: '20:00' }); const ev = db.evenings.find(e => e.date === d); const r = call(A, 'POST', '/api/evenings/' + ev.id + '/teams', { teams, approvedExceptions: EXC }); if (r.status !== 200) console.log(r.data); return ev; };
const N = (ev, b, key) => call(key || A, 'POST', '/api/evenings/' + ev.id + '/news', b), PB = (ev, b) => call(A, 'POST', '/api/evenings/' + ev.id + '/publication', b);
const seen = (key, ev) => call(key, 'GET', '/api/state').data.evenings.find(e => e.id === ev.id), lineup = ev => JSON.stringify(ev.teams.map(t => [t.color, t.pids])), text = r => r.blocks.map(b => b.text).join('\n');

// מידע פרטי של שחקן, שאסור שיופיע בשום כתבה
let r = call(A, 'PUT', '/api/players/' + ids[1], { profile: { nick: 'הטיל', position: 'התקפה', traits: [{ id: PZ.CATALOG[0].id, pub: true }, { text: 'סודכמוס', pub: false }], weaknesses: 'חולשהחסויה', note: 'הערהחסויה' } }); ok(r.status === 200, 'פרופיל נשמר');
ok(call(P, 'PUT', '/api/players/' + ids[1], { profile: { nick: 'x' } }).status === 403, 'שחקן לא עורך פרופיל');
{ const s = JSON.stringify(call(P, 'GET', '/api/state').data); ok(!/סודכמוס|חולשהחסויה|הערהחסויה/.test(s), 'מאפיין פרטי, חולשות והערות אינם מגיעים לשחקן'); ok(/הטיל/.test(s), 'כינוי גלוי'); }

const ev = mk('2027-01-12'), pre = () => ev.news.pre;
ok(pre() && pre().state === 'draft' && pre().version === 1, 'שמירת הגרלה יוצרת טיוטת כתבה');
// בדיקות 1-3: לכל קבוצה, לכל משתתף, לפי מאפיינים ידועים
teams.forEach((t, i) => ok(pre().blocks.filter(b => b.color === t.color && b.k === 'teamhum' && b.text).length === 1, 'תיאור הומוריסטי לקבוצה ' + t.color));
ok(ids.every(i => pre().blocks.filter(b => b.pid === i).length === 1 && pre().blocks.find(b => b.pid === i).text.trim()), 'שורה אחת לכל משתתף');
ok(ids.every(i => { const t = pre().blocks.find(b => b.pid === i).text; return t.includes(nm(i)) || (i === ids[1] && t.includes('הטיל')); }), 'שם השחקן או הכינוי מופיע בשורה שלו');
ok(pre().blocks.every(b => !b.text.includes(nm(sub))), 'מי שאינו משתתף אינו מוזכר');
['title', 'intro', 'close'].forEach(id => ok(pre().blocks.some(b => b.id === id), 'קיים בלוק ' + id));
ok(pre().blocks.some(b => b.k === 'balance') && pre().blocks.filter(b => b.k === 'challenge').length === 3, 'הסבר איזון ואתגר לכל קבוצה');
const draws = JSON.stringify([ev.draw.strength, ev.draw.gap, db.official]), L0 = lineup(ev);
// גרסאות, רמות, ניקיון
const bad = [], rep = [], T = []; let last = text(pre());
for (let i = 0; i < 24; i++) {
  r = N(ev, { type: 'pre', action: 'generate', level: ['mild', 'hood', 'wild'][i % 3] }); const t = text(pre()); if (r.status !== 200 || t === last) bad.push('same' + i); T.push(t);
  const w = PZ.badWord(t); if (w) bad.push(w); if (/דירוג 5|דירוג 4|כוכב|סודכמוס|חולשהחסויה|הערהחסויה|\{|undefined|NaN/.test(t)) bad.push('leak ' + t.match(/דירוג 5|דירוג 4|כוכב|סודכמוס|חולשהחסויה|הערהחסויה|\{|undefined|NaN/)[0]);
  if (!ids.every(p => pre().blocks.some(b => b.pid === p && b.text))) bad.push('missing'); const pl = pre().blocks.filter(b => b.pid).map(b => b.text), was = new Set(last.split('\n')); rep.push(pl.filter(x => was.has(x)).length); last = t;
}
ok(!bad.length, '24 גרסאות: שונות, מלאות, בלי מילים רגישות, דירוגים או מידע פרטי ' + bad.slice(0, 4)); ok(rep.every(x => x === 0), 'אין שורת שחקן שחוזרת בגרסה העוקבת (' + rep.join(',') + ')');
ok(lineup(ev) === L0 && JSON.stringify([ev.draw.strength, ev.draw.gap, db.official]) === draws, '"תצחיק אותי יותר" אינו משנה הרכב, כוח, פער או דירוג');
ok(N(ev, { type: 'pre', action: 'generate', level: 'zzz' }).status === 400 && N(ev, { type: 'pre', action: 'generate' }, P).status === 403, 'רמה לא מוכרת ושחקן נדחים');
// עריכה, ניסוח אחר, חזרה
const b1 = pre().blocks.find(b => b.pid === ids[0]).id, t1 = pre().blocks.find(b => b.id === b1).text, other = pre().blocks.filter(b => b.id !== b1).map(b => b.text).join();
N(ev, { type: 'pre', action: 'reroll', block: b1 }); ok(pre().blocks.find(b => b.id === b1).text !== t1 && pre().blocks.filter(b => b.id !== b1).map(b => b.text).join() === other, 'ניסוח אחר מחליף משפט אחד בלבד');
N(ev, { type: 'pre', action: 'back' }); ok(pre().blocks.find(b => b.id === b1).text === t1, 'חזרה לגרסה הקודמת');
ok(N(ev, { type: 'pre', action: 'edit', blocks: { [b1]: '  ' } }).status === 400, 'אי אפשר לרוקן שורה של משתתף');
ok(N(ev, { type: 'pre', action: 'edit', blocks: { [b1]: 'משפט שלי על ' + nm(ids[0]) } }).status === 200 && pre().state === 'draft', 'עריכה ידנית נשמרת כטיוטה');
ok(N(ev, { type: 'pre', action: 'edit', blocks: { nope: 'x' } }).status === 400, 'בלוק לא קיים נדחה');
// הסתרה לפני חשיפה
const hid = m => { const v = seen(P, ev); ok(v.teams.length === 0 && !v.news && call(P, 'GET', '/api/evenings/' + ev.id + '/news').status !== 200 || !JSON.stringify(call(P, 'GET', '/api/evenings/' + ev.id + '/news').data).includes('blocks'), m); ok(!JSON.stringify(seen(P, ev)).includes('משפט שלי'), m + ' (תוכן)'); };
hid('טיוטה מוסתרת'); ok(N(ev, { type: 'pre', action: 'publish' }).status === 409, 'טיוטה אינה מתפרסמת');
ok(PB(ev, { action: 'approve', news: true }).status === 200 && pre().state === 'approved' && ev.pub.state === 'approved', 'אישור אחד להרכב ולכתבה'); hid('מאושר אך לא פורסם: מוסתר');
ok(N(ev, { type: 'pre', action: 'publish' }).status === 409, 'כתבה לא נחשפת לפני ההרכבים');
PB(ev, { action: 'schedule', date: '2027-01-11', time: '18:00' }); hid('מתוזמן: מוסתר'); clock = Date.UTC(2027, 0, 11, 16, 1); Core.setClock(clock); if (Core.tick(db)) repo.save(db);
{ const v = seen(P, ev); ok(v.teams.length === 3 && v.news && v.news.pre && v.news.pre.blocks.length === pre().blocks.length && /משפט שלי/.test(JSON.stringify(v.news)), 'במועד: ההרכבים והכתבה נחשפים יחד, בלי מנהל'); ok(v.news.pre.state === undefined && v.news.pre.history === undefined && v.news.pre.blocks.every(b => b.edited === undefined), 'השחקן לא מקבל מצב, היסטוריה או סימוני עריכה'); }
// דירוג עתידי אינו משנה כתבה שפורסמה
{ const b = JSON.stringify(pre().live); const m = Object.assign({}, db.official[ids[2]], { attack: 1.5, fitness: 0.5 }); ok(call(A, 'PUT', '/api/players/' + ids[2] + '/rating', { metrics: m }).status === 200, 'דירוג בחצי כוכב'); ok(JSON.stringify(pre().live) === b && seen(A, ev).news.pre.stale === false, 'שינוי דירוג לא משנה כתבה שפורסמה'); }
// גרסת עבודה חדשה אינה מחליפה את המפורסמת
{ const b = text(pre().live); N(ev, { type: 'pre', action: 'generate' }); ok(text(pre()) !== b && SH.whatsapp(seen(P, ev).news.pre, null, nm, '').includes('משפט שלי'), 'עד לאישור, השחקנים ממשיכים לראות את הנוסח שפורסם'); }
// החלפה
{ const v0 = pre().version, out = ids[4], tIn = ev.teams.find(t => t.pids.includes(out)), keep = pre().blocks.filter(b => b.pid && b.pid !== out).map(b => b.text).join(), stats0 = JSON.stringify(ev.stats);
  r = call(A, 'POST', '/api/evenings/' + ev.id + '/substitute', { out, in: sub }); if (r.status === 422) { ok(JSON.stringify(ev.stats) === stats0 && tIn.pids.includes(out), 'החלפה חורגת נדחית בלי לשנות דבר'); r = call(A, 'POST', '/api/evenings/' + ev.id + '/substitute', { out, in: sub, approvedExceptions: EXC }); }
  ok(r.status === 200 && pre().version === v0 + 1 && pre().state === 'draft', 'אחרי החלפה: גרסה חדשה שממתינה לאישור'); ok(!seen(P, ev).news, 'אחרי החלפה: הכתבה הישנה מוסתרת');
  ok(!text(pre()).includes(nm(out)) && pre().blocks.some(b => b.pid === sub && b.text.includes(nm(sub))), 'היוצא לא מוזכר, והנכנס מקבל שורה'); ok(pre().blocks.filter(b => b.pid && b.pid !== sub).map(b => b.text).join() === keep, 'שורות שאר השחקנים נשמרו'); ok(ev.draw.changed && pre().drawVersion === 2, 'גרסת ההרכב התקדמה');
  ok(!/נבדקו כל/.test(text(pre())), 'אחרי החלפה לא נטען שנבדקו כל החלוקות'); ok(N(ev, { type: 'pre', action: 'approve' }).status === 200 && N(ev, { type: 'pre', action: 'publish' }).status === 200 && seen(P, ev).news.pre, 'אישור ופרסום מחודשים'); }
// סיכום ערב
ok(N(ev, { type: 'post', action: 'generate' }).status === 409, 'אין סיכום לפני סיום הערב');
const part = ev.teams.flatMap(t => t.pids), st = (pid, field, n) => { for (let i = 0; i < n; i++) call(A, 'POST', '/api/evenings/' + ev.id + '/stat', { pid, field, delta: 1 }); }; st(part[0], 'goals', 3); st(part[6], 'goals', 1); st(part[7], 'assists', 2); for (let i = 0; i < 4; i++) call(A, 'POST', '/api/evenings/' + ev.id + '/result', { team: 1, field: 'wins', delta: 1 });
ok(call(A, 'POST', '/api/evenings/' + ev.id + '/status', { status: 'played' }).status === 200 && ev.news.post && ev.news.post.state === 'draft', 'סיום ערב יוצר טיוטת סיכום'); const post = () => ev.news.post;
ok(!seen(P, ev).news.post, 'טיוטת הסיכום מוסתרת'); const pro = post().blocks.filter(b => b.s === 'pro').map(b => b.text).join('\n'), hum = post().blocks.filter(b => b.s === 'hum');
ok(pro.includes(nm(part[0])) && /3/.test(pro) && pro.includes(nm(part[7])), 'סיכום מקצועי תואם לנתונים: ' + pro.slice(0, 0)); ok(part.every(i => hum.some(b => b.pid === i && b.text)), 'כל משתתף מוזכר בסיכום ההומוריסטי');
{ const none = part.filter(i => !((ev.stats[i] || {}).goals || (ev.stats[i] || {}).assists)), b2 = []; for (let i = 0; i < 12; i++) { N(ev, { type: 'post', action: 'generate', level: ['mild', 'hood', 'wild'][i % 3] }); none.forEach(p => { const t = post().blocks.find(b => b.pid === p).text; if (/(כבש|הבקיע|בישל) (\d|שער|שני|שלוש)/.test(t)) b2.push(t); }); const all = text(post()), w = PZ.badWord(all); if (w) b2.push(w); if (/\{|undefined|NaN|כוכב|סודכמוס|הערהחסויה/.test(all)) b2.push('leak'); if (/(^|[^א-ת])(הפסידו|הפסידה|תיקו של)/.test(all)) b2.push('loss ' + all.match(/.{20}(הפסידו|הפסידה|תיקו של).{20}/)); }
  ok(!b2.length, '12 גרסאות סיכום: אין שערים, הפסדים או תיקו שלא נרשמו ' + b2.slice(0, 3)); }
st(part[0], 'goals', 1); ok(seen(A, ev).news.post.stale === true, 'תיקון נתונים מסמן שהסיכום אינו מעודכן'); N(ev, { type: 'post', action: 'generate' }); ok(seen(A, ev).news.post.stale === false, 'גרסה חדשה לפי הנתונים המתוקנים');
ok(N(ev, { type: 'post', action: 'schedule', date: '2027-01-12', time: '09:00' }).status === 409, 'אין תזמון לפני אישור'); N(ev, { type: 'post', action: 'approve' }); ok(N(ev, { type: 'post', action: 'schedule', date: '2027-01-12', time: '09:00' }).status === 200 && !seen(P, ev).news.post, 'סיכום מתוזמן ומוסתר');
repo.save(db); const before = JSON.stringify(db.evenings); repo = openRepo(dir); db = repo.load(Core.newDb, Core.ensureSeed); ok(JSON.stringify(db.evenings.find(e => e.id === ev.id).news) === JSON.stringify(JSON.parse(before).find(e => e.id === ev.id).news), 'הכתבות, הגרסאות והתזמון שורדים הפעלה מחדש');
Core.setClock(Date.UTC(2027, 0, 12, 7, 1)); Core.tick(db); repo.save(db); const e2 = db.evenings.find(e => e.id === ev.id); ok(e2.news.post.state === 'published' && seen(P, e2).news.post, 'הסיכום התפרסם במועד');
// שיתוף
{ const v = seen(P, e2).news, w = SH.whatsapp(v.post, 'hum', nm, 'https://x.test/') + SH.whatsapp(v.post, 'pro', nm, 'https://x.test/') + SH.whatsapp(v.pre, null, nm, 'https://x.test/'); ok(part.every(i => w.includes(nm(i)) || i === ids[1]), 'וואטסאפ כולל כל משתתף'); ok(!db.players.some(p => w.includes(p.key)) && !w.includes(A) && !/\?k=/.test(w), 'אין מפתחות או קישורים אישיים בשיתוף'); }
// גיבוי ושחזור כולל כתבות
{ const bk = JSON.parse(JSON.stringify(call(A, 'GET', '/api/backup').data)), n = JSON.stringify(e2.news); N(e2, { type: 'post', action: 'hide' }); ok(call(A, 'POST', '/api/restore', { db: bk }).status === 200 && JSON.stringify(db.evenings.find(e => e.id === ev.id).news) === n, 'שחזור מגיבוי מחזיר את הכתבות'); }
ok(call(A, 'GET', '/api/players/' + part[0] + '/lines').data.lines.length === 2 && call(P, 'GET', '/api/players/' + part[0] + '/lines').status === 403, 'משפטים קודמים: למנהל בלבד');
{ const all = TL.all(); ok(all.length > 400 && all.every(x => x && (typeof x === 'string' || x.t || x[1])), 'מאגר התבניות שלם (' + all.length + ')'); }
// שוויון בצמרת: אף קבוצה לא מוכרזת כמנצחת, ותוצאות המשחקים מופיעות בסיכום המקצועי
{ const SM = pub('summary'), S2 = JSON.parse(JSON.stringify(db)), q = S2.evenings.find(e => e.id === ev.id); q.teams.forEach((t, i) => { t.wins = i < 2 ? 2 : 1; }); q.matches = [{ a: 0, b: 1, ga: 2, gb: 1 }]; let t = ''; for (let i = 0; i < 30; i++) t += SM.article(S2, ev.id, { seed: 's' + i, level: 'hood', usage: {} }).blocks.map(b => b.text).join('\n');
  ok(!/לקחו את הערב|האחרות לומדות/.test(t), 'שוויון: אין הכרזה על מנצחת יחידה'); ok(t.includes('אדומים מול כחולים: 2 מול 1'), 'תוצאות המשחקים בסיכום המקצועי'); }
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
