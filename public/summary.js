/* קובץ שנוצר אוטומטית מ-src/domain/summary/summary.js באמצעות scripts/build.js. אין לערוך כאן. */
/* PostMatchSummary: סיכום ערב, מקצועי והומוריסטי. נתונים שנרשמו בלבד. בלי AI חיצוני ובלי דירוגים פנימיים.
   מחזיר גושי טקסט עם מזהה קבוע (article), כדי שאפשר יהיה לערוך ולהחליף כל משפט. professional ו-humor מחזירים טקסט מלא. */
(function (root) {
  'use strict';
  var Core = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : window.Core;
  var node = typeof module !== 'undefined' && module.exports, H = node ? require('./humor.js') : root.HumorEngine, T = node ? require('./templates.js') : root.TemplateLibrary, Share = node ? require('./share.js') : root.ShareFormatter;
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function fdate(d) { var p = d.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
  function dname(d) { return DAYS[new Date(d + 'T12:00:00').getDay()]; }
  var gt = H.gt, at = H.at, wt = H.wt;
  function names(list) { return list.length < 2 ? (list[0] || '') : list.slice(0, -1).join(', ') + ' ו' + list[list.length - 1]; }
  var fill = H.fill;
  function dotOf(color) { var c = Core.COLORS.filter(function (x) { return x.name === color; })[0]; return c ? c.dot : '•'; }

  function pn(S, id) { var p = S.players.filter(function (x) { return x.id === id; })[0]; return p ? p.name : '?'; }
  function traitsOf(S, id) { var p = S.players.filter(function (x) { return x.id === id; })[0]; return H.traitsOf(p, (S.official || {})[id]); }
  function playedEvs(S) { return S.evenings.filter(function (e) { return e.status === 'played' && e.teams.length; }); }
  function statsFor(S, evs) { return Core.computeStats({ players: S.players, evenings: evs, official: S.official || {}, ratingHistory: S.ratingHistory || [] }); }
  function rows(ev) {
    var out = []; ev.teams.forEach(function (t, ti) { t.pids.forEach(function (id) { var s = (ev.stats || {})[id] || {}; out.push({ id: id, team: t.color, ti: ti, g: s.goals || 0, a: s.assists || 0 }); }); });
    return out;
  }
  function topOf(arr, key) { var mx = 0; arr.forEach(function (x) { if (x[key] > mx) mx = x[key]; }); return mx > 0 ? { n: mx, list: arr.filter(function (x) { return x[key] === mx; }) } : null; }
  function teamGoals(ev, t) { return t.pids.reduce(function (s, id) { return s + (((ev.stats || {})[id] || {}).goals || 0); }, 0); }
  function mvpOf(ev) {
    var c = ev.mvp ? Core.tally(ev.mvp) : (ev.mvpCounts || {}), ids = Object.keys(c), mx = Math.max.apply(0, ids.map(function (i) { return c[i]; }).concat([0]));
    return mx ? { n: mx, ids: ids.filter(function (i) { return c[i] === mx; }) } : null;
  }
  function awardsOf(ev, ctx) { var a = (ctx && ctx.awards) || ev.awards; return a && a.awards && a.awards.mvp ? a : null; }
  function awWin(AW, k) { var a = AW.awards[k]; return !a || a.none ? [] : k === 'mvp' && a.manual ? [a.manual.pid] : (a.winners || []); }
  function leaders(st, key) { var arr = Object.keys(st.players).map(function (k) { return st.players[k]; }); var mx = 0; arr.forEach(function (x) { if (x[key] > mx) mx = x[key]; }); return mx > 0 ? { n: mx, ids: arr.filter(function (x) { return x[key] === mx; }).map(function (x) { return x.pid; }) } : null; }

  // הקשר עונתי: מה השתנה בגלל הערב הזה (רק ממה שתועד)
  function season(S, ev) {
    var all = playedEvs(S).filter(function (e) { return e.season === ev.season; }), upTo = all.filter(function (e) { return e.date <= ev.date && e.id !== ev.id; }), prev = all.filter(function (e) { return e.date < ev.date && e.id !== ev.id; });
    upTo.push(Object.assign({}, ev, { status: 'played' })); // הערב הנוכחי נספר גם אם עוד לא נסגר
    var after = statsFor(S, upTo), before = prev.length ? statsFor(S, prev) : null;
    var evGoals = function (e) { return e.teams.reduce(function (s, t) { return s + teamGoals(e, t); }, 0); };
    return { prev: prev, after: after, before: before, evGoals: evGoals(ev), prevGoals: prev.map(evGoals), prevWins: prev.map(function (e) { return e.teams.reduce(function (s, t) { return s + (t.wins || 0); }, 0); }) };
  }
  function records(S, ev, sea) {
    var out = [], rs = rows(ev);
    if (!sea.prev.length) { out.push(S.evenings.some(function (e) { return e.season && e.season !== ev.season && e.date < ev.date; }) ? 'זה הערב הראשון בעונה, ולכן כל שיא הוא שיא עונה.' : 'זה הערב הראשון בספרים, ולכן כל שיא הוא שיא עונה.'); return out; }
    var mx = Math.max.apply(0, sea.prevGoals);
    if (sea.evGoals > mx) out.push('שיא עונה: ' + gt(sea.evGoals) + ' בערב אחד (השיא הקודם: ' + mx + ').');
    rs.forEach(function (r) {
      var bp = sea.before && sea.before.players[r.id], best = bp ? Math.max.apply(0, bp.history.map(function (h) { return h.g; }).concat([0])) : 0;
      if (bp && bp.nights >= 1 && r.g >= 2 && r.g > best) out.push('שיא אישי ל' + pn(S, r.id) + ': ' + gt(r.g) + ' בערב (קודם: ' + best + ').');
      var ap = sea.after.players[r.id], bg = bp ? bp.goals : 0;
      [5, 10, 15, 20].forEach(function (T) { if (bg < T && ap.goals >= T) out.push(pn(S, r.id) + ' חצה את רף ה-' + T + ' שערים העונה (סה״כ ' + ap.goals + ').'); });
    });
    return out;
  }

  /* ---------- סיכום מקצועי ---------- */
  function proBlocks(S, ev, ctx) {
    var rs = rows(ev), sea = season(S, ev), B = [], n = 0, add = function (group, text, id) { B.push({ id: id || 'r' + (n++), k: 'line', s: 'pro', group: group, text: text }); };
    B.push({ id: 'ptitle', k: 'title', s: 'pro', text: 'סיכום ערב ' + dname(ev.date) + ' ' + fdate(ev.date) });
    ev.teams.slice().sort(function (a, b) { return (b.wins || 0) - (a.wins || 0); }).forEach(function (t) { add('טבלת ניצחונות', dotOf(t.color) + ' ' + t.color + ': ' + wt(t.wins || 0) + (t.losses != null && t.draws != null ? ', ' + t.losses + ' הפסדים, ' + t.draws + ' תיקו' : '') + ', ' + gt(teamGoals(ev, t)) + ' לזכותם'); });
    (ev.matches || []).forEach(function (m) { if (m.ga != null) add('תוצאות המשחקים', ev.teams[m.a].color + ' מול ' + ev.teams[m.b].color + ': ' + m.ga + ' מול ' + m.gb); });
    var tg = topOf(rs, 'g'), ta = topOf(rs, 'a'), mv = mvpOf(ev), G = 'תמונת הערב';
    add(G, '⚽ שערים בערב: ' + rs.reduce(function (s, r) { return s + r.g; }, 0) + ' | 🅰️ בישולים: ' + rs.reduce(function (s, r) { return s + r.a; }, 0));
    add(G, '👑 מלכי השערים: ' + (tg ? names(tg.list.map(function (x) { return pn(S, x.id); })) + ' (' + tg.n + ')' : 'לא נרשמו שערים'));
    add(G, '🎯 מלכי הבישולים: ' + (!ta ? 'לא נרשמו בישולים' : (ta.n <= 1 && ta.list.length > 3) ? 'אין מוביל, ' + ta.list.length + ' שחקנים עם בישול אחד' : names(ta.list.map(function (x) { return pn(S, x.id); })) + ' (' + ta.n + ')'));
    var AW = awardsOf(ev, ctx);
    if (!AW) add(G, '⭐ מוביל ההצבעות: ' + (mv ? names(mv.ids.map(function (i) { return pn(S, i); })) + ' (' + mv.n + ' קולות)' : 'טרם נבחר'));
    else { // מצטייני המחזור: זוכים בלבד. בלי ציונים, דירוגים, הערכות מנהל או נימוקים פנימיים
      var M = 'מצטייני המחזור', mw = awWin(AW, 'mvp'), fin = AW.status === 'final';
      add(M, '🏆 שחקן המחזור' + (fin ? '' : ' (ראשוני, ההצבעות פתוחות)') + ': ' + (mw.length ? names(mw.map(function (i) { return pn(S, i); })) + (AW.awards.mvp.manual ? ' (בחירת מנהל)' : mw.length > 1 ? ' (זכייה משותפת)' : '') : 'לא נבחר: אין מספיק נתונים'));
      [['defense', '🛡️'], ['teamPlayer', '🤝'], ['improver', '📈'], ['surprise', '✨']].forEach(function (x) { var w = awWin(AW, x[0]); if (w.length) add(M, x[1] + ' ' + AW.awards[x[0]].title + ': ' + names(w.map(function (i) { return pn(S, i); }))); });
      var du = AW.awards.duo; if (du && du.pairs && du.pairs.length) add(M, '👥 ' + du.title + ': ' + du.pairs.map(function (p) { return pn(S, p[0]) + ' ו' + pn(S, p[1]); }).join(' · '));
      var tm = AW.awards.team; if (tm && !tm.none && tm.colors && tm.colors.length) add(M, '🏅 ' + tm.title + ': ' + names(tm.colors));
    }
    var A = 'הישגים אישיים';
    rs.filter(function (x) { return x.g || x.a; }).sort(function (a, b) { return b.g - a.g || b.a - a.a; }).forEach(function (x) { add(A, pn(S, x.id) + ': ' + H.stat(x.g, x.a) + (x.g >= 3 ? ', שלושה שערים או יותר בערב אחד' : '')); });
    ev.teams.forEach(function (t) { add('מי שיחק', t.color + ': ' + names(t.pids.map(function (i) { return pn(S, i); }))); }); // כל משתתף מופיע, גם בלי שער או בישול
    records(S, ev, sea).forEach(function (x) { add('שיאים', x); });
    (ctx.pairs || []).filter(function (q) { return ev.teams.some(function (t) { return t.pids.indexOf(q.a) >= 0 && t.pids.indexOf(q.b) >= 0; }); }).slice(0, 2).forEach(function (q) { add('שילובים שנמדדו', pn(S, q.a) + ' ו' + pn(S, q.b) + ': ' + q.nights + ' ערבים משותפים, והקבוצות שלהם הצליחו מעל הצפוי.'); });
    var cmp;
    if (sea.prev.length) {
      var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
      cmp = sea.evGoals + ' שערים הערב לעומת ' + (sea.prev.length === 1 ? sea.prevGoals[0] + ' בערב הקודם.' : 'ממוצע ' + avg(sea.prevGoals).toFixed(1) + ' ב-' + sea.prev.length + ' ערבים קודמים.');
    } else cmp = 'זה הערב הראשון, ועדיין אין עם מה להשוות.';
    add('השוואה לערבים קודמים', cmp);
    var wl = leaders(sea.after, 'wins'); if (wl) add('השוואה לערבים קודמים', 'מובילים בטבלת הניצחונות המצטברת: ' + names(wl.ids.map(function (i) { return pn(S, i); })) + ' (' + wl.n + ')');
    if (ev.teams.some(function (t) { return t.losses == null; })) add('הערה', 'הפסדים ותיקו לא נמדדו בערב זה.');
    return B;
  }
  function professional(S, evId, ctx) { ctx = ctx || {}; return Share.whatsapp({ type: 'post', blocks: proBlocks(S, evOf(S, evId), ctx) }, 'pro', null, ctx.baseUrl || ''); }
  function evOf(S, id) { return S.evenings.filter(function (e) { return e.id === id; })[0]; }

  /* ---------- מאגר תבניות הומוריסטיות (חבריות, בלי עולם המשפט, בלי השפלה) ---------- */
  var P = {
    hat: ['{n} ({nick}) כבש {gt} בערב אחד. השוער ביקש מעבר קבוצה.', '{gt} של {n}. הרשת עדיין מתאוששת.', '{n} הפך את השער לדלת מסתובבת: {gt} בערב אחד.', '{n} כבש {gt} והכריז שזה היה ערב רגוע.'],
    goal: ['{n} כבש {gt}, ו{nick} יכול לישון בשקט.', '{n} רשם {gt} ויצא עם חיוך של מי שיודע מה עשה.', '{n}: {gt}. אין לו סיבה לעצור, והוא לא מתכוון.', '{n} הגיע, ראה, כבש ({gt}).', '{n} הכניס {gt} והפך את הכדור לחבר טוב.'],
    assist: ['{n} ({nick}) בישל {at}. שחקן שחושב קודם על האחרים.', '{n} חילק {at} ולא ביקש קרדיט. כמעט.', '{n} הגיש {at} על מגש. בלי תוספות.', '{at} של {n}: סימן שגם מי שלא כובש יודע לשמח.'],
    both: ['{n} כבש {gt} ובישל {at}. שחקן שלא משאיר עבודה לאחרים.', '{n}: {stat}. הערב הזה היה על שמו.', '{n} עשה הכול: כבש, בישל, והשאיר מעט לשאר.'],
    none: ['{n} שיחק, התאמץ, והטבלה פשוט לא עקבה אחריו. קורה.', '{n} לא נכנס לדף התוצאות, אבל נכנס לתמונה הקבוצתית.', '{n} שמר על האווירה. אין סטטיסטיקה לזה, אבל כולם הרגישו.', '{n} ({nick}) סיים בלי שערים ובלי בישולים, ועם הרבה כבוד עצמי.', '{n} היה הערב בתפקיד שחקן הרוח. הסטטיסטיקה תתעדכן בשבוע הבא.']
  };
  var NICK = { hat: ['הקנון', 'מכונת השערים', 'הפגז'], goal: ['הצלף', 'הקלע', 'המסיים'], assist: ['הבישלן', 'הנדבן', 'השף'], both: ['השלם', 'הכול-באחד'], none: ['הקפטן הרוחני', 'האווירה', 'המתנדב'], def: ['החומה', 'המנעול'], run: ['המנוע', 'הצ׳יטה'] };
  var HEAD = {
    tie: ['שוויון בצמרת: ה{A} וה{B} עם {w} לכל קבוצה', 'הצמרת מתפצלת: ה{A} וה{B} חולקים את הכתר ({w})', 'אין מנצחת אחת: ה{A} וה{B} סגרו ערב צמוד'],
    win: ['ה{A} שולטים: {w} ושקט מוחלט בצד השני', 'ה{A} לוקחים את הערב עם {w}', 'ערב של ה{A}: {w} על המגרש'],
    star: ['{S} בוער: {g} והעיר מדברת', '{S} על הכותרות עם {g}', 'האיש של הערב: {S}, {g} ועוד חיוך'],
    plain: ['הערב נגמר, הכדורים נחו, והסיפורים רק מתחילים', 'ערב כדורגל שכונתי: כולם רצו, כולם חזרו הביתה']
  };
  var TEAMW = ['{c}: {w}{gp}. הקבוצה שמחה, האחרות לומדות לחיות עם זה.', '{c} לקחו את הערב עם {w}{gp}.', '{c} סיימו עם {w}{gp}. מי שאמר שזה מזל, מוזמן לנסות שוב בשבוע הבא.'];
  var TEAMTIE = ['{c}: {w}{gp}. חולקים את הצמרת, ואף אחד לא מוכן להתחלק בקרדיט.', '{c} סיימו עם {w}{gp}. למעלה, אבל לא לבד.', '{c}: {w}{gp}. צמרת צפופה, נא לא לדחוף.']; // שוויון בצמרת: אף קבוצה לא "לקחה את הערב"
  var TEAMM = ['{c}: {w}{gp}. אמצע הטבלה, אבל עם הרבה אופי.', '{c} סיימו עם {w}{gp}. טוב מאוד, ועוד יש מקום לשפר.', '{c}: {w}{gp}. עוד קצת והיו לוקחים גם את הכתר.'];
  var TEAML = ['{c}: {w}{gp}. לפעמים העיקר ההשתתפות, ולפעמים העיקר הנשימה.', '{c} סיימו עם {w}{gp}. יש לאן להתקדם, ויש מי שיגיד שזה אופטימי.', '{c}: {w}{gp}. הם רק התחממו, ככה לפחות מספרים.'];
  var CLOSE = ['נתראה בשבוע הבא. תביאו נעליים, נשימה ואת התירוצים הטובים שלכם.', 'עד הערב הבא: מתיחות, מים וחיוך. הכדור יחכה.', 'שבוע טוב לכולם. מי שרוצה כתר, שיתחיל להתאמן מהבוקר.', 'הערב הסתיים, אבל החשבונות בין החברים נשארים פתוחים. נתראה.', 'תנוחו, תאכלו, ותבואו עם כוח. הכדור כבר מתגעגע.'];

  function nickFor(rd, cls, tr) {
    if (tr.nick) return tr.nick; var pool = NICK[cls]; // בלי כינוי שמור: כינוי חד־פעמי לפי מה שנרשם הערב
    if (cls === 'none') { if (tr.ids.indexOf('anchor') >= 0 || tr.ids.indexOf('defender') >= 0) pool = NICK.def; else if (tr.ids.indexOf('runs') >= 0) pool = NICK.run; }
    return pool[Math.floor(rd() * pool.length)];
  }
  function lv(list) { return list.map(function (t, i) { return [i % 3 === 0 ? 1 : 2, t]; }); }
  function playerLine(S, r, c) {
    var cls = r.g >= 3 ? 'hat' : (r.g > 0 && r.a > 0) ? 'both' : r.g > 0 ? 'goal' : r.a > 0 ? 'assist' : 'none', tr = traitsOf(S, r.id);
    var pk = H.pick(c, r.id, H.cands('P.' + cls, lv(P[cls]), 1).concat(H.postCands(tr.ids, r.g, r.a)));
    return fill(pk.t, { n: pn(S, r.id), nick: nickFor(c.rd, cls, tr), gt: gt(r.g), at: at(r.a), stat: H.stat(r.g, r.a) });
  }
  // תחזית מול מציאות: claims מכתבת טרום־המשחק שפורסמה לאותו הרכב. משווים רק למה שנרשם
  function versus(S, ev, claims, c) {
    var out = [], rs = rows(ev), tot = ev.teams.reduce(function (s, t) { return s + (t.wins || 0); }, 0); if (!claims) return out;
    var say = function (key, v) { var p = H.pick(c, '*', H.cands('VS.' + key, T.VERSUS[key].map(function (t) { return [1, t]; }))); out.push(fill(p.t, v)); };
    var sc = claims.teams.map(function (t) { return rs.filter(function (r) { return r.id === t.scorer; })[0]; }).filter(Boolean), hit = sc.filter(function (r) { return r.g > 0; }).sort(function (a, b) { return b.g - a.g; })[0], miss = sc.filter(function (r) { return !r.g; })[0];
    if (hit) say('scorerYes', { n: pn(S, hit.id), gt: gt(hit.g) });
    if (miss && rs.some(function (r) { return r.g > 0; })) say('scorerNo', { n: pn(S, miss.id) }); // רק בערב שבו נרשמו כובשים
    if (tot > 0) {
      var ws = ev.teams.slice().sort(function (a, b) { return (b.wins || 0) - (a.wins || 0); }), top = ws[0], v = { c: top.color, wt: wt(top.wins || 0), f: claims.fav }, close = (top.wins || 0) - (ws[ws.length - 1].wins || 0) <= 1;
      if (claims.tight) { if (close || (top.wins || 0) > (ws[1].wins || 0)) say(close ? 'tightYes' : 'tightNo', v); }
      else if ((top.wins || 0) > (ws[1].wins || 0)) say(top.color === claims.fav ? 'favYes' : 'favNo', v);
    }
    claims.teams.forEach(function (q) {
      var t = ev.teams.filter(function (x) { return x.color === q.color; })[0]; if (!t || out.length >= 4) return; var g = teamGoals(ev, t), as = t.pids.reduce(function (s, i) { return s + (((ev.stats || {})[i] || {}).assists || 0); }, 0);
      if (q.strong[0] === 'passing' && as >= 2) say('passYes', { c: t.color, at: at(as) }); else if (q.strong[0] === 'attack' && g >= 3) say('attackYes', { c: t.color, gt: gt(g) });
    });
    return out;
  }
  function humBlocks(S, ev, ctx, seed, level, usage) {
    var c = H.ctx(seed, level, usage), rs = rows(ev), sea = season(S, ev), B = [], n = 0;
    var add = function (group, text, id, x) { B.push(Object.assign({ id: id || 'h' + (n++), k: 'line', s: 'hum', group: group, text: text }, x || {})); }, one = function (key, pool) { return H.pick(c, '*', H.cands('S.' + key, lv(pool))).t; };
    var ws = ev.teams.map(function (t) { return t.wins || 0; }), mxw = Math.max.apply(0, ws), mnw = Math.min.apply(0, ws), topT = ev.teams.filter(function (t) { return (t.wins || 0) === mxw; }), tg = topOf(rs, 'g'), head;
    if (mxw > 0 && topT.length === 2) head = fill(one('tie', HEAD.tie), { A: topT[0].color, B: topT[1].color, w: wt(mxw) });
    else if (mxw > 0 && topT.length === 1 && (!tg || c.rd() < 0.5)) head = fill(one('win', HEAD.win), { A: topT[0].color, w: wt(mxw) });
    else if (tg) head = fill(one('star', HEAD.star), { S: pn(S, tg.list[0].id), g: gt(tg.n) });
    else head = one('plain', HEAD.plain);
    B.push({ id: 'title', k: 'title', s: 'hum', text: head });
    add('הקבוצות', 'יום ' + dname(ev.date) + ', ' + fdate(ev.date), 'when'); B[B.length - 1].group = null;
    ev.teams.forEach(function (t, ti) {
      var w = t.wins || 0, key = w === mxw ? 'TEAMW' : w === mnw && ev.teams.length > 2 ? 'TEAML' : 'TEAMM', g = teamGoals(ev, t); if (w === mxw && ev.teams.filter(function (q) { return (q.wins || 0) === mxw; }).length > 1) key = 'TEAMTIE'; if (mxw === 0) key = 'TEAMM';
      add('הקבוצות', dotOf(t.color) + ' ' + fill(one(key, { TEAMW: TEAMW, TEAMTIE: TEAMTIE, TEAML: TEAML, TEAMM: TEAMM }[key]), { c: t.color, w: w ? wt(w) : 'בלי ניצחון רשום', gp: g > 0 ? ' (' + gt(g) + ')' : '' }), 't' + ti + 'hum', { color: t.color });
    });
    rs.forEach(function (r) { add('השחקנים', playerLine(S, r, c), 'p:' + r.id, { pid: r.id, color: r.team }); });
    var AW = awardsOf(ev, ctx);
    if (AW) { // משפט על שחקן המחזור, ועוד עד שני תארים. רק תארים שהוענקו בפועל
      var say = function (k, ids, id) { var p = H.pick(c, '*', H.cands('AWARD.' + k, T.AWARD[k])); if (p) add('המצטיינים', fill(p.t, { n: names(ids.map(function (i) { return pn(S, i); })) }), id); };
      var mw = awWin(AW, 'mvp'); if (mw.length) say(mw.length > 1 ? 'mvpJoint' : 'mvp', mw, 'aw-mvp');
      var rest = ['defense', 'improver', 'surprise', 'teamPlayer'].filter(function (k) { var w = awWin(AW, k); return w.length && w.length <= 2 && w.join() !== mw.join(); }), got = 0;
      while (rest.length && got < 2) { var k = rest.splice(Math.floor(c.rd() * rest.length), 1)[0]; say(k, awWin(AW, k), 'aw-' + k); got++; }
      var du = AW.awards.duo; if (du && du.pairs && du.pairs.length === 1 && got < 2) say('duo', du.pairs[0], 'aw-duo');
    }
    versus(S, ev, ctx.claims, c).forEach(function (x, i) { add('התחזית מול המגרש', x, 'v' + i); });
    // יריבויות ושיאים לאורך העונה (רק מה שתועד)
    var sl = [], two = ev.teams.slice().sort(function (a, b) { return (b.wins || 0) - (a.wins || 0); });
    if (two.length > 1 && mxw > 0) { var d = (two[0].wins || 0) - (two[1].wins || 0); sl.push(d === 0 ? 'שוויון בצמרת: ' + names(two.filter(function (t) { return (t.wins || 0) === mxw; }).map(function (t) { return t.color; })) + ' סיימו שווים. חשבון פתוח לשבוע הבא.' : d === 1 ? 'קרב צמוד: ' + two[0].color + ' עקפו את ' + two[1].color + ' בניצחון אחד בלבד.' : two[0].color + ' הרחיקו מהשאר: ' + wt(two[0].wins || 0) + ' מול ' + (two[1].wins || 0) + '.'); }
    var gl = leaders(sea.after, 'goals'), bl = sea.before ? leaders(sea.before, 'goals') : null;
    if (gl) { var same = bl && bl.ids.join() === gl.ids.join(); sl.push(gl.ids.length > 1 ? 'קרב צמוד על כתר השערים העונה: ' + names(gl.ids.map(function (i) { return pn(S, i); })) + ' חולקים ' + gl.n + '.' : bl && !same ? 'החלפת שלטון בצמרת השערים: ' + pn(S, gl.ids[0]) + ' (' + gl.n + ') מוביל עכשיו.' : pn(S, gl.ids[0]) + ' מוביל את טבלת השערים העונה עם ' + gl.n + '.'); }
    var al = leaders(sea.after, 'assists'); if (al && al.ids.length > 1) sl.push('גם בבישולים צמוד: ' + names(al.ids.map(function (i) { return pn(S, i); })) + ' חולקים ' + al.n + '.'); else if (al) sl.push(pn(S, al.ids[0]) + ' מוביל את הבישולים העונה עם ' + al.n + '.');
    records(S, ev, sea).forEach(function (x) { sl.push(x); });
    sl.slice(0, 5).forEach(function (x, i) { add('העונה והיריבויות', x, 's' + i); });
    var next = S.evenings.filter(function (e) { return e.status === 'upcoming' && e.date > ev.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
    B.push({ id: 'close', k: 'close', s: 'hum', text: (next ? 'המפגש הבא: יום ' + dname(next.date) + ' ' + fdate(next.date).slice(0, 5) + '. ' : '') + one('close', CLOSE) });
    return { blocks: B, picks: c.picks };
  }
  // כתבת סיכום שלמה. opts: { seed, level, usage, claims, pairs }
  function article(S, evId, opts) { var ev = evOf(S, evId), h = humBlocks(S, ev, opts, opts.seed, opts.level, opts.usage); return { blocks: h.blocks.concat(proBlocks(S, ev, opts)), picks: h.picks }; }
  // טקסט הומוריסטי לפי מספר גרסה: כל גרסה נמנעת מתבניות של הערב הקודם ושל הגרסאות שלפניה
  function humor(S, evId, variant, ctx) {
    ctx = ctx || {}; var ev = evOf(S, evId), usage = {}, k = 0, r, learn = function (x) { x.picks.forEach(function (p) { usage[p] = ++k; }); };
    var prev = playedEvs(S).filter(function (e) { return e.date < ev.date; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    if (prev) learn(humBlocks(S, prev, ctx, prev.id + '|0', ctx.level, {}));
    for (var v = 0; v <= (variant || 0); v++) { r = humBlocks(S, ev, ctx, ev.id + '|' + v, ctx.level, usage); learn(r); }
    return Share.whatsapp({ type: 'post', blocks: r.blocks }, 'hum', null, ctx.baseUrl || '');
  }
  function allTemplates() {
    var a = []; Object.keys(P).forEach(function (k) { a = a.concat(P[k]); }); a = a.concat(T.all().filter(function (x) { return x.id.indexOf('POST') === 0 || x.id.indexOf('VS') === 0; }).map(function (x) { return x.t; }));
    [HEAD.tie, HEAD.win, HEAD.star, HEAD.plain, TEAMW, TEAMTIE, TEAMM, TEAML, CLOSE].forEach(function (g) { a = a.concat(g); });
    Object.keys(NICK).forEach(function (k) { a = a.concat(NICK[k]); });
    return a;
  }
  var api = { article: article, professional: professional, humor: humor, allTemplates: allTemplates };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Summary = api;
})(typeof window !== 'undefined' ? window : {});
