'use strict';
// בדיקות קבלה למצטייני המחזור ולהיכל התהילה (V3.2, סעיפים 31 עד 35 ו-47). כל הנתונים סינתטיים.
const A = require('../../src/domain/awards/awards.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const R = (g, a, d) => ({ general: g, attack: a, defense: d });
// ערב סינתטי: שלוש קבוצות של שלושה. t = [ניצחונות, הפסדים, תיקו] לכל קבוצה
function mkEv(o) {
  o = o || {}; const ids = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3'], t = o.t || [[3, 1, 0], [2, 2, 0], [1, 3, 0]];
  return { id: o.id || 'e1', date: o.date || '2027-01-05', status: 'played', defTrack: !!o.defTrack, mvp: o.mvp || {}, matches: o.matches || [],
    teams: [0, 1, 2].map(i => ({ color: ['אדומים', 'כחולים', 'ירוקים'][i], pids: ids.slice(i * 3, i * 3 + 3), wins: t[i][0], losses: t[i][1], draws: t[i][2] })),
    stats: Object.assign({}, ...ids.map(id => ({ [id]: Object.assign({ goals: 0, assists: 0 }, (o.stats || {})[id]) }))) };
}
const OFF = { a1: R(5, 5, 2), a2: R(3, 3, 3), a3: R(2, 1.5, 4), b1: R(4, 4, 3), b2: R(3, 3, 3), b3: R(1, 1, 1), c1: R(3.5, 4, 2), c2: R(2.5, 2, 2), c3: R(2, 2, 3) };
const run = (ev, x) => A.evening(Object.assign({ ev, official: OFF, prior: {}, expectedShare: null, submissions: [] }, x || {}));

// --- משקלים ---
ok(Object.values(A.W).reduce((s, x) => s + x, 0) === 100 && A.W.wins === 25 && A.W.personal === 25 && A.W.expected === 20 && A.W.teamwork === 15 && A.W.votes === 10 && A.W.admin === 5, 'משקלי שחקן המחזור: 25/25/20/15/10/5');

// --- מגן יכול לזכות ---
{ const ev = mkEv({ defTrack: true, stats: { a3: { steals: 6, stops: 4, saves: 2 }, a1: { goals: 1 }, b1: { goals: 2 }, c1: { goals: 2, assists: 0 } },
    matches: [{ a: 0, b: 1, ga: 2, gb: 0 }, { a: 0, b: 2, ga: 1, gb: 0 }, { a: 1, b: 2, ga: 2, gb: 2 }] }), r = run(ev);
  ok(r.awards.mvp.winners.length === 1 && r.awards.mvp.winners[0] === 'a3', 'מגן בלי שערים יכול לזכות בשחקן המחזור (' + r.awards.mvp.winners + ')');
  const row = r.table.find(x => x.pid === 'a3'); ok(row.defensive && /הגנ/.test(row.components[1].why) && row.components[1].value === 1, 'שחקן הגנתי נמדד לפי פעולות הגנה ושערי חובה, לא לפי שערים');
  ok(r.awards.defense.winners[0] === 'a3' && r.awards.defense.basis === 'פעולות הגנה שנמדדו', 'מצטיין ההגנה לפי פעולות שנמדדו'); }

// --- שחקן בעל כוכב אחד יכול לזכות, ואין עדיפות לחמישה כוכבים ---
{ const ev = mkEv({ t: [[1, 3, 0], [3, 1, 0], [2, 2, 0]], stats: { b3: { goals: 4, assists: 2 }, a1: { goals: 1 } } }), r = run(ev);
  ok(r.awards.mvp.winners.join() === 'b3', 'שחקן בעל כוכב אחד זוכה כשהוא הטוב בערב');
  const off2 = JSON.parse(JSON.stringify(OFF)); Object.keys(off2).forEach(k => { const o = off2[k]; o.general = 6 - o.general; if (!(o.defense > o.attack)) { o.attack = 5; o.defense = 1; } });
  const r2 = run(ev, { official: Object.assign({}, off2) }), sc = t => JSON.stringify(t.table.map(x => [x.pid, x.score]).sort());
  ok(sc(r) === sc(r2), 'הדירוג בכוכבים אינו נכנס לציון: היפוך הדירוגים הכלליים אינו משנה אף ציון');
  ok(r.awards.surprise && r.awards.surprise.winners.join() === 'b3', 'הפתעת המחזור: תפוקה גבוהה ביחס לדירוג'); }

// --- מי שלא שיחק אינו מועמד, והצבעות לא תקינות אינן נספרות ---
{ const ev = mkEv({ stats: { a1: { goals: 2 } }, mvp: { a1: 'a1', zz: 'a2', b1: 'zz', b2: 'a2', b3: 'a2', c1: 'a2' } }), r = run(ev);
  ok(!r.table.some(x => x.pid === 'zz') && Object.values(r.awards).every(a => (a.winners || []).indexOf('zz') < 0), 'שחקן שלא השתתף אינו מועמד לאף תואר');
  ok(r.voters === 4 && r.votesCounted, 'הצבעה עצמית והצבעה של מי שלא שיחק אינן נספרות (' + r.voters + ')');
  const v = r.table.find(x => x.pid === 'a2').components[4]; ok(v.value === 1 && /3 קולות/.test(v.why), 'קול אחד לכל מצביע: שלושה קולות תקינים למועמד');
  const few = run(mkEv({ stats: { a1: { goals: 2 } }, mvp: { b1: 'a2', b2: 'a2' } })); ok(!few.votesCounted && few.table[0].components[4].value === null && few.table[0].components[4].weight === 0, 'פחות משלושה מצביעים: רכיב ההצבעות מוחרג והמשקלים מנורמלים');
  ok(Math.abs(few.table[0].components.reduce((s, c) => s + c.weight, 0) - 100) < 0.5, 'המשקלים בפועל מסתכמים ל-100 אחרי הנרמול'); }

// --- שוויון: זכייה משותפת ---
{ const ev = mkEv({ t: [[2, 2, 0], [2, 2, 0], [2, 2, 0]], stats: { a1: { goals: 2, assists: 1 }, b1: { goals: 2, assists: 1 }, a2: { goals: 1 }, b2: { goals: 1 } } }), r = run(ev, { official: Object.assign({}, OFF, { b1: R(4, 4, 3) }) });
  ok(r.awards.mvp.winners.sort().join() === 'a1,b1', 'שוויון מלא בשחקן המחזור: שני זוכים (' + r.awards.mvp.winners + ')');
  ok(r.awards.topScorer.winners.length === 2 && r.awards.topScorer.value === 2 && r.awards.topAssists.winners.length === 2, 'שוויון במלך השערים ובמלך הבישולים');
  ok(r.awards.team.winners.length === 3 && /משותפת/.test(r.awards.team.why), 'שוויון בקבוצת המחזור'); }

// --- אין נתונים: אין תואר ---
{ const ev = mkEv({ t: [[0, null, null], [0, null, null], [0, null, null]] }), r = run(ev);
  ok(r.awards.mvp.none && !r.awards.mvp.winners.length && !r.awards.topScorer && !r.awards.topAssists && r.awards.defense.none && r.awards.team.none, 'בלי נתונים אין זוכים ואין תארים מומצאים');
  const part = run(mkEv({ t: [[2, null, null], [1, null, null], [0, null, null]] })); ok(part.awards.mvp.none, 'רק ניצחונות, בלי שערים והצבעות: פחות מ-35% מהמשקל נמדד ואין שחקן מחזור');
  ok(A.evening({ ev: { id: 'x', teams: [] } }).status === 'none', 'ערב בלי הרכבים'); }

// --- אין ספירה כפולה: שערים רק בביצועים אישיים, בישולים רק בקבוצתיות ---
{ const base = run(mkEv({ stats: { a1: { goals: 2 }, b1: { goals: 2 } } })), more = run(mkEv({ stats: { a1: { goals: 2, assists: 2 }, b1: { goals: 2 } } }));
  const c = (r, i) => r.table.find(x => x.pid === 'a1').components[i].value;
  ok(c(base, 1) === c(more, 1) && c(more, 3) > c(base, 3), 'בישול משנה רק את רכיב הקבוצתיות ולא את הביצועים האישיים');
  const g = run(mkEv({ stats: { a1: { goals: 4 }, b1: { goals: 2 } } })); ok(c(g, 3) === c(base, 3) && c(g, 0) === c(base, 0), 'שער משנה רק את רכיב הביצועים האישיים'); }

// --- מעבר לצפוי, המשתפר ---
{ const ev = mkEv({ stats: { c2: { goals: 3 }, a1: { goals: 3 } } }), r = run(ev, { prior: { c2: { nights: 5, perNight: 0.4 }, a1: { nights: 5, perNight: 3 }, b1: { nights: 2, perNight: 0 } } });
  ok(r.awards.improver && r.awards.improver.winners.join() === 'c2', 'המשתפר: מעל הממוצע האישי שלו');
  const e = id => r.table.find(x => x.pid === id).components[2]; ok(e('c2').value > e('a1').value && e('b1').value === null, 'מעבר לצפוי נמדד מול ההיסטוריה של השחקן, ורק ממדגם של 3 ערבים'); }

// --- סטטוס, בחירה ידנית ---
{ const ev = mkEv({ stats: { a1: { goals: 3 } } });
  ok(run(ev).status === 'preliminary' && run(ev, { votesClosed: true }).status === 'final', 'מצטיין ראשוני עד סגירת ההצבעות, ואז סופי');
  const r = run(ev, { override: { pid: 'c3', reason: 'הציל שלוש פעמים על הקו', ts: 't' } });
  ok(r.awards.mvp.winners.join() === 'a1' && r.awards.mvp.manual.pid === 'c3' && r.awards.mvp.manual.reason && r.awards.mvp.manual.algorithm.join() === 'a1', 'בחירה ידנית מתועדת בנפרד עם נימוק, ובחירת האלגוריתם נשמרת לצידה');
  ok(!run(ev, { override: { pid: 'zz', reason: 'x' } }).awards.mvp.manual, 'בחירה ידנית של מי שלא שיחק אינה מתקבלת'); }

// --- קבוצת המחזור ---
{ const t = (w, l, d, diff, i) => ({ idx: i, color: 'c' + i, wins: w, games: w + l + d, share: (w + 0.5 * d) / (w + l + d), diff });
  ok(A.teamOf([t(3, 1, 0, 2, 0), t(2, 2, 0, 0, 1), t(1, 3, 0, -2, 2)], null, true).winners.join() === '0', 'מספר משחקים שווה: הכי הרבה ניצחונות');
  const un = A.teamOf([t(3, 3, 0, 0, 0), t(2, 0, 0, 3, 1), t(1, 3, 0, -3, 2)], null, true); ok(un.winners.join() === '1' && un.basis === 'pct', 'מספר משחקים לא שווה: אחוז הצלחה, בלי יתרון למי ששיחק יותר');
  ok(A.teamOf([t(2, 2, 0, 3, 0), t(2, 2, 0, 1, 1), t(2, 2, 0, -4, 2)], null, true).winners.join() === '0', 'שוויון בניצחונות: הפרש שערים');
  ok(A.teamOf([t(2, 2, 0, null, 0), t(2, 2, 0, null, 1), t(2, 2, 0, null, 2)], [0.5, 0.3, 0.2], true).winners.join() === '2', 'שוויון נוסף: ביצוע מול התחזית'); }

// --- היכל התהילה ---
{ const evs = []; for (let i = 0; i < 6; i++) { const ev = mkEv({ id: 'e' + i, date: '2027-01-' + String(5 + i).padStart(2, '0'), stats: { a1: { goals: i < 3 ? 1 : 3 }, b3: { goals: 2, assists: 1 }, c1: { assists: 2 }, c2: { goals: i === 0 ? 5 : 0 } } }); if (i >= 3) ev.teams[2].pids = ['c1', 'c3']; evs.push({ ev, awards: run(ev) }); }
  const h = A.hall({ evenings: evs, season: 1 });
  ok(h.evenings === 6 && h.minNights === 3 && h.season === 1, 'תנאי זכאות: 3 ערבים לפחות ו-40% מערבי התקופה');
  ok(h.titles.goldenBoot.winners.join() === 'a1,b3' && /12/.test(h.titles.goldenBoot.value), 'נעל הזהב עם זכייה משותפת בשוויון (' + h.titles.goldenBoot.winners + ')');
  ok(h.titles.assistKing.winners.join() === 'c1' && h.titles.winsKing.winners.length === 3, 'מלך הבישולים ומלך הניצחונות');
  ok(h.records[0].value === 5 && h.records[0].holders[0].pid === 'c2' && h.records[0].holders[0].date === '2027-01-05', 'שיא שערים בערב אחד נשמר גם למי שאינו זכאי לתואר עונתי');
  ok(h.titles.improved.winners.join() === 'a1', 'המשתפר ביותר: חצי תקופה שני מול ראשון');
  ok(h.titles.ironWall.none && h.titles.ironWall.why, 'תואר שאין לו נתונים אינו מוענק, עם הסבר');
  ok(h.mvpTable.length > 0 && h.mvpTable[0].count >= h.mvpTable[h.mvpTable.length - 1].count && h.titles.seasonPlayer.winners.length >= 1, 'טבלת זכיות בשחקן המחזור ושחקן העונה');
  ok(h.titles.duo.winners.length >= 1 && Array.isArray(h.titles.duo.winners[0]), 'צמד העונה');
  const small = A.hall({ evenings: evs.slice(0, 2), season: 2 }); ok(Object.values(small.titles).every(t => t.none), 'שני ערבים בלבד: אין מדגם מספיק ואין תארים עונתיים');
  ok(A.hall({ evenings: [] }).titles.goldenBoot.none, 'תקופה ריקה'); }

console.log('awards: ' + pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
