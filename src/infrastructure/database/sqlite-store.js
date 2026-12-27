'use strict';
// שכבת האחסון: מסמך הליגה בזיכרון <-> טבלאות SQLite מנורמלות. כל שמירה היא עסקה אטומית אחת.
// שדות שאינם ממופים לעמודה נשמרים ב-extra, כך שאין אובדן מידע גם אם נוסף שדה בעתיד.
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs'), path = require('path');
const MIGRATIONS = require('./migrations.js');
// הדירוגים נשמרים בטבלאות כמספר שלם כפול (חצי כוכב = 1), ובזיכרון כמספר הכוכבים
const M8 = ['general', 'attack', 'defense', 'fitness', 'control', 'passing', 'technique', 'teamwork']; // שמונה מדדים (סכימה 4). מדד לא ידוע נשמר כ-NULL

function split(obj, known) { const ex = {}; Object.keys(obj).forEach(k => { if (known.indexOf(k) < 0) ex[k] = obj[k]; }); return Object.keys(ex).length ? JSON.stringify(ex) : null; }
function merge(row, ex) { return ex ? Object.assign(row, JSON.parse(ex)) : row; }
const J = x => (x === undefined ? null : JSON.stringify(x));

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;');
  const api = { raw: db, file };
  // --- migrations ---
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL) STRICT');
  api.migrate = function (upTo) {
    const done = new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version)), ran = [];
    MIGRATIONS.filter(m => !upTo || m.version <= upTo).forEach(m => {
      if (done.has(m.version)) return;
      db.exec('BEGIN IMMEDIATE');
      try { db.exec(m.sql); db.prepare('INSERT INTO schema_migrations(version,name,applied_at) VALUES (?,?,?)').run(m.version, m.name, new Date().toISOString()); db.exec('COMMIT'); ran.push(m.version); }
      catch (e) { db.exec('ROLLBACK'); throw new Error('migration ' + m.version + ' נכשל: ' + e.message); }
    });
    return ran;
  };
  api.version = () => (db.prepare('SELECT MAX(version) v FROM schema_migrations').get().v || 0);
  api.isEmpty = () => { try { return !db.prepare("SELECT 1 FROM meta WHERE key='adminKey'").get(); } catch (e) { return true; } };

  // --- טעינה ---
  api.load = function () {
    if (api.isEmpty()) return null;
    const meta = {}; db.prepare('SELECT key,value FROM meta').all().forEach(r => { meta[r.key] = r.value; });
    const d = { rev: +meta.rev, seq: +meta.seq, adminKey: meta.adminKey, players: [], official: {}, ratingHistory: [], evenings: [], submissions: [], dismissed: [], created: meta.created };
    const st = db.prepare('SELECT json FROM settings WHERE id=1').get(); if (st) d.settings = JSON.parse(st.json);
    db.prepare('SELECT * FROM players ORDER BY ord').all().forEach(r => { const p = { id: r.id, name: r.name, key: r.key, active: !!r.active, traits: r.traits }; if (r.created != null) p.created = r.created; d.players.push(merge(p, r.extra)); });
    db.prepare('SELECT * FROM official_ratings').all().forEach(r => { const o = {}; M8.forEach(k => { o[k] = r[k] == null ? null : r[k] / 2; }); d.official[r.pid] = o; });
    db.prepare('SELECT * FROM rating_history ORDER BY ord').all().forEach(r => d.ratingHistory.push(merge({ id: r.id, pid: r.pid, ts: r.ts, by: r.author, source: r.source, note: r.note, before: r.before_json == null ? null : JSON.parse(r.before_json), after: JSON.parse(r.after_json) }, r.extra)));
    const ev = {};
    db.prepare('SELECT * FROM evenings ORDER BY ord').all().forEach(r => { const e = { id: r.id, date: r.date, time: r.time, place: r.place, note: r.note, status: r.status, attendance: {}, teams: [], stats: {}, log: [], mvp: {}, created: r.created }; ev[r.id] = merge(e, r.extra); d.evenings.push(ev[r.id]); });
    db.prepare('SELECT * FROM attendance').all().forEach(r => { ev[r.evening_id].attendance[r.pid] = r.status; });
    const tix = {};
    db.prepare('SELECT * FROM teams ORDER BY evening_id, idx').all().forEach(r => { const t = merge({ color: r.color, pids: [], wins: r.wins, losses: r.losses, draws: r.draws }, r.extra); ev[r.evening_id].teams[r.idx] = t; tix[r.evening_id + '#' + r.idx] = t; });
    db.prepare('SELECT * FROM team_players ORDER BY evening_id, team_idx, ord').all().forEach(r => { tix[r.evening_id + '#' + r.team_idx].pids.push(r.pid); });
    db.prepare('SELECT * FROM player_stats').all().forEach(r => { ev[r.evening_id].stats[r.pid] = merge({ goals: r.goals, assists: r.assists }, r.extra); });
    db.prepare('SELECT * FROM events ORDER BY evening_id, ord').all().forEach(r => { ev[r.evening_id].log.push(JSON.parse(r.payload)); });
    db.prepare('SELECT * FROM mvp_votes').all().forEach(r => { ev[r.evening_id].mvp[r.voter] = r.voted; });
    const rq = db.prepare('SELECT * FROM request_ids ORDER BY evening_id, ord').all(); rq.forEach(r => { (ev[r.evening_id].reqs = ev[r.evening_id].reqs || []).push(r.req_id); });
    db.prepare('SELECT * FROM evening_docs').all().forEach(r => { ev[r.evening_id][r.name] = JSON.parse(r.json); });
    const snap = db.prepare('SELECT * FROM team_rating_snapshot').all(); snap.forEach(r => { const e = ev[r.evening_id]; e.ratingSnapshot = e.ratingSnapshot || {}; const o = {}; M8.forEach(k => { o[k] = r[k] == null ? null : r[k] / 2; }); e.ratingSnapshot[r.pid] = o; if (r.source !== 'draw') { e.ratingSnapshotSource = e.ratingSnapshotSource || {}; e.ratingSnapshotSource[r.pid] = r.source; } });
    db.prepare('SELECT * FROM submissions ORDER BY id').all().forEach(r => d.submissions.push(merge({ id: r.id, ts: r.ts, date: r.date, evening: r.evening, rater: r.rater, target: r.target, metrics: JSON.parse(r.metrics) }, r.extra)));
    db.prepare('SELECT key FROM dismissed ORDER BY rowid').all().forEach(r => d.dismissed.push(r.key));
    return d;
  };

  // --- שמירה: עסקה אחת, מחיקה והכנסה לפי סדר התלויות ---
  api.save = function (d) {
    const ins = (sql, ...a) => db.prepare(sql).run(...a);
    db.exec('BEGIN IMMEDIATE');
    try {
      ['team_rating_snapshot', 'player_stats', 'team_players', 'teams', 'events', 'mvp_votes', 'request_ids', 'evening_docs', 'attendance', 'evenings', 'submissions', 'rating_history', 'official_ratings', 'players', 'dismissed', 'settings', 'meta'].forEach(t => db.exec('DELETE FROM ' + t));
      [['adminKey', d.adminKey], ['rev', d.rev], ['seq', d.seq], ['created', d.created == null ? '' : d.created]].forEach(([k, v]) => ins('INSERT INTO meta(key,value) VALUES (?,?)', k, String(v)));
      if (d.settings) ins('INSERT INTO settings(id,json) VALUES (1,?)', JSON.stringify(d.settings));
      d.players.forEach((p, i) => ins('INSERT INTO players(id,name,active,key,traits,created,ord,extra) VALUES (?,?,?,?,?,?,?,?)', p.id, p.name, p.active ? 1 : 0, p.key, p.traits == null ? null : p.traits, p.created == null ? null : p.created, i, split(p, ['id', 'name', 'active', 'key', 'traits', 'created'])));
      Object.keys(d.official).forEach(pid => { const o = d.official[pid]; ins('INSERT INTO official_ratings(pid,general,attack,defense,fitness,control,passing,technique,teamwork) VALUES (?,?,?,?,?,?,?,?,?)', pid, ...M8.map(k => (o[k] == null ? null : o[k] * 2))); });
      d.ratingHistory.forEach((h, i) => ins('INSERT INTO rating_history(id,pid,ts,author,source,note,before_json,after_json,ord,extra) VALUES (?,?,?,?,?,?,?,?,?,?)', h.id, h.pid, h.ts, h.by == null ? null : h.by, h.source == null ? null : h.source, h.note == null ? null : h.note, h.before == null ? null : JSON.stringify(h.before), JSON.stringify(h.after), i, split(h, ['id', 'pid', 'ts', 'by', 'source', 'note', 'before', 'after'])));
      d.evenings.forEach((e, ei) => {
        ins('INSERT INTO evenings(id,date,time,place,note,status,created,ord,extra) VALUES (?,?,?,?,?,?,?,?,?)', e.id, e.date, e.time == null ? null : e.time, e.place == null ? null : e.place, e.note == null ? null : e.note, e.status, e.created == null ? null : e.created, ei,
          split(e, ['id', 'date', 'time', 'place', 'note', 'status', 'created', 'attendance', 'teams', 'stats', 'log', 'mvp', 'reqs', 'draw', 'exceptions', 'matches', 'ratingSnapshot', 'ratingSnapshotSource']));
        Object.keys(e.attendance || {}).forEach(pid => ins('INSERT INTO attendance(evening_id,pid,status) VALUES (?,?,?)', e.id, pid, e.attendance[pid]));
        (e.teams || []).forEach((t, ti) => { ins('INSERT INTO teams(evening_id,idx,color,wins,losses,draws,extra) VALUES (?,?,?,?,?,?,?)', e.id, ti, t.color, t.wins || 0, t.losses == null ? null : t.losses, t.draws == null ? null : t.draws, split(t, ['color', 'pids', 'wins', 'losses', 'draws'])); t.pids.forEach((pid, k) => ins('INSERT INTO team_players(evening_id,team_idx,pid,ord) VALUES (?,?,?,?)', e.id, ti, pid, k)); });
        Object.keys(e.stats || {}).forEach(pid => { const s = e.stats[pid]; ins('INSERT INTO player_stats(evening_id,pid,goals,assists,extra) VALUES (?,?,?,?,?)', e.id, pid, s.goals || 0, s.assists || 0, split(s, ['goals', 'assists'])); });
        (e.log || []).forEach((l, i) => ins('INSERT INTO events(id,evening_id,ts,kind,undone,payload,ord) VALUES (?,?,?,?,?,?,?)', l.id, e.id, l.ts, l.kind, l.undone ? 1 : 0, JSON.stringify(l), i));
        Object.keys(e.mvp || {}).forEach(v => ins('INSERT INTO mvp_votes(evening_id,voter,voted) VALUES (?,?,?)', e.id, v, e.mvp[v]));
        (e.reqs || []).forEach((r, i) => ins('INSERT OR IGNORE INTO request_ids(evening_id,req_id,ord) VALUES (?,?,?)', e.id, String(r), i));
        ['draw', 'exceptions', 'matches'].forEach(n => { if (e[n] !== undefined) ins('INSERT INTO evening_docs(evening_id,name,json) VALUES (?,?,?)', e.id, n, JSON.stringify(e[n])); });
        Object.keys(e.ratingSnapshot || {}).forEach(pid => { const o = e.ratingSnapshot[pid], src = (e.ratingSnapshotSource || {})[pid] || 'draw'; ins('INSERT INTO team_rating_snapshot(evening_id,pid,general,attack,defense,fitness,control,passing,technique,teamwork,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)', e.id, pid, ...M8.map(k => (o[k] == null ? null : o[k] * 2)), src); });
      });
      d.submissions.forEach(s => ins('INSERT INTO submissions(id,ts,date,evening,rater,target,metrics,extra) VALUES (?,?,?,?,?,?,?,?)', s.id, s.ts, s.date == null ? null : s.date, s.evening == null ? null : s.evening, s.rater, s.target, JSON.stringify(s.metrics), split(s, ['id', 'ts', 'date', 'evening', 'rater', 'target', 'metrics'])));
      d.dismissed.forEach(k => ins('INSERT OR IGNORE INTO dismissed(key) VALUES (?)', k));
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch (x) { } throw e; }
  };
  // --- יומן פעולות (מוסיף בלבד, מחוץ למסמך הליגה) ---
  api.audit = e => { db.prepare('INSERT INTO audit_log(ts,role,pid,method,path,detail) VALUES (?,?,?,?,?,?)').run(new Date().toISOString(), e.role, e.pid || null, e.method, e.path, e.detail || null); };
  api.auditList = n => db.prepare('SELECT ts,role,pid,method,path,detail FROM audit_log ORDER BY id DESC LIMIT ?').all(n || 300);
  api.latest = MIGRATIONS[MIGRATIONS.length - 1].version;
  // --- בדיקות שלמות ---
  api.integrity = function () {
    const ic = db.prepare('PRAGMA integrity_check').all().map(r => r.integrity_check), fk = db.prepare('PRAGMA foreign_key_check').all();
    return { ok: ic.length === 1 && ic[0] === 'ok' && fk.length === 0, integrity: ic, foreignKeyViolations: fk };
  };
  // --- גיבוי עקבי (VACUUM INTO יוצר קובץ שלם ועקבי גם בזמן שימוש) ---
  api.backupTo = function (dest) { fs.mkdirSync(path.dirname(dest), { recursive: true }); if (fs.existsSync(dest)) fs.unlinkSync(dest); db.exec("VACUUM INTO '" + dest.replace(/'/g, "''") + "'"); return dest; };
  api.close = () => db.close();
  return api;
}
module.exports = { open, M8, M6: M8 };
