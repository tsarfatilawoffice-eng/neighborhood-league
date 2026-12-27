'use strict';
// הרשאות בשרת, ולידציה של כתיבות, פעולות מקביליות ממכשירים רבים, מניעת כפילויות ורשת לא יציבה, גיבוי ושחזור, הפעלה מחדש
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), net = require('net');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-srv-')), PORT = 3113, ADMIN = 'testadminkey-0123456789';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = async (key, method, url, body, raw) => { const r = await fetch('http://localhost:' + PORT + url, { method, headers: { 'Content-Type': 'application/json', 'X-Key': key || '' }, body: raw != null ? raw : body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch (e) { } return { status: r.status, data: d }; };
const start = () => spawn('node', ['server.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT, DATA_DIR: dir, ADMIN_KEY: ADMIN }), stdio: ['ignore', 'ignore', process.env.DBG ? 'inherit' : 'ignore'] });
async function up() { for (let i = 0; i < 40; i++) { try { const r = await fetch('http://localhost:' + PORT + '/healthz'); if (r.ok) return; } catch (e) { } await sleep(150); } throw new Error('השרת לא עלה'); }
(async () => {
  let srv = start(); await up(); const A = k => api(ADMIN, ...k);
  let st = (await api(ADMIN, 'GET', '/api/state')).data; const P = st.players, pk = P[0].key, pk2 = P[1].key;
  // --- כותבות אבטחה ---
  { const h = await fetch('http://localhost:' + PORT + '/', { headers: { 'X-Forwarded-Proto': 'https' } }); const g = n => h.headers.get(n) || '';
    ok(g('referrer-policy') === 'no-referrer', 'Referrer-Policy: no-referrer (המפתח שב-URL לא זולג)'); ok(g('x-content-type-options') === 'nosniff' && g('x-frame-options') === 'DENY', 'nosniff ו-X-Frame-Options');
    ok(/script-src 'self'/.test(g('content-security-policy')) && /frame-ancestors 'none'/.test(g('content-security-policy')), 'CSP מגביל סקריפטים לאותו מקור'); ok(/max-age/.test(g('strict-transport-security')), 'HSTS מאחורי פרוקסי HTTPS');
    const api2 = await fetch('http://localhost:' + PORT + '/api/state', { headers: { 'X-Key': ADMIN } }); ok(/no-store/.test(api2.headers.get('cache-control') || ''), 'תשובות API אינן נשמרות במטמון');
    ok((await fetch('http://localhost:' + PORT + '/../server.js')).status === 404 && (await fetch('http://localhost:' + PORT + '/league.sqlite')).status === 404 && (await fetch('http://localhost:' + PORT + '/db.json')).status === 404, 'קובץ המסד, db.json וקוד השרת אינם נגישים בדפדפן'); }
  // --- הרשאות ---
  ok((await api('', 'GET', '/api/state')).status === 401, 'בלי מפתח: 401');
  ok((await api('wrong-key', 'GET', '/api/state')).status === 401, 'מפתח שגוי: 401');
  const pst = (await api(pk, 'GET', '/api/state')).data, txt = JSON.stringify(pst);
  ok(!txt.includes(ADMIN) && !P.slice(1).some(p => txt.includes(p.key)), 'מצב השחקן לא חושף את מפתח המנהל ולא מפתחות של אחרים');
  ok(pst.players.every(p => p.key === undefined) && pst.submissions === undefined && pst.suggestions === undefined, 'שחקן לא רואה מפתחות, שאלונים אחרים או המלצות');
  const evId = st.evenings[0].id, fut = (await api(ADMIN, 'POST', '/api/evenings', { date: '2027-05-05' })).data.state.evenings.find(e => e.date === '2027-05-05').id;
  const adminOnly = [['POST', '/api/evenings', { date: '2027-06-06' }], ['POST', '/api/evenings/' + fut + '/teams', { teams: [] }], ['POST', '/api/evenings/' + fut + '/stat', { pid: P[0].id, field: 'goals', delta: 1 }], ['POST', '/api/evenings/' + fut + '/undo', {}], ['POST', '/api/evenings/' + fut + '/recompute', {}], ['POST', '/api/settings', {}], ['POST', '/api/players', { name: 'x' }], ['POST', '/api/players/' + P[1].id + '/rekey', {}], ['PUT', '/api/players/' + P[1].id + '/rating', { metrics: {} }], ['GET', '/api/backup'], ['POST', '/api/restore', { db: {} }], ['POST', '/api/dismiss', { key: 'k' }], ['POST', '/api/backup-now', {}]];
  for (const [m, u, b] of adminOnly) ok((await api(pk, m, u, b)).status === 403, 'שחקן אינו יכול: ' + m + ' ' + u.replace(/e-\d+/, 'EV'));
  // קישור אישי שבוטל מפסיק לעבוד מיד
  const rk = (await api(ADMIN, 'POST', '/api/players/' + P[1].id + '/rekey', {})).data.state.players[1].key; ok(rk !== pk2, 'rekey מייצר מפתח חדש');
  ok((await api(pk2, 'GET', '/api/state')).status === 401 && (await api(rk, 'GET', '/api/state')).status === 200, 'המפתח הישן בוטל מיד והחדש עובד');
  // שחקן לא פעיל אינו נכנס
  await api(ADMIN, 'PUT', '/api/players/' + P[2].id, { active: false }); ok((await api(P[2].key, 'GET', '/api/state')).status === 401, 'שחקן שהוצא מהליגה: הקישור נחסם');
  await api(ADMIN, 'PUT', '/api/players/' + P[2].id, { active: true });
  // --- ולידציה ---
  ok((await api(ADMIN, 'POST', '/api/evenings', null, '{bad json')).status === 400, 'JSON שבור: 400');
  ok((await api(ADMIN, 'POST', '/api/evenings', { date: '32/13/2027' })).status === 400, 'תאריך לא תקין: 400');
  ok((await api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: 'ghost', field: 'goals', delta: 1 })).status === 400, 'שער לשחקן שלא בערב: 400');
  ok((await api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: P[0].id, field: 'hack', delta: 1 })).status === 400, 'שדה לא תקין: 400');
  ok((await api(ADMIN, 'PUT', '/api/players/' + P[0].id + '/rating', { metrics: { general: 9, attack: 3, defense: 3, fitness: 3, control: 3, passing: 3 } })).status === 400, 'דירוג 9: 400');
  ok((await api(ADMIN, 'POST', '/api/ratings', { target: P[0].id, metrics: { general: 'x' } })).status === 400, 'דירוג טקסטואלי: 400');
  ok((await api(ADMIN, 'POST', '/api/evenings/no-such/stat', {})).status >= 400, 'ערב לא קיים: שגיאה');
  ok((await api(ADMIN, 'GET', '/api/unknown')).status === 404, 'נתיב לא קיים: 404');
  // --- ערב עם הרכבים לבדיקת מקביליות ---
  const ids = P.slice(0, 6).map(p => p.id); for (const id of ids) await api(ADMIN, 'POST', '/api/evenings/' + fut + '/rsvp', { pid: id, status: 'yes' });
  let r = await api(ADMIN, 'POST', '/api/evenings/' + fut + '/teams', { teams: [{ color: 'אדומים', pids: ids.slice(0, 3) }, { color: 'כחולים', pids: ids.slice(3) }], approvedExceptions: ['size', 'אדומים:5', 'כחולים:5', 'אדומים:4', 'כחולים:4'] }); ok(r.status === 200, 'הרכבים נשמרו ' + (r.data && r.data.error));
  const goals = async () => { const e = (await api(ADMIN, 'GET', '/api/state')).data.evenings.find(x => x.id === fut); return (e.stats[ids[0]] || {}).goals || 0; };
  // 60 בקשות במקביל ממכשירים שונים, מזהים שונים: כולן נספרות
  await Promise.all(Array.from({ length: 60 }, (_, i) => api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: ids[0], field: 'goals', delta: 1, reqId: 'par' + i }))); ok(await goals() === 60, 'מקביליות: 60 שערים ממכשירים שונים, כולם נספרו בדיוק');
  // אותה בקשה 25 פעמים במקביל (ניסיונות חוזרים): נספרת פעם אחת
  await Promise.all(Array.from({ length: 25 }, () => api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: ids[0], field: 'goals', delta: 1, reqId: 'dupe-1' }))); ok(await goals() === 61, 'אותה בקשה 25 פעמים במקביל: נספרה פעם אחת');
  // רשת לא יציבה: חיבור שנקטע באמצע גוף הבקשה לא משנה דבר
  const before = await goals();
  await new Promise(res => { const s = net.connect(PORT, 'localhost', () => { s.write('POST /api/evenings/' + fut + '/stat HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nX-Key: ' + ADMIN + '\r\nContent-Length: 200\r\n\r\n{"pid":"' + ids[0] + '","field":"goa'); setTimeout(() => { s.destroy(); res(); }, 100); }); });
  ok(await goals() === before, 'בקשה שנקטעה באמצע לא נרשמה');
  ok((await api('', 'GET', '/healthz')).status === 200, 'השרת ממשיך לענות אחרי חיבור שנקטע');
  // התשובה אבדה (הלקוח לא קיבל), הלקוח שולח שוב עם אותו מזהה: אין ספירה כפולה
  await api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: ids[0], field: 'goals', delta: 1, reqId: 'lost-response' }); const afterFirst = await goals();
  await api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: ids[0], field: 'goals', delta: 1, reqId: 'lost-response' }); ok(await goals() === afterFirst, 'ניסיון חוזר אחרי אובדן תשובה לא סופר פעמיים');
  // --- גיבוי ושחזור ---
  const bk = (await api(ADMIN, 'POST', '/api/backup-now', {})).data; ok(bk && bk.ok && /\.sqlite$/.test(bk.file) && bk.bytes > 10000 && fs.existsSync(path.join(dir, 'backups', bk.file)), 'גיבוי SQLite ידני נוצר: ' + (bk && bk.file));
  const json = (await api(ADMIN, 'GET', '/api/backup')).data; ok(json.players.length >= 16 && json.evenings.length >= 2, 'ייצוא JSON מלא');
  await api(ADMIN, 'POST', '/api/evenings/' + fut + '/stat', { pid: ids[0], field: 'goals', delta: 1, reqId: 'after-backup' }); ok(await goals() === afterFirst + 1, 'שינוי אחרי הגיבוי');
  r = await api(ADMIN, 'POST', '/api/restore', { db: json }); ok(r.status === 200 && await goals() === afterFirst, 'שחזור מ-JSON מחזיר את המצב שבגיבוי');
  r = await api(ADMIN, 'POST', '/api/restore', { db: { players: 'not-an-array' } }); ok(r.status === 400, 'שחזור מקובץ פגום נדחה (400)');
  ok(await goals() === afterFirst, 'שחזור פגום לא פגע בנתונים');
  // --- הפעלה מחדש: הכול נשמר ---
  const snapNow = JSON.stringify((await api(ADMIN, 'GET', '/api/state')).data.evenings.map(e => [e.id, e.stats, e.teams])); srv.kill('SIGKILL'); await sleep(300); srv = start(); await up();
  ok(JSON.stringify((await api(ADMIN, 'GET', '/api/state')).data.evenings.map(e => [e.id, e.stats, e.teams])) === snapNow, 'הפעלה מחדש (קריסה חדה): כל הנתונים נשמרו');
  ok((await api(pk, 'GET', '/api/state')).status === 200, 'קישורי שחקנים ממשיכים לעבוד אחרי הפעלה מחדש');
  // --- בלימת ניחושים של קוד כניסה ---
  { const codes = []; for (let i = 0; i < 20; i++) codes.push((await api('guess' + i, 'GET', '/api/state')).status);
    ok(codes.every(c => c === 401), '20 ניסיונות שגויים ראשונים: 401');
    const blocked = await api('guess-x', 'GET', '/api/state'); ok(blocked.status === 429 && /ניסיונות/.test(blocked.data.error), 'הניסיון השגוי ה-21: 429 עם הסבר');
    ok((await api('guess-y', 'GET', '/api/audit')).status === 429 && (await api('guess-z', 'POST', '/api/backup-now', {})).status === 429, 'החסימה חלה גם על יומן וגיבוי');
    ok((await api(ADMIN, 'GET', '/api/state')).status === 200 && (await api(pk, 'GET', '/api/state')).status === 200 && (await api('', 'GET', '/api/state')).status === 401, 'מפתח נכון ממשיך לעבוד בזמן החסימה, ובלי מפתח 401 רגיל'); }
  const hz = (await api('', 'GET', '/healthz')).data; ok(hz.ok && hz.demo === false && hz.schema === 4, 'healthz: demo כבוי וסכימה 4');
  srv.kill(); await sleep(200);
  ok(fs.existsSync(path.join(dir, 'league.sqlite')), 'קובץ המסד קיים'); console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('שגיאה', e); process.exit(1); });
