'use strict';
// V3.2 סעיפים 38 עד 42 ו-47: מצטיינים בסיכום המחזור, טריגרים חדשים להומור, שלוש רמות, ובלי מידע פרטי. נתונים סינתטיים בלבד.
const pub = f => require('../../public/' + f + '.js'), Core = pub('core'), Sum = pub('summary'), TL = pub('templates'), H = pub('humor'), TA = pub('team-analysis'), PZ = pub('personality'), { league } = require('../helpers/synth.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const L = league({ nights: 7, seed: 5 }), db = Core.newDb(); db.players = L.players.map((p, i) => Object.assign({ key: 'synthkey' + String(1000 + i), created: '2027-01-01T00:00:00.000Z' }, p));
db.official = L.official; db.ratingHistory = []; db.evenings = L.evenings; db.submissions = []; db.dismissed = []; db.rev++;
const A = db.adminKey, call = (k, m, u, b) => Core.handle(db, m, u, k, b || {}), ev = db.evenings[6], ids = ev.teams[0].pids.concat(ev.teams[1].pids, ev.teams[2].pids);
db.submissions.push({ rater: 'admin', target: ids[0], evening: ev.id, date: ev.date, ts: '2027-02-16T22:00:00.000Z', metrics: { general: 5, attack: 5, defense: 5, fitness: 5, control: 5, passing: 5, technique: 5, teamwork: 5 }, note: 'הערה פרטית של המנהל' }); db.rev++;
const st = () => call(A, 'GET', '/api/state').data, aw = () => st().evenings.find(e => e.id === ev.id).awards;
const text = a => a.blocks.map(b => b.text).join('\n');

// --- סיכום מקצועי והומוריסטי עם מצטיינים ---
{ const R = aw(), mvp = R.awards.mvp.winners, name = id => db.players.find(p => p.id === id).name;
  const art = Sum.article(db, ev.id, { seed: 's1', level: 'hood', usage: {}, awards: R }), t = text(art);
  ok(mvp.length > 0 && mvp.every(i => t.indexOf(name(i)) >= 0) && /שחקן המחזור/.test(t), 'סיכום המחזור כולל את שחקן המחזור');
  ok(art.blocks.some(b => b.group === 'מצטייני המחזור' && b.s === 'pro') && art.blocks.some(b => b.group === 'המצטיינים' && b.s === 'hum'), 'המצטיינים מופיעים בחלק המקצועי ובחלק ההומוריסטי');
  ok(/ראשוני/.test(t), 'לפני סגירת ההצבעות הבחירה מסומנת כראשונית');
  ok(!/\d+(\.\d+)? מתוך 100|הערכת מנהל|הערה פרטית|ביטחון|מחושב|כוכב/.test(t), 'הסיכום הציבורי בלי ציונים, דירוגים, הערכות מנהל או הערות פרטיות');
  ok(ids.every(i => t.indexOf(name(i)) >= 0), 'כל משתתף מופיע בסיכום');
  const pro = Sum.professional(st(), ev.id, {}); ok(/מצטייני המחזור/.test(pro) && /שחקן המחזור/.test(pro) && !/הערכת מנהל|מתוך 100/.test(pro), 'סיכום הוואטסאפ מהלקוח כולל מצטיינים ואינו כולל מידע פרטי');
  call(A, 'POST', '/api/evenings/' + ev.id + '/votes', { closed: true });
  ok(!/ראשוני/.test(text(Sum.article(db, ev.id, { seed: 's1', level: 'hood', usage: {}, awards: aw() }))), 'אחרי סגירת ההצבעות הבחירה סופית');
  call(A, 'POST', '/api/evenings/' + ev.id + '/award', { pid: ids[9], reason: 'נימוק פנימי של המנהל' });
  const t2 = text(Sum.article(db, ev.id, { seed: 's1', level: 'hood', usage: {}, awards: aw() }));
  ok(/בחירת מנהל/.test(t2) && t2.indexOf(name(ids[9])) >= 0 && t2.indexOf('נימוק פנימי') < 0, 'בחירה ידנית מסומנת כבחירת מנהל, והנימוק אינו נכנס לסיכום הציבורי');
  call(A, 'POST', '/api/evenings/' + ev.id + '/award', { clear: true });
  const noAw = Sum.article(db, ev.id, { seed: 's1', level: 'hood', usage: {} }); ok(!noAw.blocks.some(b => b.group === 'המצטיינים'), 'בלי נתוני מצטיינים אין שורות מצטיינים מומצאות'); }

// --- שלוש רמות הומור, "תצחיק אותי יותר", בלי חזרה ---
{ const R = aw(), one = (lvl, seed, usage) => Sum.article(db, ev.id, { seed, level: lvl, usage: usage || {}, awards: R });
  ok(H.LEVELS.length === 3 && Object.keys(TL.AWARD).every(k => [1, 2, 3].every(n => TL.AWARD[k].some(t => t[0] === n))), 'לכל תואר יש תבניות בשלוש רמות ההומור');
  ok(['streak', 'drought', 'mvp', 'improved'].every(k => [1, 2, 3].every(n => TL.FACT[k].some(t => t[0] === n))) && [1, 2, 3].every(n => TL.COMBO.maestro.some(t => t[0] === n)), 'לטריגרים החדשים יש תבניות בשלוש רמות');
  const mild = one('mild', 'a'), wild = one('wild', 'a'); ok(text(mild) !== text(wild), 'רמת הומור אחרת מפיקה נוסח אחר');
  const lvOf = {}; TL.all().forEach(x => { lvOf[x.id] = x.lvl; }); const pl = a => a.picks.map(p => lvOf[p.slice(p.indexOf(':') + 1)]).filter(x => x != null);
  ok(pl(mild).length > 0 && pl(mild).every(x => x === 1) && pl(wild).some(x => x === 3), 'ברמה הקלילה אין עקיצות, וברמה הגבוהה יש');
  const a1 = one('hood', 'x1'), usage = {}; a1.picks.forEach((p, i) => { usage[p] = i + 1; }); const a2 = one('hood', 'x2', usage);
  const line = a => (a.blocks.find(b => b.id === 'aw-mvp') || {}).text; ok(line(a1) && line(a2) && line(a1) !== line(a2), 'היסטוריית התבניות מונעת חזרה על אותו משפט למצטיין');
  const bad = /בית משפט|שופט|כתב אישום|עורך דין|משטרה|מעצר|נאשם|תביעה|פסק דין/, hum = /טיפש|עלוב|כישלון|מביך|חלש|גרוע|שמן|זקן/;
  const allT = TL.all().map(x => x.t).concat(Sum.allTemplates ? Sum.allTemplates().map(x => x.t || x) : []);
  ok(!allT.some(t => bad.test(t)), 'אין הומור משפטי בתבניות'); ok(!allT.some(t => hum.test(t)), 'אין השפלה בתבניות'); }

// --- טריגרים חדשים: רצף, יובש, מצטיין קודם, טכני + קבוצתי ---
{ const c = H.ctx('seed', 'hood', {}), tr = { ids: [], custom: [], nick: null, position: null };
  ok(/5/.test(H.playerPre(c, 'p', { n: 'בדיקה', traits: tr, facts: { streak: 5 } })), 'רצף כיבושים מוזכר עם המספר שנרשם');
  ok(/4/.test(H.playerPre(H.ctx('s2', 'hood', {}), 'p', { n: 'בדיקה', traits: tr, facts: { drought: 4 } })), 'יובש מוזכר עם המספר שנרשם');
  ok(/שחקן המחזור/.test(H.playerPre(H.ctx('s3', 'mild', {}), 'p', { n: 'בדיקה', traits: tr, facts: { mvp: true } })), 'שחקן המחזור הקודם מוזכר בכתבת טרום המשחק');
  ok(TA.combos(['a', 'b', 'c'], { a: ['tech'], b: ['teamplay'], c: [] }).some(x => x.id === 'maestro' && x.a === 'a' && x.b === 'b'), 'שילוב של שחקן טכני עם שחקן קבוצתי מזוהה');
  ok(!TA.combos(['a', 'c'], { a: ['tech', 'teamplay'], c: [] }).some(x => x.id === 'maestro'), 'שחקן אחד אינו שילוב');
  ok(PZ.fromRatings({ technique: 5, teamwork: 5, control: 3 }).join() === 'tech,teamplay' && !PZ.fromRatings({ technique: 3, control: 5 }).includes('tech') && PZ.fromRatings({ technique: null, control: 5 }).includes('tech') && !PZ.fromRatings({ technique: 1, teamwork: 1 }).length, 'מאפיינים מהמדדים החדשים: רק מדד שיא, ומדד נמוך אינו הופך לבדיחה'); }

// --- כתבת טרום משחק מהשרת: רצף אמיתי מהרישום ---
{ const d2 = JSON.parse(JSON.stringify(db)); d2.rev++; const star = ids[0]; d2.evenings.forEach(e => { if (e.stats[star]) e.stats[star].goals = Math.max(1, e.stats[star].goals); });
  const c2 = (k, m, u, b) => Core.handle(d2, m, u, k, b || {});
  ok(c2(A, 'POST', '/api/evenings', { date: '2027-03-30', time: '20:00', place: '', note: '' }).status === 200, 'ערב חדש');
  const ne = d2.evenings.find(e => e.status === 'upcoming'); d2.players.forEach(p => { ne.attendance[p.id] = 'yes'; });
  const Eng = pub('engine'), R = {}; d2.players.forEach(p => { R[p.id] = d2.official[p.id]; });
  const res = Eng.search(Eng.buildCtx({ ids: d2.players.map(p => p.id), ratings: R, official: d2.official, traits: {}, settings: d2.settings, k: 3 }), {});
  const teams = res.cands[0].map((t, i) => ({ color: ['אדומים', 'כחולים', 'ירוקים'][i], pids: t }));
  const r = c2(A, 'POST', '/api/evenings/' + ne.id + '/teams', { teams }); ok(r.status === 200, 'ההרכב נשמר (' + r.status + ' ' + (r.data.error || '') + ')');
  const pre = ne.news && ne.news.pre, lineTxt = pre && (pre.blocks.find(b => b.pid === star) || {}).text, n = d2.evenings.filter(e => e.status === 'played' && e.stats[star]).length;
  ok(pre && pre.blocks.filter(b => b.pid).length === 15, 'בכתבת טרום המשחק יש משפט לכל משתתף');
  let seen = false; for (let i = 0; i < 12 && !seen; i++) { const x = c2(A, 'POST', '/api/evenings/' + ne.id + '/news', { type: 'pre', action: 'generate' }); const b = ne.news.pre.blocks.find(q => q.pid === star); if (b && b.text.indexOf(String(n)) >= 0 && /ברצף/.test(b.text)) seen = true; if (x.status !== 200) break; }
  ok(seen || /ברצף/.test(lineTxt || ''), 'רצף כיבושים אמיתי מהרישום יכול להופיע בכתבה (' + n + ' ערבים)'); }

console.log('content-v32: ' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
