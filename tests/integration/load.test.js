'use strict';
// ביצועים: זמני הגרלה, זמן תגובת שרת עם היסטוריה גדולה, משקל דפים וזמן שמירה
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const Eng = require('../../public/engine.js'), Core = require('../../public/core.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const note = (m) => console.log('  · ' + m);
const db = Core.newDb(); Core.ensureSeed(db); const R = Core.effRatings(db), all = db.players.map(p => p.id);
function timed(n, k, opts) { const t = Date.now(), o = Eng.search(Eng.buildCtx({ ids: all.slice(0, n), ratings: R, traits: {}, settings: db.settings, k }), opts || {}); return { ms: Date.now() - t, o }; }
let x = timed(15, 3); note('15 שחקנים ב-3 קבוצות: ' + x.ms + ' ms, ' + x.o.leaves + ' חלוקות נבדקו, מלא=' + x.o.complete); ok(x.ms < 2000 && x.o.complete, 'הגרלה 15/3 מלאה בפחות מ-2 שניות');
x = timed(16, 2); note('16 ב-2: ' + x.ms + ' ms'); ok(x.ms < 2000 && x.o.complete, 'הגרלה 16/2 מלאה בפחות מ-2 שניות');
x = timed(12, 3); note('12 ב-3: ' + x.ms + ' ms'); ok(x.ms < 1000, 'הגרלה 12/3 בפחות משנייה');
x = timed(16, 4); note('16 ב-4: ' + x.ms + ' ms, מלא=' + x.o.complete + ', שיטה=' + x.o.method); ok(x.ms < 9000, 'הגרלה 16/4 (חיפוש כבד) מסתיימת בתוך מגבלת הזמן (<9 שנ׳)'); ok(x.o.complete || x.o.method !== 'exhaustive', 'כשהחיפוש אינו מלא הדבר מוצהר');
const rs = []; for (let i = 0; i < 20; i++) rs.push(timed(15, 3).ms); rs.sort((a, b) => a - b); note('20 הגרלות חוזרות 15/3: חציון ' + rs[10] + ' ms, מקסימום ' + rs[19] + ' ms'); ok(rs[19] < 3000, 'אין חריגות קצה בהגרלות חוזרות');
// היסטוריה גדולה: 60 ערבים סינתטיים (לבדיקת ביצועים בלבד, נתונים זמניים בתיקייה זמנית)
const big = Core.newDb(); Core.ensureSeed(big);
for (let i = 0; i < 60; i++) { const id = 'e-big' + i, ids = all.slice(0, 15), teams = [0, 1, 2].map(t => ({ color: ['אדומים', 'כחולים', 'ירוקים'][t], pids: ids.slice(t * 5, t * 5 + 5), wins: i % 3 === t ? 2 : 1, losses: 1, draws: 0 })), stats = {}; ids.forEach((p, j) => { stats[p] = { goals: (i + j) % 4, assists: (i * j) % 3 }; });
  big.evenings.push({ id, date: '2025-' + String(1 + i % 12).padStart(2, '0') + '-' + String(1 + i % 28).padStart(2, '0'), time: '', place: '', note: '', status: 'played', attendance: {}, teams, stats, log: [], mvp: {}, created: new Date().toISOString() }); }
for (let i = 0; i < 400; i++) big.submissions.push({ id: 5000 + i, ts: new Date().toISOString(), date: '2026-01-01', evening: 'e-big' + (i % 60), rater: all[i % 16], target: all[(i * 7 + 1) % 16], metrics: { general: 1 + i % 5, attack: 1 + i % 5, defense: 1 + (i + 1) % 5, fitness: 1 + (i + 2) % 5, control: 1 + (i + 3) % 5, passing: 1 + (i + 4) % 5 } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-perf-')); const { openRepo } = require('../../src/infrastructure/database/repository.js'); const repo = openRepo(dir); repo.load(Core.newDb, Core.ensureSeed);
let t = Date.now(); repo.save(big); const tSave = Date.now() - t; note('שמירת מסד עם 61 ערבים ו-400 שאלונים: ' + tSave + ' ms'); ok(tSave < 500, 'שמירה (עסקה מלאה) בפחות מ-500 ms');
t = Date.now(); const back = repo.store.load(); const tLoad = Date.now() - t; note('טעינה: ' + tLoad + ' ms'); ok(tLoad < 500 && back.evenings.length === 61, 'טעינה בפחות מ-500 ms');
t = Date.now(); const stt = Core.handle(back, 'GET', '/api/state', back.adminKey, {}); const tState = Date.now() - t, sz = JSON.stringify(stt.data).length; note('בניית /api/state למנהל: ' + tState + ' ms, ' + Math.round(sz / 1024) + 'KB, gzip ' + Math.round(zlib.gzipSync(JSON.stringify(stt.data)).length / 1024) + 'KB'); ok(tState < 400, 'בניית state בפחות מ-400 ms עם היסטוריה גדולה'); ok(sz < 2e6, 'גודל state מתחת ל-2MB');
t = Date.now(); const ps = Core.handle(back, 'GET', '/api/state', back.players[0].key, {}); note('state לשחקן: ' + (Date.now() - t) + ' ms'); ok(Date.now() - t < 400, 'state לשחקן בפחות מ-400 ms');
// משקל הנכסים שהטלפון מוריד
const pub = path.join(__dirname, '..', '..', 'public'); let total = 0, gz = 0; ['index.html', 'style.css', 'engine.js', 'ratings.js', 'core.js', 'performance.js', 'personality.js', 'share.js', 'compare.js', 'app.js'].forEach(f => { const b = fs.readFileSync(path.join(pub, f)); total += b.length; gz += zlib.gzipSync(b).length; });
note('משקל האתר: ' + Math.round(total / 1024) + 'KB, דחוס ~' + Math.round(gz / 1024) + 'KB'); ok(total < 600 * 1024, 'סך הנכסים מתחת ל-600KB'); ok(gz < 150 * 1024, 'דחוס מתחת ל-150KB (טעינה מהירה בנייד)');
// זמן טעינת דף מהשרת האמיתי
const PORT = 3114, dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-perf2-')), srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..', '..'), env: Object.assign({}, process.env, { PORT, DATA_DIR: dir2, ADMIN_KEY: 'perfadminkey-0123456789' }), stdio: 'ignore' });
(async () => { for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:' + PORT + '/healthz')).ok) break; } catch (e) { } await new Promise(r => setTimeout(r, 150)); }
  const times = []; for (let i = 0; i < 30; i++) { const s = Date.now(); await (await fetch('http://localhost:' + PORT + '/api/state', { headers: { 'X-Key': 'perfadminkey-0123456789' } })).text(); times.push(Date.now() - s); } times.sort((a, b) => a - b);
  note('GET /api/state מול השרת: חציון ' + times[15] + ' ms, מקסימום ' + times[29] + ' ms'); ok(times[15] < 150, 'תגובת state חציונית מתחת ל-150 ms');
  const s2 = Date.now(); await Promise.all(Array.from({ length: 40 }, () => fetch('http://localhost:' + PORT + '/api/state', { headers: { 'X-Key': 'perfadminkey-0123456789' } }).then(r => r.text()))); note('40 קריאות state במקביל: ' + (Date.now() - s2) + ' ms'); ok(Date.now() - s2 < 4000, '40 מכשירים במקביל מקבלים תשובה בתוך 4 שניות');
  srv.kill(); console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0); })();
