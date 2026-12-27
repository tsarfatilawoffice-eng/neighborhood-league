'use strict';
// בדיקות שלמות נתונים, מיגרציה מ-JSON, גיבוי ושחזור, אילוצים ועסקאות
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const Core = require('../../public/core.js');
const { openRepo, counts, canon } = require('../../src/infrastructure/database/repository.js');
const Store = require('../../src/infrastructure/database/sqlite-store.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fl-sq-'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const throws = f => { try { f(); return false; } catch (e) { return true; } };

// 1. מיגרציה מקובץ JSON מקורי (נתוני הזריעה האמיתיים: 16 שחקנים, 96 מדדים, הערב הראשון)
{
  const dir = tmp(), orig = Core.newDb(); Core.ensureSeed(orig);
  const jf = path.join(dir, 'db.json'); fs.writeFileSync(jf, JSON.stringify(orig)); const h0 = sha(jf);
  const repo = openRepo(dir); const d = repo.load(Core.newDb, Core.ensureSeed);
  const c = counts(orig);
  ok(c.players === 16, '16 שחקנים במקור'); ok(c.officialMetrics === 96, '96 מדדים במקור (16×6)'); ok(c.evenings >= 1, 'ערב ראשון קיים במקור');
  ok(repo.importReport && repo.importReport.ok, 'אימות הייבוא עבר');
  ok(canon(d) === canon(orig), 'המסמך המיובא זהה בייט-לבייט (קנוני) למקור');
  ok(counts(d).players === 16 && counts(d).officialMetrics === 96, 'אחרי מיגרציה: 16 שחקנים ו-96 מדדים');
  const e1 = orig.evenings[0], g1 = d.evenings[0];
  ok(canon(e1.teams) === canon(g1.teams) && canon(e1.stats) === canon(g1.stats), 'תוצאות הערב הראשון זהות (קבוצות, שערים, בישולים)');
  ok(sha(jf) === h0, 'קובץ הנתונים המקורי לא שונה ולא נמחק');
  ok(fs.readdirSync(path.join(dir, 'backups')).some(f => /^pre-migration-/.test(f)), 'נוצר גיבוי לפני המיגרציה');
  ok(repo.store.integrity().ok, 'integrity_check ו-foreign_key_check תקינים');
  ok(repo.store.version() === 4, 'גרסת סכימה 4');
  // הפעלה שנייה לא מייבאת שוב
  const repo2 = openRepo(dir); repo2.load(Core.newDb, Core.ensureSeed); ok(repo2.importReport === null, 'אין ייבוא כפול בהפעלה שנייה');
  // 2. אילוצים
  const R = repo.store.raw;
  ok(throws(() => R.prepare("INSERT INTO official_ratings(pid,general) VALUES ('nope',3)").run()), 'מפתח זר: דירוג לשחקן שלא קיים נדחה');
  ok(throws(() => R.prepare("UPDATE official_ratings SET general=11 WHERE pid=?").run(d.players[0].id)), 'CHECK: דירוג מחוץ ל-0.5 עד 5 נדחה');
  ok(throws(() => R.prepare("INSERT INTO players(id,name,active,key,ord) VALUES ('x','',1,'abcdefgh12',99)").run()), 'CHECK: שם ריק נדחה');
  ok(throws(() => R.prepare("INSERT INTO players(id,name,active,key,ord) VALUES ('x','א',1,?,99)").run(d.players[0].key)), 'UNIQUE: מפתח אישי כפול נדחה');
  ok(throws(() => R.prepare("INSERT INTO players(id,name,active,key,ord) VALUES (?,?,1,'zzzzzzzzzz',99)").run(d.players[0].id, 'כפול')), 'PRIMARY KEY: מזהה שחקן כפול נדחה');
  const ev = d.evenings[0].id, pid = d.evenings[0].teams[0].pids[0];
  ok(throws(() => R.prepare("INSERT INTO team_players(evening_id,team_idx,pid,ord) VALUES (?,1,?,9)").run(ev, pid)), 'שחקן לא יכול להופיע בשתי קבוצות באותו ערב');
  ok(throws(() => R.prepare("INSERT INTO player_stats(evening_id,pid,goals,assists) VALUES (?,?,-1,0)").run(ev, pid)), 'CHECK: שערים שליליים נדחו');
  ok(throws(() => R.prepare("DELETE FROM players WHERE id=?").run(pid)), 'לא ניתן למחוק שחקן שמשתתף בערב');
  ok(throws(() => R.prepare("INSERT INTO mvp_votes(evening_id,voter,voted) VALUES (?,?,'ghost')").run(ev, pid)), 'קול MVP לשחקן לא קיים נדחה');
  // 3. עסקה אטומית: כישלון באמצע שמירה משאיר את המצב הקודם שלם
  const before = canon(repo.store.load()); const bad = JSON.parse(JSON.stringify(d)); bad.players[3].key = bad.players[2].key;
  ok(throws(() => repo.store.save(bad)), 'שמירה פגומה נכשלת'); ok(canon(repo.store.load()) === before, 'rollback: המצב הקודם נשמר במלואו');
  ok(repo.store.integrity().ok, 'שלמות תקינה אחרי rollback');
  // 4. גיבוי עקבי ושחזור
  d.players[0].name = 'שונה אחרי הגיבוי'; const bk = repo.backupNow('t1'); const snap = canon(repo.store.load()); repo.save(d);
  ok(canon(repo.readBackup(bk)) === snap, 'גיבוי עקבי נקרא במלואו');
  { const dr = tmp(); fs.copyFileSync(bk, path.join(dr, 'league.sqlite')); const rr = openRepo(dr), dd = rr.load(Core.newDb, Core.ensureSeed); ok(canon(dd) === snap && rr.store.integrity().ok && rr.importReport === null, 'שחזור ידני: העתקת קובץ הגיבוי כ-league.sqlite מחזירה בדיוק את המצב'); }
  const corrupt = path.join(dir, 'backups', 'corrupt.sqlite'); fs.writeFileSync(corrupt, 'not a database'); ok(throws(() => repo.readBackup(corrupt)), 'גיבוי פגום מזוהה ונדחה');
  // 5. אימות ייבוא נכשל על נתונים שבורים והמקור נשאר
  const dir2 = tmp(), badSrc = Core.newDb(); Core.ensureSeed(badSrc); badSrc.official[badSrc.players[0].id].general = 9;
  fs.writeFileSync(path.join(dir2, 'db.json'), JSON.stringify(badSrc));
  ok(throws(() => openRepo(dir2).load(Core.newDb, Core.ensureSeed)), 'ייבוא נתונים שגויים נכשל'); ok(fs.existsSync(path.join(dir2, 'db.json')), 'db.json נשאר אחרי ייבוא כושל');
  ok(openRepo(dir2).store.isEmpty(), 'אחרי ייבוא כושל SQLite נשאר ריק (עסקה אחת, ללא חצי-נתונים)') ;
}
// 6. migrations: גרסה אחת רצה פעם אחת, הפעלה חוזרת ריקה
{ const s = Store.open(':memory:'); ok(s.migrate().join() === '1,2,3,4', 'migrations 1,2,3,4 רצים'); ok(s.migrate().length === 0, 'migrate שנייה אינה עושה דבר'); }
// 7. אחסון נתונים ריק (התקנה חדשה)
{ const dir = tmp(), repo = openRepo(dir), d = repo.load(Core.newDb, Core.ensureSeed); ok(d.players.length === 16 && counts(d).officialMetrics === 96, 'התקנה חדשה נזרעת ב-16 שחקנים'); }
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
