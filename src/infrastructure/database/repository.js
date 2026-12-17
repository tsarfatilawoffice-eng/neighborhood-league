'use strict';
// מאגר הליגה: פותח SQLite, מריץ migrations, מייבא db.json קיים (באימות מלא, בלי למחוק את המקור),
// שומר בעסקה אטומית ומבצע גיבוי עקבי יומי.
const fs = require('fs'), path = require('path');
const Store = require('./sqlite-store.js');

function canon(o) { return JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v)); }
function counts(d) {
  let metrics = 0; Object.keys(d.official).forEach(pid => Object.keys(d.official[pid]).forEach(k => { if (d.official[pid][k] != null) metrics++; }));
  return { players: d.players.length, officialMetrics: metrics, evenings: d.evenings.length, submissions: d.submissions.length, history: d.ratingHistory.length, goals: d.evenings.reduce((s, e) => s + Object.keys(e.stats || {}).reduce((a, p) => a + (e.stats[p].goals || 0), 0), 0) };
}
function verifyImport(src, got) {
  const a = counts(src), b = counts(got), errs = [];
  Object.keys(a).forEach(k => { if (a[k] !== b[k]) errs.push(k + ': ' + a[k] + ' != ' + b[k]); });
  if (canon(src) !== canon(got)) errs.push('המסמך המיובא שונה מהמקור');
  return { ok: !errs.length, errors: errs, counts: a };
}

function openRepo(dataDir, opts) {
  opts = opts || {};
  const file = path.join(dataDir, 'league.sqlite'), jsonFile = path.join(dataDir, 'db.json'), bdir = path.join(dataDir, 'backups');
  fs.mkdirSync(bdir, { recursive: true });
  const store = Store.open(file), v0 = store.version();
  if (v0 && v0 < store.latest) store.backupTo(path.join(bdir, 'pre-schema-v' + v0 + '-' + Date.now() + '.sqlite')); // גיבוי מלא לפני כל שינוי מבנה
  store.migrate();
  const repo = { store, file, importReport: null };
  repo.keepBackups = opts.keepBackups || 30;
  repo.load = function (newDb, ensureSeed) {
    let d = store.load();
    if (!d && fs.existsSync(jsonFile)) {
      // ייבוא מבוקר: גיבוי המקור, כתיבה, קריאה חוזרת והשוואה. המקור נשאר במקומו.
      const raw = fs.readFileSync(jsonFile, 'utf8'); fs.copyFileSync(jsonFile, path.join(bdir, 'pre-migration-' + Date.now() + '.json'));
      const src = JSON.parse(raw); if (ensureSeed) ensureSeed(src);
      store.save(src); const got = store.load(); const rep = verifyImport(src, got); rep.integrity = store.integrity();
      if (!rep.ok || !rep.integrity.ok) { store.raw.exec('DELETE FROM meta'); throw new Error('אימות הייבוא נכשל, הנתונים נשארו ב-db.json: ' + JSON.stringify(rep)); }
      repo.importReport = rep; return got;
    }
    if (!d) { d = newDb(); store.save(d); return store.load(); }
    if (ensureSeed && ensureSeed(d)) store.save(d);
    return d;
  };
  repo.save = function (d) { store.save(d); repo.dailyBackup(); };
  repo.dailyBackup = function () {
    const day = new Date().toISOString().slice(0, 10), b = path.join(bdir, 'league-' + day + '.sqlite');
    if (fs.existsSync(b)) return null; store.backupTo(b);
    const all = fs.readdirSync(bdir).filter(f => /^league-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f)).sort();
    all.slice(0, Math.max(0, all.length - repo.keepBackups)).forEach(f => fs.unlinkSync(path.join(bdir, f)));
    return b;
  };
  repo.backupNow = function (label) { const b = path.join(bdir, 'league-' + (label || Date.now()) + '.sqlite'); store.backupTo(b); return b; };
  // גיבוי לפני פעולה מהותית (שחזור, עונה חדשה, החלפת הרכב). נשמרים 20 האחרונים
  repo.backupBefore = function (op) {
    const b = path.join(bdir, 'before-' + String(Date.now()) + '-' + op + '.sqlite'); store.backupTo(b);
    const all = fs.readdirSync(bdir).filter(f => /^before-\d+-/.test(f)).sort(); all.slice(0, Math.max(0, all.length - 20)).forEach(f => fs.unlinkSync(path.join(bdir, f)));
    return b;
  };
  // שחזור: פותח קובץ גיבוי, בודק שלמות וטוען ממנו מסמך
  repo.readBackup = function (bfile) { const s = Store.open(bfile); try { s.migrate(); const ic = s.integrity(); if (!ic.ok) throw new Error('גיבוי פגום'); return s.load(); } finally { s.close(); } };
  return repo;
}
module.exports = { openRepo, verifyImport, counts, canon };
