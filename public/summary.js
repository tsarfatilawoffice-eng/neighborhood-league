/* קובץ שנוצר אוטומטית מ-src/domain/summary/summary.js באמצעות scripts/build.js. אין לערוך כאן. */
/* סיכום ערב: מקצועי והומוריסטי. מאגר תבניות + נתונים אמיתיים בלבד. בלי AI חיצוני ובלי דירוגים פנימיים. */
(function (root) {
  'use strict';
  var Core = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : window.Core;
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function fdate(d) { var p = d.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
  function dname(d) { return DAYS[new Date(d + 'T12:00:00').getDay()]; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = hash(String(seed)); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gt(g) { return g === 1 ? 'שער אחד' : g + ' שערים'; }
  function at(a) { return a === 1 ? 'בישול אחד' : a + ' בישולים'; }
  function names(list) { return list.length < 2 ? (list[0] || '') : list.slice(0, -1).join(', ') + ' ו' + list[list.length - 1]; }
  function fill(t, o) { return t.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function dotOf(color) { var c = Core.COLORS.filter(function (x) { return x.name === color; })[0]; return c ? c.dot : '•'; }

  function pn(S, id) { var p = S.players.filter(function (x) { return x.id === id; })[0]; return p ? p.name : '?'; }
  function traitsOf(S, id) { var p = S.players.filter(function (x) { return x.id === id; })[0]; return (p && p.traits) || ''; }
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
  function professional(S, evId, ctx) {
    var ev = S.evenings.filter(function (e) { return e.id === evId; })[0]; ctx = ctx || {};
    var rs = rows(ev), sea = season(S, ev), h = '🏆 סיכום ערב ' + dname(ev.date) + ' ' + fdate(ev.date) + '\n\nטבלת ניצחונות:\n';
    ev.teams.slice().sort(function (a, b) { return (b.wins || 0) - (a.wins || 0); }).forEach(function (t) { h += dotOf(t.color) + ' ' + t.color + ': ' + (t.wins || 0) + ' ניצחונות, ' + gt(teamGoals(ev, t)) + ' לזכותם\n'; });
    var tg = topOf(rs, 'g'), ta = topOf(rs, 'a');
    h += '\n⚽ שערים בערב: ' + rs.reduce(function (s, r) { return s + r.g; }, 0) + ' | 🅰️ בישולים: ' + rs.reduce(function (s, r) { return s + r.a; }, 0);
    h += '\n👑 מלכי השערים: ' + (tg ? names(tg.list.map(function (x) { return pn(S, x.id); })) + ' (' + tg.n + ')' : 'לא נרשמו שערים');
    h += '\n🎯 מלכי הבישולים: ' + (ta ? names(ta.list.map(function (x) { return pn(S, x.id); })) + ' (' + ta.n + ')' : 'לא נרשמו בישולים');
    var mv = mvpOf(ev); h += '\n⭐ שחקן מצטיין: ' + (mv ? names(mv.ids.map(function (i) { return pn(S, i); })) + ' (' + mv.n + ' קולות)' : 'טרם נבחר');
    var pers = rs.filter(function (x) { return x.g || x.a; }).sort(function (a, b) { return b.g - a.g || b.a - a.a; });
    var ach = pers.map(function (x) { return '• ' + pn(S, x.id) + ': ' + (x.g ? gt(x.g) : '') + (x.g && x.a ? ', ' : '') + (x.a ? at(x.a) : ''); });
    rs.forEach(function (r) { if (r.g >= 3) ach.push('• הטריק: ' + pn(S, r.id) + ' עם ' + gt(r.g)); if (r.g >= 1 && r.a >= 1) ach.push('• ' + pn(S, r.id) + ' גם כבש וגם בישל'); });
    if (ach.length) h += '\n\nהישגים אישיים:\n' + ach.join('\n');
    var rec = records(S, ev, sea); if (rec.length) h += '\n\nשיאים:\n' + rec.map(function (x) { return '• ' + x; }).join('\n');
    h += '\n\nהשוואה לערבים קודמים: ';
    if (sea.prev.length) {
      var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
      h += sea.evGoals + ' שערים הערב לעומת ממוצע ' + avg(sea.prevGoals).toFixed(1) + ' ב-' + sea.prev.length + ' ערבים קודמים.';
    } else h += 'זה הערב הראשון, ועדיין אין עם מה להשוות.';
    var wl = leaders(sea.after, 'wins'); if (wl) h += '\nמובילים בטבלת הניצחונות המצטברת: ' + names(wl.ids.map(function (i) { return pn(S, i); })) + ' (' + wl.n + ')';
    if (ev.teams.some(function (t) { return t.losses == null; })) h += '\n\nהערה: הפסדים ותיקו לא נמדדו בערב זה.';
    return h + '\n\nהליגה: ' + (ctx.baseUrl || '');
  }

  /* ---------- מאגר תבניות הומוריסטיות (חבריות, בלי עולם המשפט, בלי השפלה) ---------- */
  var P = {
    hat: ['{n} ({nick}) כבש {gt} בערב אחד. השוער ביקש מעבר קבוצה.', '{gt} של {n}. הרשת עדיין מתאוששת.', '{n} הפך את השער לדלת מסתובבת: {gt} בערב אחד.', '{n} כבש {gt} והכריז שזה היה ערב רגוע.'],
    goal: ['{n} כבש {gt}, ו{nick} יכול לישון בשקט.', '{n} רשם {gt} ויצא עם חיוך של מי שיודע מה עשה.', '{n}: {gt}. אין לו סיבה לעצור, והוא לא מתכוון.', '{n} הגיע, ראה, כבש ({gt}).', '{n} הכניס {gt} והפך את הכדור לחבר טוב.'],
    assist: ['{n} ({nick}) בישל {at}. שחקן שחושב קודם על האחרים.', '{n} חילק {at} ולא ביקש קרדיט. כמעט.', '{n} הגיש {at} על מגש. בלי תוספות.', '{at} של {n}: סימן שגם מי שלא כובש יודע לשמח.'],
    both: ['{n} כבש {gt} ובישל {at}. שחקן שלא משאיר עבודה לאחרים.', '{n}: {stat}. הערב הזה היה על שמו.', '{n} עשה הכול: כבש, בישל, והשאיר מעט לשאר.'],
    none: ['{n} שיחק, התאמץ, והטבלה פשוט לא עקבה אחריו. קורה.', '{n} לא נכנס לדף התוצאות, אבל נכנס לתמונה הקבוצתית.', '{n} שמר על האווירה. אין סטטיסטיקה לזה, אבל כולם הרגישו.', '{n} ({nick}) סיים בלי שערים ובלי בישולים, ועם הרבה כבוד עצמי.', '{n} היה הערב בתפקיד שחקן הרוח. הסטטיסטיקה תתעדכן בשבוע הבא.']
  };
  // תבניות מאפיין: [מזהה, תנאי(trait, g, a), טקסט]
  var T = [
    ['miss0', 'להחטיא', function (g) { return g === 0; }, '{n} ידוע כמי שמרבה להחטיא, והערב הנתונים לא סתרו את השמועה.'],
    ['miss1', 'להחטיא', function (g) { return g > 0; }, '{n} כבש {gt} ובכך סתר את השמועה שהוא מרבה להחטיא. לפחות הערב.'],
    ['run1', 'רץ הרבה', function (g, a) { return g + a > 0; }, '{n} רץ הרבה, כמו תמיד, והפעם זה גם הניב {stat}.'],
    ['run0', 'רץ הרבה', function (g, a) { return g + a === 0; }, '{n} רץ הרבה, כמו תמיד. השערים יחכו לו בשבוע הבא.'],
    ['lowrun', 'רץ מעט', function (g, a) { return g + a > 0; }, '{n} חסך באנרגיה וסיים עם {stat}. יעילות מושלמת.'],
    ['hold1', 'להחזיק בכדור', function (g, a) { return a > 0; }, '{n} נוטה להחזיק בכדור, אבל הערב שחרר מספיק כדי לרשום {at}.'],
    ['hold0', 'להחזיק בכדור', function (g, a) { return a === 0; }, '{n} ידוע כמי שאוהב להחזיק בכדור. הכדור מבקש רשות לחזור הביתה.'],
    ['rel1', 'מתקשה לשחרר', function (g, a) { return a > 0; }, '{n} הצליח לשחרר בזמן ורשם {at}. אירוע היסטורי.'],
    ['rel0', 'מתקשה לשחרר', function (g, a) { return a === 0; }, '{n} מתקשה לשחרר כדור בזמן, והכדור כבר התרגל.'],
    ['def0', 'הגנ', function (g, a) { return g + a === 0; }, '{n} הוא שחקן הגנתי: ערב כזה לא נמדד בשערים, ובכל זאת כולם יודעים שהוא היה שם.'],
    ['def1', 'הגנ', function (g, a) { return g + a > 0; }, '{n} הוא שחקן הגנתי שהחליט לרשום גם {stat}. מפתיע ומרענן.'],
    ['back1', 'מתקשה לחזור להגנה', function (g) { return g > 0; }, '{n} כבש, ולכן ההגנה סולחת לו שלא חזר.'],
    ['back0', 'מתקשה לחזור להגנה', function (g) { return g === 0; }, '{n} מתקשה לחזור להגנה, והערב גם החזית לא תיעדה אותו. מחכים לו בחזרה.'],
    ['lowfit', 'כושר מוגבל', function () { return true; }, '{n} לא ידוע בכושר כצד החזק, אבל הגיע ושיחק. כל הכבוד על הנשימה.'],
    ['pass1', 'מסירות', function (g, a) { return a > 0; }, '{n} ידוע במסירות טובות, והערב קיבל על זה {at} בטבלה.'],
    ['tech1', 'טכני', function (g, a) { return g + a > 0; }, '{n} ידוע כשחקן טכני, והערב זה הופיע גם בטבלה: {stat}.'],
    ['fit0', 'כושר גבוה', function (g, a) { return g + a === 0; }, '{n} בכושר גבוה, אבל השערים לא ביקשו להכיר אותו הערב.']
  ];
  var NICK = { hat: ['הקנון', 'מכונת השערים', 'הפגז'], goal: ['הצלף', 'הקלע', 'המסיים'], assist: ['הבישלן', 'הנדבן', 'השף'], both: ['השלם', 'הכול-באחד'], none: ['הקפטן הרוחני', 'האווירה', 'המתנדב'], def: ['החומה', 'המנעול'], run: ['המנוע', 'הצ׳יטה'] };
  var HEAD = {
    tie: ['שוויון בצמרת: {A} ו{B} עם {w} ניצחונות כל אחת', 'צמרת מתפצלת: {A} ו{B} חולקות את הכתר ({w} ניצחונות)', 'אין מנצחת אחת: {A} ו{B} סגרו ערב צמוד'],
    win: ['{A} שולטות: {w} ניצחונות ושקט מוחלט בצד השני', '{A} לוקחות את הערב עם {w} ניצחונות', 'יום של {A}: {w} ניצחונות על המגרש'],
    star: ['{S} בוער: {g} והעיר מדברת', '{S} על הכותרות עם {g}', 'כוכב הערב: {S}, {g} ועוד חיוך'],
    plain: ['הערב נגמר, הכדורים נחו, והסיפורים רק מתחילים', 'ערב כדורגל שכונתי: כולם רצו, כולם חזרו הביתה']
  };
  var TEAMW = ['{c}: {w} ניצחונות{gp}. הקבוצה שמחה, האחרות לומדות לחיות עם זה.', '{c} לקחו את הערב עם {w} ניצחונות{gp}.', '{c} סיימו עם {w} ניצחונות{gp}. מי שאמר שזה מזל, מוזמן לנסות שוב בשבוע הבא.'];
  var TEAMM = ['{c}: {w} ניצחונות{gp}. אמצע הטבלה, אבל עם הרבה אופי.', '{c} סיימו עם {w} ניצחונות{gp}. טוב מאוד, ועוד יש מקום לשפר.', '{c}: {w} ניצחונות{gp}. עוד קצת והיינו מדברים עליהם בלשון עבר.'];
  var TEAML = ['{c}: {w} ניצחונות{gp}. לפעמים העיקר ההשתתפות, ולפעמים העיקר הנשימה.', '{c} סיימו עם {w} ניצחונות{gp}. יש לאן להתקדם, ויש מי שיגיד שזה אופטימי.', '{c}: {w} ניצחונות{gp}. הם רק התחממו, ככה לפחות מספרים.'];
  var CLOSE = ['נתראה בשבוע הבא. תביאו נעליים, נשימה ואת התירוצים הטובים שלכם.', 'עד הערב הבא: מתיחות, מים וחיוך. הכדור יחכה.', 'שבוע טוב לכולם. מי שרוצה כתר, שיתחיל להתאמן מהבוקר.', 'הערב הסתיים, אבל החשבונות בין החברים נשארים פתוחים. נתראה.', 'תנוחו, תאכלו, ותבואו עם כוח. הכדור כבר מתגעגע.'];

  function nickFor(rd, cls, S, id) {
    var t = traitsOf(S, id), pool = NICK[cls];
    if (cls === 'none') { if (t.indexOf('הגנ') >= 0) pool = NICK.def; else if (t.indexOf('רץ הרבה') >= 0) pool = NICK.run; }
    return pool[Math.floor(rd() * pool.length)];
  }
  function playerLine(S, r, rd, used, ban) {
    var cls = r.g >= 3 ? 'hat' : (r.g > 0 && r.a > 0) ? 'both' : r.g > 0 ? 'goal' : r.a > 0 ? 'assist' : 'none';
    var tr = traitsOf(S, r.id), cand = [];
    P[cls].forEach(function (t, i) { cand.push({ id: cls + i, t: t }); });
    T.forEach(function (x) { if (tr.indexOf(x[1]) >= 0 && x[2](r.g, r.a)) { cand.push({ id: x[0], t: x[3] }); cand.push({ id: x[0], t: x[3] }); } }); // מאפיין נשקל כפול
    var fresh = cand.filter(function (c) { return !used[r.id + ':' + c.id] && !ban[r.id + ':' + c.id]; });
    if (!fresh.length) fresh = cand.filter(function (c) { return !used[r.id + ':' + c.id]; }); if (!fresh.length) fresh = cand;
    var pick = fresh[Math.floor(rd() * fresh.length)]; used[r.id + ':' + pick.id] = 1;
    var stat = r.g && r.a ? gt(r.g) + ' ו' + (r.a === 1 ? 'בישול אחד' : '-' + r.a + ' בישולים') : r.g ? gt(r.g) : at(r.a);
    return { id: r.id + ':' + pick.id, text: fill(pick.t, { n: pn(S, r.id), nick: nickFor(rd, cls, S, r.id), gt: gt(r.g), at: at(r.a), stat: stat }) };
  }
  function oneOf(pool, rd, ban, prefix) { var c = pool.map(function (t, i) { return { id: prefix + i, t: t }; }), f = c.filter(function (x) { return !ban[x.id]; }); if (!f.length) f = c; return f[Math.floor(rd() * f.length)]; }

  function composeHumor(S, ev, variant, ban, ctx) {
    var rd = rng(ev.id + '|' + variant), rs = rows(ev), sea = season(S, ev), picks = {}, used = {}, out = [];
    var ws = ev.teams.map(function (t) { return t.wins || 0; }), mxw = Math.max.apply(0, ws), mnw = Math.min.apply(0, ws);
    var topT = ev.teams.filter(function (t) { return (t.wins || 0) === mxw; }), tg = topOf(rs, 'g');
    var head;
    if (mxw > 0 && topT.length > 1) { var hh = oneOf(HEAD.tie, rd, ban, 'ht'); head = fill(hh.t, { A: topT[0].color, B: topT[1].color, w: mxw }); picks[hh.id] = 1; }
    else if (mxw > 0 && (!tg || rd() < 0.5)) { var hw = oneOf(HEAD.win, rd, ban, 'hw'); head = fill(hw.t, { A: topT[0].color, w: mxw }); picks[hw.id] = 1; }
    else if (tg) { var hs = oneOf(HEAD.star, rd, ban, 'hs'); head = fill(hs.t, { S: pn(S, tg.list[0].id), g: gt(tg.n) }); picks[hs.id] = 1; }
    else { var hp = oneOf(HEAD.plain, rd, ban, 'hp'); head = hp.t; picks[hp.id] = 1; }
    out.push('📰 ' + head + '\n' + dname(ev.date) + ', ' + fdate(ev.date));
    out.push('הקבוצות:\n' + ev.teams.map(function (t) {
      var pool = (t.wins || 0) === mxw ? TEAMW : (t.wins || 0) === mnw && ev.teams.length > 2 ? TEAML : TEAMM, pre = pool === TEAMW ? 'tw' : pool === TEAML ? 'tl' : 'tm';
      var o = oneOf(pool, rd, ban, pre); picks[o.id] = 1; var g = teamGoals(ev, t);
      return dotOf(t.color) + ' ' + fill(o.t, { c: t.color, w: t.wins || 0, gp: g > 0 ? ' (' + gt(g) + ')' : '' });
    }).join('\n'));
    var lines = rs.map(function (r) { var l = playerLine(S, r, rd, used, ban); picks[l.id] = 1; return '• ' + l.text; });
    out.push('השחקנים:\n' + lines.join('\n'));
    // יריבויות ושיאים לאורך העונה (רק מה שתועד)
    var sl = [], two = ev.teams.slice().sort(function (a, b) { return (b.wins || 0) - (a.wins || 0); });
    if (two.length > 1 && mxw > 0) { var d = (two[0].wins || 0) - (two[1].wins || 0); sl.push(d === 0 ? 'שוויון בצמרת: ' + two[0].color + ' ו' + two[1].color + ' סיימו שווים. חשבון פתוח לשבוע הבא.' : d === 1 ? 'קרב צמוד: ' + two[0].color + ' עקפו את ' + two[1].color + ' בניצחון אחד בלבד.' : two[0].color + ' הרחיקו מהשאר: ' + (two[0].wins || 0) + ' ניצחונות מול ' + (two[1].wins || 0) + '.'); }
    var gl = leaders(sea.after, 'goals'), bl = sea.before ? leaders(sea.before, 'goals') : null;
    if (gl) { var same = bl && bl.ids.join() === gl.ids.join(); sl.push(gl.ids.length > 1 ? 'קרב צמוד על כתר השערים העונה: ' + names(gl.ids.map(function (i) { return pn(S, i); })) + ' חולקים ' + gl.n + '.' : bl && !same ? 'החלפת שלטון בצמרת השערים: ' + pn(S, gl.ids[0]) + ' (' + gl.n + ') מוביל עכשיו.' : pn(S, gl.ids[0]) + ' מוביל את טבלת השערים העונה עם ' + gl.n + '.'); }
    var al = leaders(sea.after, 'assists'); if (al && al.ids.length > 1) sl.push('גם בבישולים צמוד: ' + names(al.ids.map(function (i) { return pn(S, i); })) + ' חולקים ' + al.n + '.'); else if (al) sl.push(pn(S, al.ids[0]) + ' מוביל את הבישולים העונה עם ' + al.n + '.');
    records(S, ev, sea).forEach(function (x) { sl.push(x); });
    if (sl.length) out.push('העונה והיריבויות:\n' + sl.slice(0, 5).map(function (x) { return '• ' + x; }).join('\n'));
    var next = S.evenings.filter(function (e) { return e.status === 'upcoming' && e.date > ev.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
    var cl = oneOf(CLOSE, rd, ban, 'cl'); picks[cl.id] = 1;
    out.push((next ? 'המפגש הבא: יום ' + dname(next.date) + ' ' + fdate(next.date).slice(0, 5) + '. ' : '') + cl.t + '\n\nהליגה: ' + (ctx.baseUrl || ''));
    return { text: out.join('\n\n'), picks: picks };
  }
  // variant 0 נמנע מתבניות שהופיעו בסיכום הערב הקודם (גרסה ברירת מחדל שלו); variant>0 נמנע גם מהגרסאות הקודמות
  function humor(S, evId, variant, ctx) {
    ctx = ctx || {}; variant = variant || 0;
    var ev = S.evenings.filter(function (e) { return e.id === evId; })[0], ban = {};
    var prev = playedEvs(S).filter(function (e) { return e.date < ev.date; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    if (prev) Object.keys(composeHumor(S, prev, 0, {}, ctx).picks).forEach(function (k) { ban[k] = 1; });
    for (var v = 0; v < variant; v++) Object.keys(composeHumor(S, ev, v, ban, ctx).picks).forEach(function (k) { ban[k] = 1; });
    return composeHumor(S, ev, variant, ban, ctx).text;
  }
  function allTemplates() {
    var a = []; Object.keys(P).forEach(function (k) { a = a.concat(P[k]); }); T.forEach(function (x) { a.push(x[3]); });
    [HEAD.tie, HEAD.win, HEAD.star, HEAD.plain, TEAMW, TEAMM, TEAML, CLOSE].forEach(function (g) { a = a.concat(g); });
    Object.keys(NICK).forEach(function (k) { a = a.concat(NICK[k]); });
    return a;
  }
  var api = { professional: professional, humor: humor, allTemplates: allTemplates };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Summary = api;
})(typeof window !== 'undefined' ? window : {});
