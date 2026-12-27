'use strict';
// גרסאות מבנה בסיס הנתונים. כל migration רץ פעם אחת בעסקה, ונרשם ב-schema_migrations.
// אין לערוך migration שכבר הופעל: מוסיפים migration חדש.
module.exports = [
  {
    version: 1, name: 'init',
    sql: `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL CHECK (json_valid(json))) STRICT;
CREATE TABLE players (
  id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  active INTEGER NOT NULL CHECK (active IN (0,1)), key TEXT NOT NULL UNIQUE CHECK (length(key) >= 8),
  traits TEXT, created TEXT, ord INTEGER NOT NULL, extra TEXT CHECK (extra IS NULL OR json_valid(extra))
) STRICT;
CREATE TABLE official_ratings (
  pid TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  general INTEGER NOT NULL CHECK (general BETWEEN 1 AND 5),
  attack INTEGER CHECK (attack IS NULL OR attack BETWEEN 1 AND 5),
  defense INTEGER CHECK (defense IS NULL OR defense BETWEEN 1 AND 5),
  fitness INTEGER CHECK (fitness IS NULL OR fitness BETWEEN 1 AND 5),
  control INTEGER CHECK (control IS NULL OR control BETWEEN 1 AND 5),
  passing INTEGER CHECK (passing IS NULL OR passing BETWEEN 1 AND 5)
) STRICT;
CREATE TABLE rating_history (
  id TEXT PRIMARY KEY, pid TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, ts TEXT NOT NULL,
  author TEXT, source TEXT, note TEXT, before_json TEXT CHECK (before_json IS NULL OR json_valid(before_json)),
  after_json TEXT NOT NULL CHECK (json_valid(after_json)), ord INTEGER NOT NULL, extra TEXT CHECK (extra IS NULL OR json_valid(extra))
) STRICT;
CREATE INDEX idx_rating_history_pid ON rating_history(pid, ord);
CREATE TABLE evenings (
  id TEXT PRIMARY KEY, date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  time TEXT, place TEXT, note TEXT, status TEXT NOT NULL CHECK (status IN ('played','upcoming')), created TEXT,
  ord INTEGER NOT NULL, extra TEXT CHECK (extra IS NULL OR json_valid(extra))
) STRICT;
CREATE INDEX idx_evenings_date ON evenings(date);
CREATE TABLE attendance (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, pid TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('yes','no')), PRIMARY KEY (evening_id, pid)
) STRICT;
CREATE TABLE teams (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, idx INTEGER NOT NULL CHECK (idx >= 0), color TEXT NOT NULL,
  wins INTEGER NOT NULL CHECK (wins >= 0), losses INTEGER CHECK (losses IS NULL OR losses >= 0), draws INTEGER CHECK (draws IS NULL OR draws >= 0),
  extra TEXT CHECK (extra IS NULL OR json_valid(extra)), CHECK ((losses IS NULL) = (draws IS NULL)), PRIMARY KEY (evening_id, idx)
) STRICT;
CREATE TABLE team_players (
  evening_id TEXT NOT NULL, team_idx INTEGER NOT NULL, pid TEXT NOT NULL REFERENCES players(id), ord INTEGER NOT NULL,
  PRIMARY KEY (evening_id, pid), FOREIGN KEY (evening_id, team_idx) REFERENCES teams(evening_id, idx) ON DELETE CASCADE
) STRICT;
CREATE INDEX idx_team_players_pid ON team_players(pid);
CREATE TABLE player_stats (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, pid TEXT NOT NULL REFERENCES players(id), goals INTEGER NOT NULL CHECK (goals >= 0), assists INTEGER NOT NULL CHECK (assists >= 0),
  extra TEXT CHECK (extra IS NULL OR json_valid(extra)), PRIMARY KEY (evening_id, pid)
) STRICT;
CREATE TABLE events (
  id INTEGER NOT NULL, evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, ts TEXT NOT NULL, kind TEXT NOT NULL,
  undone INTEGER NOT NULL CHECK (undone IN (0,1)), payload TEXT NOT NULL CHECK (json_valid(payload)), ord INTEGER NOT NULL, PRIMARY KEY (evening_id, id)
) STRICT;
CREATE TABLE mvp_votes (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, voter TEXT NOT NULL REFERENCES players(id), voted TEXT NOT NULL REFERENCES players(id),
  PRIMARY KEY (evening_id, voter)
) STRICT;
CREATE TABLE request_ids (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, req_id TEXT NOT NULL, ord INTEGER NOT NULL, PRIMARY KEY (evening_id, req_id)
) STRICT;
CREATE TABLE evening_docs (
  evening_id TEXT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE, name TEXT NOT NULL CHECK (name IN ('draw','exceptions','matches')),
  json TEXT NOT NULL CHECK (json_valid(json)), PRIMARY KEY (evening_id, name)
) STRICT;
CREATE TABLE submissions (
  id INTEGER PRIMARY KEY, ts TEXT NOT NULL, date TEXT, evening TEXT, rater TEXT NOT NULL, target TEXT NOT NULL REFERENCES players(id),
  metrics TEXT NOT NULL CHECK (json_valid(metrics)), extra TEXT CHECK (extra IS NULL OR json_valid(extra))
) STRICT;
CREATE INDEX idx_submissions_target ON submissions(target, evening);
CREATE TABLE dismissed (key TEXT PRIMARY KEY) STRICT;
`
  },
  {
    version: 2, name: 'rating_snapshot_at_draw',
    // דירוגי השחקנים כפי שהיו בעת ההגרלה. שינוי דירוג עתידי לא משנה הערכת כוחות של משחק היסטורי
    sql: `
CREATE TABLE team_rating_snapshot (
  evening_id TEXT NOT NULL, pid TEXT NOT NULL, general INTEGER NOT NULL CHECK (general BETWEEN 1 AND 5),
  attack INTEGER CHECK (attack IS NULL OR attack BETWEEN 1 AND 5), defense INTEGER CHECK (defense IS NULL OR defense BETWEEN 1 AND 5),
  fitness INTEGER CHECK (fitness IS NULL OR fitness BETWEEN 1 AND 5), control INTEGER CHECK (control IS NULL OR control BETWEEN 1 AND 5),
  passing INTEGER CHECK (passing IS NULL OR passing BETWEEN 1 AND 5), source TEXT NOT NULL DEFAULT 'draw',
  PRIMARY KEY (evening_id, pid), FOREIGN KEY (evening_id, pid) REFERENCES team_players(evening_id, pid) ON DELETE CASCADE
) STRICT;
`
  },
  {
    version: 3, name: 'half_stars_and_audit',
    // דירוג בחצאי כוכבים: נשמר כמספר שלם כפול (3.5 = 7, 5 = 10). כל הדירוגים הקיימים מוכפלים בדיוק ב-2, והקריאה מחלקת ב-2.
    // יומן פעולות: מי עשה מה ומתי. נמצא מחוץ למסמך הליגה, ולכן שורד גם שחזור מגיבוי
    sql: ['official_ratings', 'team_rating_snapshot'].map(t => {
      const col = k => k + ' INTEGER ' + (k === 'general' ? 'NOT NULL CHECK (general BETWEEN 1 AND 10)' : 'CHECK (' + k + ' IS NULL OR ' + k + ' BETWEEN 1 AND 10)');
      const m = ['general', 'attack', 'defense', 'fitness', 'control', 'passing'], snap = t === 'team_rating_snapshot';
      const keys = snap ? 'evening_id, pid' : 'pid', x2 = m.map(k => k + ' * 2').join(', ');
      return `
CREATE TABLE ${t}_v3 (
  ${snap ? 'evening_id TEXT NOT NULL, pid TEXT NOT NULL' : 'pid TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE'}, ${m.map(col).join(', ')}${snap ? ", source TEXT NOT NULL DEFAULT 'draw', PRIMARY KEY (evening_id, pid), FOREIGN KEY (evening_id, pid) REFERENCES team_players(evening_id, pid) ON DELETE CASCADE" : ''}
) STRICT;
INSERT INTO ${t}_v3 (${keys}, ${m.join(', ')}${snap ? ', source' : ''}) SELECT ${keys}, ${x2}${snap ? ', source' : ''} FROM ${t};
DROP TABLE ${t};
ALTER TABLE ${t}_v3 RENAME TO ${t};`;
    }).join('\n') + `
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY, ts TEXT NOT NULL, role TEXT NOT NULL, pid TEXT, method TEXT NOT NULL, path TEXT NOT NULL, detail TEXT
) STRICT;
`
  }
  ,{
    version: 4, name: 'eight_abilities',
    // שמונה מדדי יכולת: נוספים טכניקה וקבוצתיות. הדירוגים הקיימים אינם משתנים, והמדדים החדשים נשארים NULL (לא ידוע) עד שהמנהל משלים אותם.
    // המדד הישן "מסירות ומשחק קבוצתי" נשאר בעמודת passing כנקודת פתיחה זמנית למסירות, ומסומן בליבה כ"מקור משולב קודם".
    sql: ['official_ratings', 'team_rating_snapshot'].map(t => ['technique', 'teamwork'].map(k =>
      `ALTER TABLE ${t} ADD COLUMN ${k} INTEGER CHECK (${k} IS NULL OR ${k} BETWEEN 1 AND 10);`).join('\n')).join('\n')
  }
];
