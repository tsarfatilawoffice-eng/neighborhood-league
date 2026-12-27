'use strict';
// בדיקות קבלה למנוע למידת היכולות (V3.2, סעיפים 9 עד 18 ו-47). כל הנתונים סינתטיים.
const S = require('../../src/domain/learning/skills.js'), { league } = require('../helpers/synth.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const run = (L, extra) => S.compute(Object.assign({ players: L.players, official: L.official, evenings: L.evenings, submissions: [], ratingHistory: [], dismissed: [] }, extra || {}));
const rec = (R, pid, metric) => R.recommendations.filter(x => x.pid === pid && x.metric === metric)[0];
const STAR = 's08'; // שחקן סינתטי בהתקפה 3 שבפועל מבקיע כמו שחקן 4.5

// --- שמונה מדדים, ולא ידוע אינו אפס ---
{ const L = league({ nights: 8, seed: 3 }), R = run(L), m = R.players.s01.metrics;
  ok(S.MK.length === 8 && S.MK.every(k => m[k]), 'שמונה מדדים לכל שחקן');
  ok(m.technique.official === null && m.technique.computed === null && m.teamwork.computed === null && m.control.computed === null, 'מדד שלא דורג נשאר לא ידוע, לא אפס ולא מומצא');
  ok(Math.abs(S.confidence(20, 99) - 0.5) < 1e-9 && S.confidence(0, 5) === 0, 'Confidence = n / (n + 20)');
  ok(S.confidence(1000, 3) === 0.5, 'מספר הערבים העצמאיים מגביל את הביטחון גם כשיש הרבה משחקים'); }

// --- זיהוי שיפור התקפי עקבי, והמלצת חצי כוכב ---
{ let hits = 0, half = 0, changed = 0; const N = 30;
  for (let seed = 1; seed <= N; seed++) { const L = league({ nights: 8, seed, trueAttack: { [STAR]: 4.5 } }), before = JSON.stringify(L.official), R = run(L), r = rec(R, STAR, 'attack');
    if (r && r.direction === 1) hits++; if (r && r.suggested === r.current + 0.5) half++; if (JSON.stringify(L.official) !== before) changed++; }
  ok(hits >= N * 0.8, 'שחקן התקפה 3 שמבקיע בעקביות כמו 4.5 מקבל המלצת העלאה אחרי 8 ערבים (' + hits + '/' + N + ')');
  let h12 = 0; for (let seed = 1; seed <= N; seed++) { const r = rec(run(league({ nights: 12, seed, trueAttack: { [STAR]: 4.5 } })), STAR, 'attack'); if (r && r.direction === 1) h12++; }
  ok(h12 >= N * 0.9 && h12 >= hits - 1, 'ככל שמצטברים ערבים הזיהוי משתפר: אחרי 12 ערבים (' + h12 + '/' + N + ')');
  ok(half === hits, 'ההמלצה היא חצי כוכב בלבד, גם כשהפער גדול');
  ok(changed === 0, 'חישוב והמלצה אינם משנים את הדירוג הרשמי');
  const L = league({ nights: 8, seed: 3, trueAttack: { [STAR]: 4.5 } }), R = run(L), r = rec(R, STAR, 'attack'), m = R.players[STAR].metrics.attack;
  ok(r && r.requiresAdminApproval && r.reason && r.nights === 8 && r.games > 0 && r.confidence > 0 && r.computed > r.current, 'להמלצה יש נימוק, מספר ערבים ומשחקים, רמת ביטחון ודירוג מחושב');
  ok(m.computed > m.official && m.computed < 5 && m.components.filter(c => c.id === 'goals')[0].weight >= 45, 'הדירוג המחושב רציף, והשערים הם הרכיב המרכזי בהתקפה');
  ok(m.facts && m.facts.perGame > 0 && m.facts.scoredShare > 0 && m.facts.spread != null, 'נשמרים שערים למשחק, שיעור הערבים עם שער ויציבות'); }

// --- ערב חריג אחד אינו משנה ---
{ let recs = 0, same = 0; const N = 30; for (let seed = 1; seed <= N; seed++) { const base = run(league({ nights: 8, seed })), mk = g => run(league({ nights: 8, seed, mutate: (ev, i) => { if (i === 4) ev.stats[STAR].goals = g; } })), big = mk(12), good = mk(6);
    if (rec(big, STAR, 'attack') && !rec(base, STAR, 'attack')) recs++; if (big.players[STAR].metrics.attack.computed === good.players[STAR].metrics.attack.computed) same++; }
  ok(recs === 0, 'ערב אחד של 12 שערים אינו יוצר המלצת העלאה (' + recs + '/' + N + ')'); ok(same === N, 'גודל החריגה אינו משפיע: ערב של 12 שערים שווה לערב טוב רגיל (' + same + '/' + N + ')'); }
{ const L = league({ nights: 2, seed: 5, trueAttack: { [STAR]: 5 } }), R = run(L); ok(!R.recommendations.length && R.players[STAR].metrics.attack.shift === 0 && R.players[STAR].level === 'none', 'פחות משלושה ערבים: אין הערכה ואין המלצה'); }
{ const L = league({ nights: 4, seed: 5, trueAttack: { [STAR]: 5 } }), R = run(L); ok(!rec(R, STAR, 'attack') && R.players[STAR].level === 'initial', 'שלושה עד ארבעה ערבים: הערכה ראשונית בלבד, בלי המלצה'); }

// --- ריבוי השתתפויות אינו יתרון ---
{ const L = league({ nights: 16, seed: 9 }); L.evenings.forEach((ev, i) => { if (i % 2) { ev.teams.forEach(t => { t.pids = t.pids.filter(x => x !== 's09'); }); delete ev.stats.s09; } }); // s09 שיחק חצי מהערבים, s08 את כולם, באותה רמה
  const R = run(L), a = R.players.s08, b = R.players.s09; ok(a.nights === 16 && b.nights === 8, 'מספר ערבים שונה לשני שחקנים באותה רמה');
  ok(!rec(R, 's08', 'attack') || rec(R, 's08', 'attack').direction !== 1 || Math.abs(a.metrics.attack.rate - b.metrics.attack.rate) > 0.1, 'מי ששיחק יותר ערבים אינו מקבל העלאה בגלל שערים מצטברים');
  ok(a.metrics.attack.facts.goals > b.metrics.attack.facts.goals && Math.abs(a.metrics.attack.evidence - b.metrics.attack.evidence) < 1.2, 'ההערכה לפי קצב למשחק ולא לפי סך השערים'); }

// --- אין תגמול בגלל חברים חזקים ---
{ const L = league({ nights: 10, seed: 4 }); L.evenings.forEach(ev => { const strong = ['s01', 's02', 's03', 's04'], t0 = ev.teams[0], cur = ev.teams.find(t => t.pids.includes('s12')); // s12 תמיד עם ארבעת החזקים, והקבוצה תמיד מנצחת
    if (cur !== t0) { const swap = t0.pids.find(x => !strong.includes(x)); t0.pids[t0.pids.indexOf(swap)] = 's12'; cur.pids[cur.pids.indexOf('s12')] = swap; } ev.teams.forEach((t, i) => { t.wins = i === 0 ? 4 : 1; t.losses = 4 - t.wins; }); });
  const R = run(L), m = R.players.s12.metrics; ok(!rec(R, 's12', 'attack') || rec(R, 's12', 'attack').direction < 0, 'שחקן שמשחק תמיד עם החזקים אינו מקבל העלאה בהתקפה בגלל ניצחונות הקבוצה');
  ok(m.fitness.shift === 0 && m.fitness.evidence === null, 'כושר אינו עולה בגלל ניצחונות או שערים'); ok(m.technique.computed === null && m.control.computed === null, 'טכניקה ושליטה אינן נלמדות משערים');
  ok(R.players.s12.confidence < S.confidence(R.players.s12.observations, 10), 'מעט גיוון בחברי הקבוצה מקטין את הביטחון'); }

// --- שחקן הגנתי אינו נענש על מיעוט שערים ---
{ const L = league({ nights: 10, seed: 6 }); L.official.s05.defense = 4.5; L.official.s05.attack = 2; L.evenings.forEach(ev => { ev.stats.s05 = { goals: 0, assists: 0 }; });
  const R = run(L), p = R.players.s05, g = p.metrics.general; ok(p.defensive === true, 'זוהה כשחקן הגנתי');
  ok(g.shift >= 0 && !rec(R, 's05', 'general'), 'הרמה הכללית של מגן אינה יורדת בגלל אפס שערים'); ok(g.components.filter(c => c.id === 'output')[0].weight === 0, 'רכיב השערים והבישולים אינו חל על שחקן הגנתי'); }

// --- אין ספירה כפולה ---
{ const L = league({ nights: 8, seed: 2, trueAttack: { [STAR]: 4.5 } }), R = run(L), g = R.players[STAR].metrics.general, c = id => g.components.filter(x => x.id === id)[0];
  ok(g.countedOnce === 'abilities' && c('output').weight === 0 && c('output').why.includes('כבר נספר'), 'שערים שכבר נספרו בהתקפה אינם נספרים שוב ברמה הכללית');
  ok(g.shift < R.players[STAR].metrics.attack.shift, 'השינוי ברמה הכללית קטן מהשינוי בהתקפה עצמה');
  ok(Math.abs(Object.keys(S.W.general).reduce((s, k) => s + S.W.general[k], 0) - 100) < 1e-9 && Object.keys(S.W.attack).reduce((s, k) => s + S.W.attack[k], 0) === 100, 'משקלי הרכיבים מסתכמים ב-100'); }

// --- אין העלאה חוזרת מאותן ראיות, ודחייה נשמרת ---
{ const L = league({ nights: 8, seed: 3, trueAttack: { [STAR]: 4.5 } }), r0 = rec(run(L), STAR, 'attack'); ok(!!r0, 'המלצה ראשונה');
  const lastDate = L.evenings[L.evenings.length - 1].date, after = Object.assign({}, L.official[STAR], { attack: 3.5 }), hist = [{ id: 'h1', pid: STAR, ts: lastDate + 'T23:00:00.000Z', before: L.official[STAR], after }];
  const L2 = Object.assign({}, L, { official: Object.assign({}, L.official, { [STAR]: after }) });
  ok(!rec(run(L2, { ratingHistory: hist }), STAR, 'attack'), 'מיד אחרי העלאה אין המלצה נוספת על בסיס אותם ערבים');
  const L3 = league({ nights: 10, seed: 3, trueAttack: { [STAR]: 4.5 } }); L3.official[STAR] = after; ok(!rec(run(L3, { ratingHistory: hist }), STAR, 'attack'), 'שני ערבים חדשים עדיין אינם מספיקים');
  const L4 = league({ nights: 14, seed: 3, trueAttack: { [STAR]: 5 } }); L4.official[STAR] = after; const r4 = rec(run(L4, { ratingHistory: hist }), STAR, 'attack'); ok(r4 && r4.newNights >= 3 && r4.suggested === 4, 'אחרי שלושה ערבים חדשים ויותר אפשר להמליץ שוב, שוב בחצי כוכב');
  ok(!rec(run(L, { dismissed: [r0.stamp] }), STAR, 'attack'), 'המלצה שנדחתה אינה חוזרת על בסיס אותם נתונים');
  const L5 = league({ nights: 11, seed: 3, trueAttack: { [STAR]: 4.5 } }); ok(!!rec(run(L5, { dismissed: [r0.stamp] }), STAR, 'attack'), 'אחרי שלושה ערבים חדשים המלצה שנדחתה יכולה לחזור'); }

// --- תיקון נתון היסטורי מעדכן את החישוב ---
{ const L = league({ nights: 8, seed: 2, trueAttack: { [STAR]: 4.5 } }), a = run(L).players[STAR].metrics.attack.computed; L.evenings.forEach(ev => { ev.stats[STAR].goals = 0; }); const b = run(L).players[STAR].metrics.attack.computed; ok(b < a, 'תיקון שערים בערבי עבר משנה את הדירוג המחושב (' + a + ' ל-' + b + ')'); }

// --- הערכות מקצועיות: כושר, טכניקה, שליטה וקבוצתיות ---
{ const L = league({ nights: 6, seed: 8 }); L.official.s03.technique = 3; L.official.s03.teamwork = 3; L.official.s03.fitness = 3;
  const subs = [{ id: 1, ts: '2027-02-01T10:00:00Z', date: '2027-02-01', rater: 'admin', target: 's03', metrics: { general: 4, technique: 4.5, fitness: 4, teamwork: 2 } }];
  const R = run(L, { submissions: subs }), m = R.players.s03.metrics;
  ok(m.technique.computed > 3 && m.fitness.computed > 3 && m.teamwork.computed < 3, 'הערכה תקופתית של המנהל מזיזה את האומדן במדד המתאים בלבד');
  ok(m.technique.computed < 4.5, 'הערכה אחת אינה מתקבלת במלואה'); ok(rec(R, 's03', 'technique') && rec(R, 's03', 'technique').suggested === 3.5, 'פער של כוכב וחצי בהערכת המנהל מביא להמלצת חצי כוכב בטכניקה');
  ok(m.teamwork.computed < m.technique.computed, 'טכניקה גבוהה אינה מעלה קבוצתיות: המדדים עצמאיים');
  const one = [{ id: 2, ts: '2027-02-01T10:00:00Z', date: '2027-02-01', evening: 'se1', rater: 's04', target: 's03', metrics: { general: 5, technique: 5 } }];
  ok(run(L, { submissions: one }).players.s03.metrics.technique.shift === 0, 'הערכת חבר בודדת אינה משפיעה: נדרשים שני ערבים ושלושה מעריכים');
  ok(run(L, { submissions: [{ id: 3, ts: '2027-02-01T10:00:00Z', rater: 's03', target: 's03', metrics: { general: 5, technique: 5 } }] }).players.s03.metrics.technique.shift === 0, 'דירוג עצמי אינו נספר'); }

// --- מיפוי הקצב אינו ממציא אות מרעש ---
{ ok(S.levelMap([1, 2, 3, 4, 5, 3, 2, 4].map((l, i) => ({ level: l, rate: [0.5, 0.2, 0.6, 0.3, 0.4, 0.1, 0.55, 0.25][i], w: 8 }))) === null, 'קצב שאינו מבחין בין הרמות אינו משמש ראיה');
  const mp = S.levelMap([1, 2, 3, 4, 5].map(l => ({ level: l, rate: l * 0.1, w: 8 }))); ok(mp && Math.abs(mp.at(0.3) - 3) < 1e-9 && mp.at(5) <= 5 && mp.at(5) === 5 && Math.abs(mp.expect(4) - 0.4) < 1e-9, 'מיפוי מונוטוני, חסום, ועם קצב צפוי לכל רמה');
  let noise = 0; for (let seed = 1; seed <= 30; seed++) noise += run(league({ nights: 8, seed })).recommendations.filter(x => x.metric === 'attack').length;
  ok(noise <= 6, 'כשכל השחקנים מבקיעים לפי רמתם, כמעט ואין המלצות התקפה שגויות (' + noise + ' ב-30 ליגות של 15 שחקנים)'); }

// --- הדירוג שהמנוע משתמש בו ---
{ const L = league({ nights: 12, seed: 2, trueAttack: { [STAR]: 5 } }), R = run(L), E = S.effective(L.official, R), e = E[STAR];
  ok(e.attack > 3 && e.attack <= 3.5 + 1e-9, 'הדירוג שמשמש את האיזון חסום לחצי כוכב מהרשמי'); ok(e.technique === e.general && e.control === e.general && E._estimated[STAR].includes('technique'), 'מדד חסר מקבל אומדן זהיר ומסומן, לא אפס');
  ok(S.effective(L.official, null)[STAR].attack === 3, 'בלי למידה: הדירוג הרשמי כפי שהוא'); }

// --- שחקן שהשתפר אינו גורר הורדה של חבריו לרמה, והרף עמיד לחריגים ---
{ let peerDown = 0, found = 0, heldN = 0, heldOk = true; const N = 30;
  for (let seed = 1; seed <= N; seed++) { const L = league({ nights: 8, seed, trueAttack: { [STAR]: 4.5 } }), R = run(L), lvl = L.official[STAR].attack;
    if (rec(R, STAR, 'attack') && rec(R, STAR, 'attack').direction === 1) found++;
    peerDown += R.recommendations.filter(x => x.metric === 'attack' && x.direction < 0 && x.pid !== STAR && x.current === lvl).length;
    R.held.forEach(h => { heldN++; if (!(h.direction < 0 && rec(R, h.waitingFor, h.metric) && rec(R, h.waitingFor, h.metric).direction === 1 && !rec(R, h.pid, h.metric))) heldOk = false; }); }
  ok(found >= 26, 'שחקן שהשתפר מזוהה ברוב הליגות (' + found + '/' + N + ')');
  ok(peerDown === 0, 'חבריו לרמה של שחקן שהשתפר אינם מקבלים המלצת הורדה (' + peerDown + ')');
  ok(heldOk, 'המלצה ממתינה היא תמיד הורדה, מפנה לשחקן שיש לו המלצת העלאה באותו מדד, ואינה מופיעה ברשימת ההמלצות (' + heldN + ' ממתינות)'); }
{ let found = 0, peerUp = 0; const N = 30, OV = { s03: 2.5, s06: 2 };
  for (let seed = 1; seed <= N; seed++) { const L = league({ nights: 10, seed, trueAttack: OV }), R = run(L), lv = Object.keys(OV).map(i => L.official[i].attack);
    Object.keys(OV).forEach(i => { const q = rec(R, i, 'attack'); if (q && q.direction === -1) found++; });
    peerUp += R.recommendations.filter(x => x.metric === 'attack' && x.direction > 0 && !OV[x.pid] && lv.includes(x.current) && L.truth[x.pid] === x.current).length; }
  ok(found >= 40, 'שני שחקנים שדורגו גבוה מדי מזוהים ברוב המקרים (' + found + '/' + 2 * N + ')');
  ok(peerUp <= 4, 'חבריהם לרמה כמעט ואינם מקבלים המלצת העלאה שגויה (' + peerUp + ')'); }
{ const base = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5].map(l => ({ level: l, rate: l * 0.1, w: 8 })), mp = S.levelMap(base.concat([{ level: 3, rate: 0.9, w: 8 }]));
  ok(mp && Math.abs(mp.expect(3) - 0.3) < 0.03, 'שחקן חריג אחד אינו מזיז את הקצב הצפוי של הרמה שלו (' + (mp && mp.expect(3).toFixed(3)) + ')'); }
{ const L = league({ nights: 8, seed: 3, trueAttack: { [STAR]: 5 } }), R = run(L), q = rec(R, STAR, 'attack'), o2 = JSON.parse(JSON.stringify(L.official)); o2[STAR].attack = 3.5;
  const h = [{ pid: STAR, ts: '2020-01-01T00:00:00.000Z', before: L.official[STAR], after: o2[STAR], learning: { metric: 'attack', nights: q && q.nights } }];
  ok(q && !rec(S.compute({ players: L.players, official: o2, evenings: L.evenings, submissions: [], ratingHistory: h, dismissed: [] }), STAR, 'attack'), 'אחרי אישור המלצה אין המלצה נוספת בלי ערבים חדשים, גם כשתאריכי הערבים מאוחרים ממועד האישור'); }

console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
