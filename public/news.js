/* קובץ שנוצר אוטומטית מ-src/application/news.js באמצעות scripts/build.js. אין לערוך כאן. */
/* News (PublicationManager לכתבות): מחזור החיים של כתבות טרום־משחק וסיכומי ערב.
 *
 * כתבה נשמרת על הערב (ev.news.pre, ev.news.post) יחד עם הנתונים שעל פיהם נכתבה, ולכן שינוי דירוג או מאפיין בעתיד אינו משנה אותה.
 * מצבים: draft (טיוטה) -> approved (אושרה) -> scheduled (מתוזמנת, סיכום בלבד) -> published. rec.live = הנוסח הגלוי לשחקנים, ונפרד מנוסח העבודה.
 * כתבת טרום־משחק נחשפת יחד עם ההרכבים ולעולם לא לפניהם. טקסט שלא אושר אינו מתפרסם לבד.
 * קריאה בלבד מול מנוע ההגרלה: אין כאן שינוי של הרכב, דירוג או תוצאה.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, G = function (file, name) { return node ? require(file) : root[name]; };
  var KEEP_PREV = 3, KEEP_SEEN = 900, TYPES = { pre: 1, post: 1 };
  function E(s, m) { var e = new Error(m); e.status = s; return e; }
  function hash(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
  function byDate(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }
  function playedBefore(db, ev) { return db.evenings.filter(function (e) { return e.id !== ev.id && e.status === 'played' && e.teams.length && e.date <= ev.date; }).sort(byDate); }
  function levels() { return G('./humor.js', 'HumorEngine').LEVELS; }

  // תבניות שכבר נראו, מהישן לחדש: שמונה הכתבות האחרונות של ערבים אחרים, ואחריהן כל הגרסאות של הכתבה הזו
  function usage(db, ev, type) {
    var recs = [], u = {}, n = 0; db.evenings.forEach(function (e) { ['pre', 'post'].forEach(function (t) { var r = e.news && e.news[t]; if (r && !(e.id === ev.id && t === type)) recs.push(r); }); });
    recs.sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }).slice(-8).forEach(function (r) { (r.picks || []).forEach(function (p) { u[p] = ++n; }); });
    var mine = ev.news && ev.news[type]; if (mine) (mine.seen || []).forEach(function (p) { u[p] = ++n; });
    return u;
  }
  // עובדות מהרישום לקראת המשחק
  function facts(api, db, ev) {
    var past = playedBefore(db, ev), last = past[0], all = api.computeStats(db).players, sea = api.computeStats(api.seasonView(db)).players, mx = 0, o = {};
    Object.keys(sea).forEach(function (i) { mx = Math.max(mx, sea[i].goals); });
    var lm = last && api.awardsOf ? (api.awardsOf(db, last).awards || {}).mvp : null, lastMvp = lm ? (lm.manual ? [lm.manual.pid] : lm.winners || []) : [];
    ev.teams.forEach(function (t) { t.pids.forEach(function (i) {
      var f = o[i] = {}, s = last && last.teams.some(function (q) { return q.pids.indexOf(i) >= 0; }) ? last.stats[i] : null;
      if (mx && sea[i] && sea[i].goals === mx) f.king = mx; if (s && s.goals) f.lastgoals = s.goals; if (s && s.assists) f.lastassist = s.assists;
      if (past.length && all[i] && !all[i].nights) f.debut = true;
      // רצפים מהרישום בלבד: ערבים רצופים שבהם השתתף. יובש מוזכר רק אצל מי שכבר כבש בעבר, כדי לא לעקוץ שחקן הגנתי
      var mine = past.filter(function (e) { return e.teams.some(function (q) { return q.pids.indexOf(i) >= 0; }); }), run = 0, dry = 0;
      for (var a = 0; a < mine.length && ((mine[a].stats[i] || {}).goals || 0) > 0; a++) run++;
      for (var b = 0; b < mine.length && !((mine[b].stats[i] || {}).goals || 0); b++) dry++;
      if (run >= 3) f.streak = run; if (dry >= 3 && dry < mine.length && all[i] && all[i].goals >= 3) f.drought = dry;
      if (last && lastMvp.indexOf(i) >= 0) f.mvp = true;
      if (all[i] && all[i].trends && all[i].trends.goals === 'up' && !f.streak) f.improved = true;
    }); });
    return o;
  }
  // שילובים שנמדדו בפועל: לפחות מספיק ערבים משותפים, ותוצאה מעל הצפוי. לא ניחוש
  function pairsOf(api, db) { try { return api.perfOf(db).pairs.filter(function (q) { return q.score != null && q.score > 52 && q.vsExpected > 0; }).slice(0, 12).map(function (q) { return { a: q.a, b: q.b, nights: q.nights }; }); } catch (e) { return []; } }
  function source(api, ev, type) {
    if (type === 'pre') return { lineup: api.lineupKey(ev), strength: ev.draw ? ev.draw.strength : null, gap: ev.draw ? ev.draw.gap : null, drawAt: ev.draw ? ev.draw.savedAt : null, algo: ev.draw ? ev.draw.algo || null : null };
    return { teams: ev.teams.map(function (t) { return { color: t.color, pids: t.pids.slice(), wins: t.wins || 0, losses: t.losses, draws: t.draws }; }), stats: JSON.parse(JSON.stringify(ev.stats)), matches: (ev.matches || []).filter(function (m) { return m.ga != null; }).map(function (m) { return [m.a, m.b, m.ga, m.gb]; }), mvp: api.tally(ev.mvp) };
  }
  function dataKey(api, ev, type) { var s = source(api, ev, type); return hash(JSON.stringify(type === 'pre' ? [s.lineup, s.gap] : s)); }
  function claimsFor(api, ev) { var p = ev.news && ev.news.pre; return p && p.live && p.live.lineupKey === api.lineupKey(ev) ? p.live.claims : null; }

  function compose(api, db, ev, type, level, seed, use) {
    if (type === 'pre') {
      var R = {}; ev.teams.forEach(function (t) { t.pids.forEach(function (i) { R[i] = (ev.ratingSnapshot || {})[i] || db.official[i] || {}; }); });
      var dr = ev.draw || {}; return G('./preview.js', 'PreMatchPreview').build({ ev: ev, players: db.players, ratings: R, strength: dr.strength || ev.teams.map(function () { return 0; }), gap: dr.gap || 0, draw: dr.changed || (dr.meta && dr.meta.manual) ? null : dr, facts: facts(api, db, ev), past: playedBefore(db, ev), pairs: pairsOf(api, db), level: level, seed: seed, usage: use });
    }
    return G('./summary.js', 'Summary').article(db, ev.id, { seed: seed, level: level, usage: use, claims: claimsFor(api, ev), pairs: pairsOf(api, db), awards: api.awardsOf ? api.awardsOf(db, ev) : null });
  }
  function log(rec, api, action, detail) { rec.history.push({ at: api.now(), action: action, v: rec.version, detail: detail || null }); if (rec.history.length > 60) rec.history.shift(); }
  function see(rec, picks) { picks.forEach(function (p) { var i = rec.seen.indexOf(p); if (i >= 0) rec.seen.splice(i, 1); rec.seen.push(p); }); if (rec.seen.length > KEEP_SEEN) rec.seen = rec.seen.slice(-KEEP_SEEN); }
  function remember(rec) { rec.prev = (rec.prev || []).concat([{ version: rec.version, level: rec.level, blocks: rec.blocks, picks: rec.picks, claims: rec.claims || null }]).slice(-KEEP_PREV); }
  function toDraft(rec) { rec.state = 'draft'; delete rec.publishAt; delete rec.approvedAt; delete rec.approvedBy; }

  // גרסה חדשה של הכתבה. keep: שמירת השורות של שחקנים שנשארו באותה קבוצה (אחרי החלפה)
  function generate(api, db, ev, type, o) {
    o = o || {}; if (!TYPES[type]) throw E(400, 'סוג כתבה לא מוכר'); if (!ev.teams.length) throw E(409, 'אין הרכבים בערב הזה, ולכן אין על מה לכתוב');
    if (type === 'post' && ev.status !== 'played') throw E(409, 'הסיכום נכתב אחרי סיום הערב');
    ev.news = ev.news || {}; var rec = ev.news[type], level = o.level || (rec && rec.level) || 'hood'; if (!levels().some(function (l) { return l.id === level; })) throw E(400, 'רמת הומור לא מוכרת');
    var v = (rec ? rec.version : 0) + 1, r = compose(api, db, ev, type, level, ev.id + '|' + type + '|' + v + '|' + level, usage(db, ev, type));
    if (o.keep && rec) { var old = {}; rec.blocks.forEach(function (b) { old[b.id] = b; }); r.blocks.forEach(function (b) { var q = old[b.id]; if (q && (b.pid ? q.color === b.color : ['title', 'intro', 'close'].indexOf(b.id) >= 0)) b.text = q.text; }); }
    if (rec) remember(rec); else rec = ev.news[type] = { id: 'n-' + ev.id + '-' + type, evening: ev.id, type: type, version: 0, seen: [], prev: [], history: [], createdAt: api.now() };
    rec.version = v; rec.level = level; rec.blocks = r.blocks; rec.picks = r.picks; rec.claims = r.claims || null; rec.power = r.power || null; rec.traitsUsed = r.traits || null; rec.source = source(api, ev, type); rec.dataKey = dataKey(api, ev, type); rec.lineupKey = api.lineupKey(ev); rec.drawVersion = (ev.lineupHistory || []).length || 1; rec.updatedAt = api.now();
    toDraft(rec); see(rec, r.picks); log(rec, api, o.why || 'generated', level); return rec;
  }
  function goLive(api, rec, by) {
    rec.state = 'published'; rec.publishedAt = rec.live ? rec.live.publishedAt : api.now(); delete rec.publishAt; rec.prev = [];
    rec.live = { version: rec.version, level: rec.level, blocks: JSON.parse(JSON.stringify(rec.blocks)), claims: rec.claims, lineupKey: rec.lineupKey, publishedAt: rec.publishedAt, updatedAt: rec.live ? api.now() : null, by: by }; log(rec, api, 'published', by);
  }
  // נקרא כשההרכבים נחשפים (פרסום מיידי או מתוזמן). מפרסם רק כתבה שאושרה ושנכתבה על אותו הרכב
  function onLineupPublished(api, ev, by) { var r = ev.news && ev.news.pre; if (r && r.state === 'approved' && r.lineupKey === api.lineupKey(ev)) goLive(api, r, by); }
  function onLineupHidden(api, ev) { var r = ev.news && ev.news.pre; if (r && r.live) { delete r.live; if (r.state === 'published') r.state = 'approved'; log(r, api, 'hidden', 'ההרכבים הוסתרו'); } }
  // הרכב חדש: טיוטה חדשה. כשל בכתיבה אינו חוסם הגרלה
  function onDraw(api, db, ev) { try { if (ev.news && ev.news.pre) delete ev.news.pre.live; generate(api, db, ev, 'pre', { why: 'draw' }); } catch (e) { if (ev.news) delete ev.news.pre; } }
  // החלפת שחקן: הניתוח הקבוצתי נכתב מחדש, והכתבה מוסתרת עד לאישור חוזר
  function onSubstitute(api, db, ev) { var r = ev.news && ev.news.pre; if (!r) return; delete r.live; try { generate(api, db, ev, 'pre', { keep: true, why: 'substitute' }); } catch (e) { delete ev.news.pre; } }
  function onPlayed(api, db, ev) { if (ev.teams.length && !(ev.news && ev.news.post)) try { generate(api, db, ev, 'post', { why: 'played' }); } catch (e) { if (ev.news) delete ev.news.post; } }
  function tick(api, db, t) { var ch = false; db.evenings.forEach(function (ev) { var r = ev.news && ev.news.post; if (r && r.state === 'scheduled' && Date.parse(r.publishAt) <= t) { if (ev.status === 'played') goLive(api, r, 'auto'); else { r.state = 'approved'; delete r.publishAt; log(r, api, 'blocked', 'הערב נפתח מחדש'); } ch = true; } }); return ch; }

  function act(api, db, ev, body) {
    var type = body.type, a = String(body.action || ''); if (!TYPES[type]) throw E(400, 'סוג כתבה לא מוכר');
    if (a === 'generate') return generate(api, db, ev, type, { level: body.level });
    var r = ev.news && ev.news[type]; if (!r) throw E(404, 'הכתבה עוד לא נכתבה');
    if (a === 'edit') {
      var ch = body.blocks || {}, ids = Object.keys(ch); if (!ids.length) throw E(400, 'אין שינויים לשמירה');
      ids.forEach(function (id) { if (!r.blocks.some(function (b) { return b.id === id; })) throw E(400, 'משפט לא קיים בכתבה'); if (typeof ch[id] !== 'string' || ch[id].length > 1200) throw E(400, 'משפט ארוך מדי'); });
      var empty = r.blocks.filter(function (b) { return b.pid && ch[b.id] != null && !ch[b.id].trim(); })[0]; if (empty) throw E(400, 'לכל משתתף חייב להיות משפט. אפשר לנסח אותו מחדש, אבל לא להשאיר ריק');
      remember(r); r.blocks = r.blocks.map(function (b) { return ch[b.id] != null && ch[b.id].trim() !== b.text ? Object.assign({}, b, { text: ch[b.id].replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim(), edited: true }) : b; });
      r.version++; r.updatedAt = api.now(); toDraft(r); log(r, api, 'edited', ids.length); return r;
    }
    if (a === 'reroll') { // ניסוח אחר למשפט אחד בלבד
      var cur = r.blocks.filter(function (b) { return b.id === body.block; })[0]; if (!cur) throw E(400, 'משפט לא קיים בכתבה'); if (cur.s !== 'hum') throw E(400, 'משפט מקצועי נכתב לפי הנתונים. אפשר לערוך אותו ידנית');
      for (var i = 0; i < 12; i++) {
        var x = compose(api, db, ev, type, r.level, r.id + '|' + r.version + '|' + i + '|' + cur.id, usage(db, ev, type)), nb = x.blocks.filter(function (b) { return b.id === cur.id; })[0]; if (!nb || nb.text === cur.text) continue;
        remember(r); r.blocks = r.blocks.map(function (b) { return b.id === cur.id ? nb : b; }); see(r, x.picks.filter(function (p) { return cur.pid ? p.indexOf(cur.pid + ':') === 0 : p.indexOf('*:') === 0; }));
        r.version++; r.updatedAt = api.now(); toDraft(r); log(r, api, 'reroll', cur.id); return r;
      }
      throw E(409, 'אין כרגע ניסוח אחר למשפט הזה');
    }
    if (a === 'back') { var p = (r.prev || []).pop(); if (!p) throw E(409, 'אין גרסה קודמת'); r.blocks = p.blocks; r.level = p.level; r.picks = p.picks; r.claims = p.claims; r.version++; r.updatedAt = api.now(); toDraft(r); log(r, api, 'back', p.version); return r; }
    if (a === 'approve') {
      if (r.state !== 'draft') throw E(409, 'הכתבה כבר אושרה');
      if (r.lineupKey !== api.lineupKey(ev)) throw E(409, 'ההרכב השתנה מאז שהכתבה נכתבה. יש ליצור גרסה חדשה');
      r.state = 'approved'; r.approvedAt = api.now(); r.approvedBy = 'admin'; log(r, api, 'approved'); return r;
    }
    if (a === 'unapprove') { if (r.state !== 'approved' && r.state !== 'scheduled') throw E(409, 'הכתבה אינה מאושרת'); toDraft(r); log(r, api, 'unapproved'); return r; }
    if (a === 'schedule') {
      if (type === 'pre') throw E(400, 'כתבת טרום־משחק נחשפת יחד עם ההרכבים, במועד שנקבע להם'); if (r.state !== 'approved' && r.state !== 'scheduled') throw E(409, 'יש לאשר את הכתבה לפני קביעת מועד');
      var ms = api.ilToUtc(body.date, body.time); if (ms == null) throw E(400, 'תאריך או שעה לא תקינים'); if (ms <= api.nowMs() + 30000) throw E(400, 'מועד הפרסום חייב להיות בעתיד');
      r.publishAt = new Date(ms).toISOString(); r.state = 'scheduled'; log(r, api, 'scheduled', r.publishAt); return r;
    }
    if (a === 'publish') {
      if (r.state !== 'approved' && r.state !== 'scheduled') throw E(409, 'יש לאשר את הכתבה לפני הפרסום');
      if (type === 'pre' && ev.pub && ev.pub.state !== 'published') throw E(409, 'הכתבה נחשפת יחד עם ההרכבים. קודם יש לפרסם אותם');
      if (type === 'post' && ev.status !== 'played') throw E(409, 'הערב עוד לא הסתיים'); if (r.lineupKey !== api.lineupKey(ev)) throw E(409, 'ההרכב השתנה מאז שהכתבה נכתבה. יש ליצור גרסה חדשה');
      goLive(api, r, 'admin'); return r;
    }
    if (a === 'hide') { if (!r.live) throw E(409, 'הכתבה אינה מפורסמת'); delete r.live; toDraft(r); log(r, api, 'hidden'); return r; }
    throw E(400, 'פעולה לא מוכרת');
  }

  function titleOf(blocks) { var t = blocks.filter(function (b) { return b.id === 'title'; })[0]; return t ? t.text : ''; }
  // מה שיוצא מהשרת. שחקן מקבל רק את הנוסח המפורסם, ורק כשההרכבים גלויים. full=false: כותרת בלבד (ארכיון)
  function view(api, ev, admin, full) {
    var out = {}, hidden = !!(ev.pub && ev.pub.state !== 'published');
    ['pre', 'post'].forEach(function (t) {
      var r = ev.news && ev.news[t]; if (!r) return; var L = r.live, strip = function (b) { var o = {}; ['id', 'k', 's', 'text', 'team', 'color', 'pid', 'group'].forEach(function (k) { if (b[k] != null) o[k] = b[k]; }); return o; };
      var live = L && !hidden ? { type: t, title: titleOf(L.blocks), version: L.version, publishedAt: L.publishedAt, updatedAt: L.updatedAt } : null; if (live && full) live.blocks = L.blocks.map(strip);
      if (!admin) { if (live) out[t] = live; return; }
      out[t] = { type: t, id: r.id, title: titleOf(r.blocks), version: r.version, drawVersion: r.drawVersion, level: r.level, state: r.state, createdAt: r.createdAt, updatedAt: r.updatedAt, approvedAt: r.approvedAt || null, publishAt: r.publishAt || null, publishedAt: r.publishedAt || null, isLive: !!live, liveVersion: L ? L.version : null, canBack: (r.prev || []).length, stale: r.lineupKey !== api.lineupKey(ev) || r.dataKey !== dataKey(api, ev, t) };
      if (full) { out[t].blocks = r.blocks; out[t].power = r.power; out[t].history = r.history.slice(-12); }
    });
    return Object.keys(out).length ? out : undefined;
  }
  // אילו משפטים כבר נכתבו על כל שחקן, מהחדש לישן (מנהל בלבד)
  function linesOf(db, pid) {
    var l = []; db.evenings.slice().sort(byDate).forEach(function (e) { ['post', 'pre'].forEach(function (t) { var r = e.news && e.news[t], b = r && (r.live || r).blocks.filter(function (x) { return x.pid === pid; })[0]; if (b) l.push({ date: e.date, type: t, text: b.text, live: !!r.live }); }); });
    return l.slice(0, 10);
  }
  var api = { act: act, generate: generate, onLineupPublished: onLineupPublished, onLineupHidden: onLineupHidden, onDraw: onDraw, onSubstitute: onSubstitute, onPlayed: onPlayed, tick: tick, view: view, linesOf: linesOf, levels: levels };
  if (node) module.exports = api; else root.News = api;
})(typeof window !== 'undefined' ? window : {});
