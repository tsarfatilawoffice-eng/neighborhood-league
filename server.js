'use strict';
// שרת אחד, בלי תלויות חיצוניות. הנתונים ב-SQLite (node:sqlite), בעסקאות אטומיות, עם גיבוי עקבי יומי.
const http = require('http'), fs = require('fs'), path = require('path');
const Core = require('./public/core.js');
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const { openRepo } = require('./src/infrastructure/database/repository.js');
fs.mkdirSync(DATA_DIR, { recursive: true });
const repo = openRepo(DATA_DIR);
let db = repo.load(Core.newDb, Core.ensureSeed);
if (repo.importReport) console.log('יובאו נתונים מ-db.json ל-SQLite ואומתו:', JSON.stringify(repo.importReport.counts), '(db.json נשמר ללא שינוי)');
if (process.env.ADMIN_KEY && db.adminKey !== process.env.ADMIN_KEY) { db.adminKey = process.env.ADMIN_KEY; save(); }
function save() { repo.save(db); }
const STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], ...Object.fromEntries(['personality', 'share', 'compare', 'skills', 'awards'].map(n => ['/' + n + '.js', [n + '.js', 'text/javascript; charset=utf-8']])), '/core.js': ['core.js', 'text/javascript; charset=utf-8'], '/engine.js': ['engine.js', 'text/javascript; charset=utf-8'], '/ratings.js': ['ratings.js', 'text/javascript; charset=utf-8'], '/performance.js': ['performance.js', 'text/javascript; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'] };

// כותרות אבטחה לכל תשובה. Referrer-Policy חשוב במיוחד: הקישור האישי נושא את המפתח (?k=) ואסור שיזלוג לאתרים אחרים
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
function secure(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', CSP); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000'); // HTTPS מסופק על ידי מארח הפריסה (פרוקסי)
}
// בלימת ניחושים: אחרי 20 מפתחות שגויים מאותה כתובת בתוך 10 דקות, ניסיונות שגויים נוספים נדחים. מפתח נכון ממשיך לעבוד תמיד
const FAILS = new Map(), FAIL_MAX = +process.env.FAIL_MAX || 20, FAIL_WIN = 10 * 60 * 1000;
setInterval(() => { const now = Date.now(); for (const [ip, f] of FAILS) if (now - f.t > FAIL_WIN) FAILS.delete(ip); }, 60000).unref();
function guessBlocked(req) {
  const key = req.headers['x-key']; if (!key || Core.auth(db, key)) return false;
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), now = Date.now();
  let f = FAILS.get(ip); if (!f || now - f.t > FAIL_WIN) { f = { n: 0, t: now }; FAILS.set(ip, f); }
  return ++f.n > FAIL_MAX;
}
const SRV = http.createServer((req, res) => {
  secure(req, res);
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/') && guessBlocked(req)) { res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('{"error":"יותר מדי ניסיונות כניסה שגויים. יש לנסות שוב בעוד כמה דקות"}'); return; }
  if (url === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, demo: false, players: db.players.length, schema: repo.store.version() })); return; }
  if (url === '/api/backup-now' && req.method === 'POST') { // גיבוי עקבי ידני של מסד הנתונים (מנהל בלבד)
    const who = Core.auth(db, req.headers['x-key']);
    if (!who || who.role !== 'admin') { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); res.end('{"error":"פעולה למנהל בלבד"}'); return; }
    try { const f = repo.backupNow(); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ok: true, file: path.basename(f), bytes: fs.statSync(f).size })); }
    catch (e) { console.error(e); res.writeHead(500); res.end('{"error":"הגיבוי נכשל"}'); }
    return;
  }
  if (url === '/api/audit' && req.method === 'GET') { // יומן פעולות (מנהל בלבד)
    const who = Core.auth(db, req.headers['x-key']), ok = who && who.role === 'admin';
    res.writeHead(ok ? 200 : 403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(ok ? { entries: repo.store.auditList(300) } : { error: 'פעולה למנהל בלבד' })); return;
  }
  if (STATIC[url]) {
    res.writeHead(200, { 'Content-Type': STATIC[url][1], 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(path.join(__dirname, 'public', STATIC[url][0]))); return;
  }
  if (!url.startsWith('/api/')) { res.writeHead(404); res.end('not found'); return; }
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 12e6) req.destroy(); });
  req.on('end', () => {
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch (e) { res.writeHead(400); res.end('{"error":"JSON לא תקין"}'); return; }
    let r; const who = req.method === 'GET' ? null : Core.auth(db, req.headers['x-key']), op = who && who.role === 'admin' && (/^\/api\/(restore|season)$/.exec(url) || /^\/api\/evenings\/[^/]+\/(teams|status)$/.exec(url));
    if (op) try { repo.backupBefore(op[1]); } catch (e) { console.error(e); res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' }); res.end('{"error":"הגיבוי שלפני הפעולה נכשל, ולכן הפעולה לא בוצעה"}'); return; }
    try { r = Core.handle(db, req.method, req.url, req.headers['x-key'], body); }
    catch (e) { console.error(e); r = { status: 500, data: { error: 'שגיאת שרת' } }; }
    if (r.save) save();
    if (who && r.status === 200) try { repo.store.audit({ role: who.role, pid: who.pid, method: req.method, path: url, detail: [body.action, body.op, body.type, body.status, body.field].filter(x => typeof x === 'string').join(' ').slice(0, 80) }); } catch (e) { console.error(e); } // היומן אינו מכיל מפתחות או תוכן
    res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(r.data));
  });
});
// פרסום מתוזמן: בנוסף לבדיקה בכל בקשה, טיימר מפרסם בזמן גם כשאיש אינו מחובר. אין שירות חיצוני. המועד נשמר ב-SQLite ולכן שורד הפעלה מחדש
setInterval(() => { try { if (Core.tick(db)) save(); } catch (e) { console.error(e); } }, 10000).unref();
SRV.keepAliveTimeout = 65000; SRV.headersTimeout = 70000;
SRV.listen(PORT, () => {
  console.log('http://localhost:' + PORT);
  // המפתח אינו נכתב ללוג כשהוא מוגדר במשתנה סביבה (ייצור). רק בהרצה מקומית בלי ADMIN_KEY, שבה המפתח נוצר אקראית ואין דרך אחרת לדעת אותו.
  if (process.env.ADMIN_KEY) console.log('מפתח המנהל מוגדר במשתנה ADMIN_KEY ואינו מודפס');
  else console.log('קישור מנהל: http://localhost:' + PORT + '/?k=' + db.adminKey);
});
