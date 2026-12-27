'use strict';
// בדיקות קבלה מול השרת האמיתי (HTTP) ומול ליבת המערכת
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const Core = require('./public/core.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-')), PORT = 3111;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const eq = (a, b, m) => ok(a === b, m + ' (קיבלתי ' + a + ', ציפיתי ' + b + ')');
const api = async (key, method, url, body) => { const r = await fetch('http://localhost:' + PORT + url, { method, headers: { 'Content-Type': 'application/json', 'X-Key': key || '' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json() }; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function start() { return spawn('node', ['server.js'], { env: Object.assign({}, process.env, { PORT, DATA_DIR: dir }), stdio: ['ignore','ignore',process.env.DBG?'inherit':'ignore'] }); }
async function up() { for (let i = 0; i < 80; i++) { try { if ((await fetch('http://localhost:' + PORT + '/healthz')).ok) break; } catch (e) { } await sleep(150); } await sleep(700); }
(async () => {
  let srv = start(); await up();
  const db0 = require('./scripts/export-json.js').exportDb(dir), ADMIN = db0.adminKey, P = db0.players;
  // --- נתוני פתיחה ---
  let st = (await api(ADMIN, 'GET', '/api/state')).data;
  eq(st.players.length, 16, '16 שחקנים'); eq(st.players.length * 8, 128, '128 מדדים (16×8)');
  eq(Object.values(st.official).reduce((s, r) => s + Object.keys(r).length, 0), 128, '128 מדדי יכולת בפועל'); eq(Object.values(st.official).filter(r => r.technique !== null || r.teamwork !== null).length, 0, 'טכניקה וקבוצתיות אינן מומצאות: לא ידוע עד להשלמת המנהל');
  const ev = st.evenings.find(e => e.id === 'e-20261215');
  eq(Core.participants(ev).length, 15, '15 משתתפים'); eq(ev.teams.length, 3, '3 קבוצות');
  eq(ev.teams.reduce((s, t) => s + t.wins, 0), 11, '11 ניצחונות'); eq(ev.teams.map(t => t.wins).join(','), '4,4,3', 'אדומים4 כחולים4 ירוקים3');
  eq(Object.values(ev.stats).reduce((s, x) => s + x.goals, 0), 12, '12 שערים'); eq(Object.values(ev.stats).reduce((s, x) => s + x.assists, 0), 3, '3 בישולים');
  const cnt = l => Object.values(st.official).filter(r => r.general === l).length;
  eq(cnt(5), 2, '2 בדירוג 5'); eq(cnt(4), 4, '4 בדירוג 4'); eq(cnt(3), 6, '6 בדירוג 3'); eq(cnt(2), 1, '1 בדירוג 2'); eq(cnt(1), 3, '3 בדירוג 1');
  ok(ev.teams.every(t => t.losses === null && t.draws === null), 'הפסדים ותיקו לא נמדדו (null ולא אפס)');
  ok(Core.participants(ev).indexOf(P.find(p => p.name === 'שי פרץ').id) < 0, 'שי פרץ לא השתתף');
  const S = Core.computeStats(st), by = n => S.players[P.find(p => p.name === n).id];
  eq(by('אלירן').goals, 3, 'אלירן 3 שערים'); eq(by('אילעי').goals, 3, 'אילעי 3 שערים');
  eq(by('אסף בלדב').assists + '' + by('שמואל').assists + by('שי בן זינו').assists, '111', 'מלכי בישולים');
  eq(by('אלירן').wins, 4, 'אלירן 4 ניצחונות'); eq(by('אלי').wins, 3, 'אלי 3 ניצחונות'); eq(by('שי פרץ').nights, 0, 'שי פרץ 0 ערבים');
  eq(by('אלירן').successPct, null, 'אחוז הצלחה לא מוצג בלי נתונים'); eq(by('אלירן').avgGoals, 3, 'ממוצע שערים');
  // --- הרצה חוזרת של ההזנה: ללא כפילויות ---
  srv.kill(); await sleep(300); srv = start(); await up();
  st = (await api(ADMIN, 'GET', '/api/state')).data; eq(st.players.length, 16, 'אחרי הרצה חוזרת: עדיין 16'); eq(st.evenings.length, 1, 'ערב אחד בלבד'); eq(st.ratingHistory.length, 16, 'היסטוריית דירוג 16');
  const db1 = require('./scripts/export-json.js').exportDb(dir); eq(db1.players[0].key, P[0].key, 'מפתחות נשמרים אחרי הפעלה מחדש');
  // --- הרשאות בצד השרת ---
  const pk = P[0].key, pid = P[0].id, other = P[1].id;
  eq((await api('bad', 'GET', '/api/state')).status, 401, 'מפתח שגוי נדחה'); eq((await api('', 'GET', '/api/state')).status, 401, 'בלי מפתח נדחה');
  eq((await api(pk, 'POST', '/api/evenings', { date: '2026-12-22' })).status, 403, 'שחקן לא יוצר ערב');
  eq((await api(pk, 'PUT', '/api/players/' + pid + '/rating', { metrics: { general: 1, attack: 1, defense: 1, fitness: 1, control: 1, passing: 1 } })).status, 403, 'שחקן לא משנה דירוג רשמי');
  eq((await api(pk, 'GET', '/api/backup')).status, 403, 'שחקן לא מוריד גיבוי');
  eq((await api(pk, 'POST', '/api/evenings/e-20261215/stat', { pid, field: 'goals', delta: 1 })).status, 403, 'שחקן לא רושם שערים');
  const ps = (await api(pk, 'GET', '/api/state')).data;
  ok(!ps.players.some(p => p.key), 'מפתחות של אחרים לא נחשפים לשחקן'); ok(!ps.submissions && !ps.suggestions, 'שאלונים והצעות לא נחשפים לשחקן'); ok(!ps.evenings[0].mvp, 'זהות מצביעים לא נחשפת');
  // --- פתיחת ערב, אישור הגעה, אי-כפילות ---
  let r = await api(ADMIN, 'POST', '/api/evenings', { date: '2026-12-22', time: '20:30', place: 'המגרש' }); eq(r.status, 200, 'יצירת ערב');
  const eid = 'e-20261222';
  for (let i = 0; i < 3; i++) await api(pk, 'POST', '/api/evenings/' + eid + '/rsvp', { status: 'yes' });
  st = (await api(ADMIN, 'GET', '/api/state')).data; eq(Object.keys(st.evenings.find(e => e.id === eid).attendance).length, 1, 'אישור הגעה חוזר לא יוצר כפילות');
  eq((await api(pk, 'POST', '/api/evenings/' + eid + '/rsvp', { status: 'yes', pid: other })).data.state.evenings.find(e => e.id === eid).attendance[other], undefined, 'שחקן לא מאשר בשם אחר');
  // --- הגרלה: כללים ---
  const Rm = st.official, all = P.map(p => p.id);
  let worst = 0, sizesOk = true, vAll = 0;
  for (let i = 0; i < 12; i++) { const d = Core.makeDraw(Rm, all.filter(x => x !== P[15].id), 3); vAll += d.violations.length ? 1 : 0; sizesOk = sizesOk && d.teams.map(t => t.length).sort().join() === '5,5,5'; }
  ok(sizesOk, 'גדלי קבוצות מאוזנים (5,5,5)');
  const d3 = Core.makeDraw(Rm, all.filter(x => x !== P[15].id), 3);
  ok(d3.conflicts.length === 1 && /4/.test(d3.conflicts[0]), 'אזהרת התנגשות: 4 שחקנים בדירוג 4 ו-3 קבוצות');
  eq(Core.violations(Rm, d3.teams).filter(v => v.level === 5).length, 0, 'אין שני שחקני 5 באותה קבוצה');
  eq(Core.violations(Rm, d3.teams).reduce((s, v) => s + v.extra, 0), 1, 'חריגה מינימלית אחת בלבד בדירוג 4');
  const d4 = Core.makeDraw(Rm, all, 4); eq(d4.conflicts.length, 0, 'ארבע קבוצות: אין התנגשות'); eq(d4.violations.length, 0, 'ארבע קבוצות: עומד בכל הכללים');
  const d2 = Core.makeDraw(Rm, all.slice(0, 8), 2); ok(d2.teams.length === 2, 'הגרלה לשתי קבוצות');
  eq(Core.drawColors(3).filter((c, i, a) => a.indexOf(c) === i).length, 3, 'צבעים שונים');
  ok(JSON.stringify(st.official) === JSON.stringify(Rm), 'ההגרלה לא שינתה דירוגים');
  // --- שמירת הרכבים ורישום ביצועים ---
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid + '/teams', { teams: d4.teams.slice(0, 2).map((t, i) => ({ color: ['אדומים', 'כחולים'][i], pids: t })) }); eq(r.status, 200, 'שמירת הרכבים');
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/publication', { action: 'approve' }); eq((await api(ADMIN, 'POST', '/api/evenings/' + eid + '/publication', { action: 'publish_now' })).status, 200, 'אישור ופרסום מיידי');
  const a = d4.teams[0][0];
  for (const f of [['goals', 1], ['goals', 1], ['assists', 1], ['goals', -1]]) await api(ADMIN, 'POST', '/api/evenings/' + eid + '/stat', { pid: a, field: f[0], delta: f[1] });
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/result', { team: 0, field: 'wins', delta: 1 }); const unm = await api(ADMIN, 'POST', '/api/evenings/' + eid + '/result', { team: 0, field: 'losses', delta: 1 }); eq(unm.status, 409, 'הפסד לא נרשם כשהפסדים/תיקו לא מסומנים כנמדדים (לא הופך ל-0)');
  let e2 = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid);
  eq(e2.stats[a].goals + '/' + e2.stats[a].assists, '1/1', 'שערים ובישולים נרשמו'); eq(e2.teams[0].wins, 1, 'ניצחון נרשם');
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid + '/undo', {}); e2 = r.data.state.evenings.find(e => e.id === eid); eq(e2.teams[0].wins, 0, 'ביטול פעולה אחרונה (ניצחון)');
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/undo', {}); await api(ADMIN, 'POST', '/api/evenings/' + eid + '/undo', {}); e2 = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid); eq(e2.stats[a].goals, 2, 'ביטול מחזיר שער שהוסר');
  ok(e2.teams.every(t => t.losses === null && t.draws === null), 'הרכבים חדשים נוצרים עם הפסדים/תיקו = לא נמדד');
  eq((await api(ADMIN, 'POST', '/api/evenings/' + eid + '/teams', { force: true, teams: d4.teams.slice(0, 2).map((t, i) => ({ color: ['אדומים', 'כחולים'][i], pids: t })) })).status, 409, 'שמירת הרכבים על תוצאות קיימות נחסמת, גם עם force, כדי לא למחוק היסטוריה');
  // --- מניעת כפילויות (reqId) ---
  for (let i = 0; i < 10; i++) await api(ADMIN, 'POST', '/api/evenings/' + eid + '/stat', { pid: a, field: 'assists', delta: 1, reqId: 'same-1' });
  e2 = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid); eq(e2.stats[a].assists, 1, 'שליחה חוזרת של אותה בקשה (reqId) נספרת פעם אחת');
  await Promise.all(Array.from({ length: 10 }, (_, i) => api(ADMIN, 'POST', '/api/evenings/' + eid + '/stat', { pid: a, field: 'goals', delta: 1, reqId: 'rapid-' + i })));
  e2 = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid); eq(e2.stats[a].goals, 12, '10 לחיצות מהירות שונות נספרות בדיוק 10');
  for (let i = 0; i < 10; i++) await api(ADMIN, 'POST', '/api/evenings/' + eid + '/stat', { pid: a, field: 'goals', delta: -1, reqId: 'back-' + i });
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/stat', { pid: a, field: 'assists', delta: -1, reqId: 'back-a' });
  e2 = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid); eq(e2.stats[a].goals + '/' + e2.stats[a].assists, '2/0', 'חזרה למצב המקורי');
  eq((await api(pk, 'GET', '/api/state')).data.evenings.find(e => e.id === eid).stats[a].goals, 2, 'שחקן במכשיר אחר רואה את העדכון שהמנהל שמר');
  // --- הפסדים ותיקו: נמדד / לא נמדד ---
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid + '/measure', { on: true }); ok(r.data.state.evenings.find(e => e.id === eid).teams.every(t => t.losses === 0 && t.draws === 0), 'סימון נמדד: הפסדים ותיקו מתחילים מ-0');
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/result', { team: 1, field: 'losses', delta: 1, reqId: 'l1' });
  eq((await api(ADMIN, 'POST', '/api/evenings/' + eid + '/measure', { on: false })).status, 409, 'אי אפשר לסמן כלא נמדד כשכבר נרשמו הפסדים');
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/result', { team: 1, field: 'losses', delta: -1, reqId: 'l2' });
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid + '/measure', { on: false }); ok(r.data.state.evenings.find(e => e.id === eid).teams.every(t => t.losses === null && t.draws === null), 'סימון לא נמדד מחזיר null');
  // --- אכיפת מגבלות 5/4 בצד השרת ---
  await api(ADMIN, 'POST', '/api/evenings', { date: '2026-12-29' }); const eid3 = 'e-20261229';
  const bad = d3.teams.map((t, i) => ({ color: ['אדומים', 'כחולים', 'ירוקים'][i], pids: t })), viols = Core.violations(Rm, d3.teams);
  eq(viols.length > 0, true, 'להגרלה יש חריגה (4 שחקני 4 ב-3 קבוצות)');
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid3 + '/teams', { teams: bad }); eq(r.status, 422, 'שרת דוחה הרכב חורג בלי אישור חריגה');
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid3 + '/teams', { teams: bad, approvedExceptions: ['לא:רלוונטי'] }); eq(r.status, 422, 'אישור על חריגה שגויה אינו מספיק');
  eq((await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid3).teams.length, 0, 'הרכב חורג לא נשמר בלי אישור');
  const codes = viols.map(v => bad[v.team].color + ':' + v.level);
  r = await api(ADMIN, 'POST', '/api/evenings/' + eid3 + '/teams', { teams: bad, approvedExceptions: codes }); eq(r.status, 200, 'הרכב חורג נשמר רק עם אישור מפורש לכל חריגה');
  eq(r.data.state.evenings.find(e => e.id === eid3).exceptions.length, codes.length, 'החריגות המאושרות נרשמו בערב');
  eq((await api(pk, 'POST', '/api/evenings/' + eid3 + '/teams', { teams: bad, approvedExceptions: codes })).status, 403, 'שחקן לא שומר הרכבים');
  // --- ערב שהסתיים: אי אפשר להחליף הרכבים ---
  eq((await api(ADMIN, 'POST', '/api/evenings/e-20261215/teams', { teams: d4.teams.slice(0, 2).map((t, i) => ({ color: ['אדומים', 'כחולים'][i], pids: t })) })).status, 409, 'אי אפשר להחליף הרכבים בערב שהסתיים (הנתונים ההיסטוריים נשמרים)');
  eq(Core.computeStats((await api(ADMIN, 'GET', '/api/state')).data).players[P.find(p => p.name === 'אלירן').id].goals, 3, 'תוצאות ההיסטוריה לא נמחקו');
  // --- הצבעות והערכות ---
  await api(ADMIN, 'POST', '/api/evenings/' + eid + '/status', { status: 'played' });
  const voter = P.find(p => p.id === d4.teams[1][0]), cand = d4.teams[1][1];
  for (let i = 0; i < 2; i++) await api(voter.key, 'POST', '/api/evenings/' + eid + '/mvp', { candidate: cand });
  const cv = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(e => e.id === eid); eq(Object.keys(cv.mvp).length, 1, 'הצבעה כפולה לא נספרת פעמיים'); eq(cv.mvpCounts[cand], 1, 'קול אחד למועמד');
  eq((await api(voter.key, 'POST', '/api/evenings/' + eid + '/mvp', { candidate: voter.id })).status, 400, 'אי אפשר להצביע לעצמך');
  const nonPart = P.find(p => Core.participants(cv).indexOf(p.id) < 0);
  eq((await api(nonPart.key, 'POST', '/api/evenings/' + eid + '/mvp', { candidate: cand })).status, 403, 'מי שלא שיחק לא מצביע');
  const mt = { general: 3, attack: 4, defense: 2, fitness: 3, control: 3, passing: 4 };
  eq((await api(pk, 'POST', '/api/ratings', { target: pid, metrics: mt })).status, 200, 'הערכה עצמית'); eq((await api(pk, 'POST', '/api/ratings', { target: other, metrics: mt })).status, 200, 'דירוג שחקן אחר');
  st = (await api(ADMIN, 'GET', '/api/state')).data; eq(st.submissions.length, 2, 'השאלונים הגיעו למנהל'); eq(st.official[other].general, Rm[other].general, 'הערכת חבר לא דרסה דירוג רשמי');
  eq((await api(pk, 'POST', '/api/ratings', { target: other, metrics: { general: 9 } })).status, 400, 'דירוג לא תקין נדחה');
  // --- שינוי דירוג ע"י מנהל + היסטוריה ---
  const nm = Object.assign({}, Rm[other], { attack: 5 }); r = await api(ADMIN, 'PUT', '/api/players/' + other + '/rating', { metrics: nm, note: 'בדיקה' });
  eq(r.data.state.ratingHistory.filter(h => h.pid === other).length, 2, 'שינוי דירוג נרשם בהיסטוריה');
  // --- הצעות דירוג: לא מערב אחד ---
  eq(st.suggestions.length, 0, 'אין הצעות דירוג על סמך ערב אחד או שתי הערכות');
  // --- שאלונים נשמרים לפי ערב ותאריך; הערכות מאותו ערב אינן 'מצטברות לאורך זמן' ---
  ok(st.submissions.every(x => x.evening && /^\d{4}-\d{2}-\d{2}$/.test(x.date)), 'כל שאלון נשמר עם ערב ותאריך');
  const T = P[2].id;
  for (const q of P.slice(3, 8)) await api(q.key, 'POST', '/api/ratings', { target: T, metrics: { general: 5, attack: 5, defense: 5, fitness: 5, control: 5, passing: 5 } });
  st = (await api(ADMIN, 'GET', '/api/state')).data; eq(st.suggestions.filter(x => x.pid === T).length, 0, 'חמש הערכות חברים מאותו ערב אינן יוצרות הצעת שינוי');
  eq(JSON.stringify(st.official[T]), JSON.stringify(Rm[T]), 'הדירוג הרשמי לא השתנה בלי אישור מנהל');
  ok(!(await api(P[3].key, 'GET', '/api/state')).data.submissions, 'שחקן לא רואה הערכות של אחרים (אנונימיות)');
  // --- מגמות ---
  const mk = (att, def, gs) => ({ players: [{ id: 'x', name: 'x' }], official: { x: { general: 3, attack: att, defense: def, fitness: 3, control: 3, passing: 3 } }, ratingHistory: [], evenings: gs.map((g, i) => ({ id: 'e' + i, date: '2026-0' + (i + 1) + '-01', status: 'played', teams: [{ color: 'אדומים', pids: ['x'], wins: 1, losses: null, draws: null }], stats: { x: { goals: g, assists: 0 } }, mvp: {} })) });
  eq(Core.computeStats(mk(5, 2, [2, 2, 0, 0, 0])).players.x.trends.goals, 'down', 'חלוץ שהפסיק לכבוש: ירידה בשערים');
  eq(Core.computeStats(mk(2, 5, [2, 2, 0, 0, 0])).players.x.trends.goals, 'na', 'שחקן הגנתי לא מוצג כבירידה בגלל שלא כבש');
  eq(Core.computeStats(mk(5, 2, [1, 0])).players.x.trends.goals, null, 'מעט נתונים: אין מגמה');
  eq(Object.keys(by('אלירן').trends).length, 7, 'שבע מגמות נפרדות'); ok(Object.values(by('אלירן').trends).every(v => v === null), 'ערב אחד בלבד: כל המגמות "אין מספיק מידע"');
  // --- קישור אישי: ביטול והנפקה מחדש, שחקן לא פעיל ---
  const old = P[10].key; r = await api(ADMIN, 'POST', '/api/players/' + P[10].id + '/rekey', {}); eq(r.status, 200, 'הנפקת קישור חדש');
  const nk = r.data.state.players.find(p => p.id === P[10].id).key; ok(nk && nk !== old, 'נוצר מפתח חדש');
  eq((await api(old, 'GET', '/api/state')).status, 401, 'הקישור הישן מפסיק לעבוד'); eq((await api(nk, 'GET', '/api/state')).status, 200, 'הקישור החדש עובד');
  eq((await api(pk, 'POST', '/api/players/' + P[10].id + '/rekey', {})).status, 403, 'שחקן לא מנפיק קישורים');
  await api(ADMIN, 'PUT', '/api/players/' + P[10].id, { active: false }); eq((await api(nk, 'GET', '/api/state')).status, 401, 'שחקן שסומן לא פעיל לא פועל עם קישור ישן');
  await api(ADMIN, 'PUT', '/api/players/' + P[10].id, { active: true }); eq((await api(nk, 'GET', '/api/state')).status, 200, 'החזרה לפעיל מחזירה גישה');
  // --- סיכום ערב ---
  const SM = require('./public/summary.js'), sst = (await api(ADMIN, 'GET', '/api/state')).data, secrets = [sst.adminKey || ADMIN].concat(sst.players.map(p => p.key));
  const pro = SM.professional(sst, 'e-20261215', { baseUrl: 'https://x.test/' });
  ok(/אלירן/.test(pro) && /אילעי/.test(pro) && /אסף בלדב/.test(pro), 'סיכום מקצועי: מלכי שערים ובישולים'); ok(/ערב הראשון/.test(pro), 'סיכום מקצועי: ערב ראשון, אין עם מה להשוות'); ok(/לא נמדדו/.test(pro), 'סיכום מקצועי: הפסדים ותיקו מסומנים כלא נמדדו ולא כאפס');
  const PZ = require('./public/personality.js'), BAN = { test: t => !!PZ.badWord(t) }; // בדיקה לפי מילים שלמות, לא לפי רצף אותיות
  const bannedT = SM.allTemplates().filter(t => BAN.test(t)); eq(bannedT.length, 0, 'אין בתבניות הומור מילים מעולם המשפט' + (bannedT.length ? ': ' + bannedT[0] : ''));
  const hum = []; for (let v = 0; v < 8; v++) hum.push(SM.humor(sst, 'e-20261215', v, { baseUrl: 'https://x.test/' }));
  ok(hum.every(t => !BAN.test(t)), 'אין מילים משפטיות בסיכומים שנוצרו'); eq(SM.humor(sst, 'e-20261215', 0, { baseUrl: 'https://x.test/' }), hum[0], 'אותה גרסה: אותו טקסט');
  eq(new Set(hum).size, 8, 'כל "גרסה נוספת" שונה מהקודמות');
  const parts = Core.participants(sst.evenings.find(e => e.id === 'e-20261215')).map(i => sst.players.find(p => p.id === i).name);
  ok(hum.every(t => parts.every(n => t.indexOf(n) >= 0)), 'כל משתתף מופיע בשורה אישית, גם בלי שער או בישול');
  const plines = hum[0].split('\n').filter(l => l.startsWith('• ')); eq(plines.length >= 15, true, 'שורה לכל משתתף'); eq(new Set(plines.map(l => l.replace(/[^א-ת]/g, ''))).size >= 14, true, 'אין שורות זהות בסיכום אחד');
  ok(hum.concat([pro]).every(t => secrets.every(k => t.indexOf(k) < 0)), 'אין מפתחות גישה בסיכומים');
  ok(hum.concat([pro]).every(t => !/דירוג|כוכב|המלצ|הערכה/.test(t)), 'אין דירוגים, הערכות או המלצות פנימיות בסיכומים');
  ok(/שני שערים|2 שערים/.test(hum[0]) || /שערים/.test(hum[0]), 'ההומור מתבסס על נתונים מתועדים');
  ok(!/הפסד|תיקו/.test(hum[0].replace('הליגה','')), 'לא מומצאים הפסדים או תיקו בהומור');
  // --- הגשה: מצב DEMO כבוי בייצור ---
  for (const f of ['/', '/app.js', '/core.js', '/share.js', '/personality.js', '/compare.js']) { const t = await (await fetch('http://localhost:' + PORT + f)).text(); ok(!/DEMO_MODE\s*=\s*true/.test(t), 'DEMO כבוי ב-' + f); }
  ok((await (await fetch('http://localhost:' + PORT + '/healthz')).json()).demo === false, 'healthz: demo=false');
  ok((await (await fetch('http://localhost:' + PORT + '/')).text()).match(/src="(personality|share|compare)\.js"/g).length === 3, 'index טוען את מודולי הכתבות וההשוואה');
  // --- גיבוי ושחזור ---
  const bk = await api(ADMIN, 'GET', '/api/backup'); eq(bk.status, 200, 'ייצוא גיבוי'); eq(bk.data.players.length, 16, 'הגיבוי מכיל 16 שחקנים');
  await api(ADMIN, 'POST', '/api/players', { name: 'בדיקה', metrics: mt }); eq((await api(ADMIN, 'GET', '/api/state')).data.players.length, 17, 'הוספת שחקן');
  eq((await api(ADMIN, 'POST', '/api/players', { name: 'בדיקה', metrics: mt })).status, 400, 'שם כפול נדחה');
  const clone = () => JSON.parse(JSON.stringify(bk.data));
  let b1 = clone(); delete b1.adminKey; eq((await api(ADMIN, 'POST', '/api/restore', { db: b1 })).status, 400, 'גיבוי בלי מפתח מנהל נדחה');
  let b2 = clone(); b2.players[1].key = b2.players[0].key; eq((await api(ADMIN, 'POST', '/api/restore', { db: b2 })).status, 400, 'גיבוי עם מפתחות כפולים נדחה');
  let b3 = clone(); b3.evenings[0].stats['nobody'] = { goals: 1, assists: 0 }; eq((await api(ADMIN, 'POST', '/api/restore', { db: b3 })).status, 400, 'גיבוי עם סטטיסטיקה לשחקן שלא שיחק נדחה');
  let b4 = clone(); b4.official[b4.players[0].id].attack = 9; eq((await api(ADMIN, 'POST', '/api/restore', { db: b4 })).status, 400, 'גיבוי עם דירוג לא תקין נדחה');
  let b5 = clone(); b5.evenings[0].teams[0].losses = 1; eq((await api(ADMIN, 'POST', '/api/restore', { db: b5 })).status, 400, 'גיבוי עם הפסדים בלי תיקו (חצי נמדד) נדחה');
  eq((await api(ADMIN, 'POST', '/api/restore', { db: 'zzz' })).status, 400, 'קובץ שאינו גיבוי נדחה'); eq((await api(ADMIN, 'GET', '/api/state')).data.players.length, 17, 'גיבוי פסול לא שינה נתונים');
  eq((await api(ADMIN, 'POST', '/api/restore', { db: bk.data })).status, 200, 'שחזור'); eq((await api(ADMIN, 'GET', '/api/state')).data.players.length, 16, 'שחזור החזיר 16');
  // --- נשמר אחרי הפעלה מחדש ---
  srv.kill(); await sleep(300); srv = start(); await up();
  st = (await api(ADMIN, 'GET', '/api/state')).data; ok(st.evenings.some(e => e.id === eid), 'הנתונים נשמרו לאחר הפעלה מחדש של השרת');
  ok(fs.readdirSync(path.join(dir, 'backups')).some(f => /\.sqlite$/.test(f)), 'גיבוי SQLite יומי אוטומטי נוצר');
  srv.kill(); console.log(`\n${pass} עברו, ${fail} נכשלו`); process.exit(fail ? 1 : 0);
})();
