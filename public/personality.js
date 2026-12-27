/* קובץ שנוצר אוטומטית מ-src/domain/commentary/personality.js באמצעות scripts/build.js. אין לערוך כאן. */
/* PlayerPersonality: מאפייני שחקנים. קטלוג, זיהוי מתוך הטקסט הקיים ומהמדדים, והפרדה בין ציבורי לפרטי.
   משמש את מנוע הפרשנות בלבד. מנוע ההגרלה אינו קורא מכאן דבר. */
(function (root) {
  'use strict';
  // joke:false = מאפיין מקצועי שאינו משמש לבדיחות
  var CATALOG = [
    { id: 'runs', label: 'רץ הרבה' }, { id: 'lowrun', label: 'רץ מעט' }, { id: 'hog', label: 'אוהב להחזיק בכדור' }, { id: 'passer', label: 'מוסר מצוין' },
    { id: 'slowback', label: 'מתקשה לחזור להגנה' }, { id: 'defender', label: 'שחקן הגנתי' }, { id: 'misses', label: 'מחמיץ הרבה' }, { id: 'tech', label: 'טכני מאוד' },
    { id: 'tires', label: 'מתעייף במהירות' }, { id: 'longshot', label: 'אוהב לבעוט מרחוק' }, { id: 'teamplay', label: 'משחק קבוצתי' }, { id: 'finisher', label: 'כובש מצטיין' },
    { id: 'anchor', label: 'עוגן הגנתי' }, { id: 'argues', label: 'אוהב להתווכח על חוץ' }, { id: 'attacker', label: 'שחקן התקפי' }, { id: 'allround', label: 'רב־תכליתי' },
    { id: 'balanced', label: 'מאוזן' }, { id: 'lowfit', label: 'כושר מוגבל' }, { id: 'lowtech', label: 'טכניקה מוגבלת', joke: false }
  ];
  var POSITIONS = ['שוער', 'הגנה', 'קישור', 'התקפה', 'גמיש'];
  // זיהוי מטקסט. "מתקשה לחזור להגנה" ו"משתלב עם שחקני הגנה" אינם הופכים שחקן לשחקן הגנתי
  var RULES = [
    ['slowback', /מתקשה לחזור/], ['hog', /להחזיק בכדור|מתקשה לשחרר/], ['misses', /מחמיץ|להחטיא|להחמיץ/], ['runs', /רץ הרבה|כושר גבוה|כושר והגנה מצוינים|^ריצה|[,.] ?ריצה/], ['lowrun', /רץ מעט/],
    ['lowfit', /כושר מוגבל/], ['tires', /מתעייף/], ['tech', /טכני מאוד|טכני מצטיין|טכניקה/, /טכניקה מוגבלת/], ['lowtech', /טכנית מוגבלת|טכניקה מוגבלת/],
    ['anchor', /הגנה מצוינת|הגנה מצוינים|עוגן הגנתי|הגנתי מובהק/], ['defender', /שחקן הגנתי|הגנה טובה|, הגנה,/], ['passer', /מוסר מצוין|מסירות טובות|מסירות ושליטה טובה|מסירות ומשחק/],
    ['teamplay', /משחק קבוצתי/], ['finisher', /כובש מצטיין/], ['attacker', /התקפי(?!ת טובה)|התקפית טובה/], ['allround', /רב[־\- ]תכליתי/], ['balanced', /מאוזן/], ['longshot', /לבעוט מרחוק/], ['argues', /להתווכח/]
  ];
  function def(id) { return CATALOG.filter(function (x) { return x.id === id; })[0] || null; }
  function label(id) { var d = def(id); return d ? d.label : ''; }
  function parse(text) {
    var t = String(text || ''); if (!t.trim()) return [];
    var out = RULES.filter(function (r) { return r[1].test(t) && !(r[2] && r[2].test(t)); }).map(function (r) { return r[0]; });
    if (out.indexOf('anchor') >= 0) out = out.filter(function (x) { return x !== 'defender'; });
    return out;
  }
  // ממדדים: רק מדד שיא, או הצירוף שליטה גבוהה עם מעט מסירות. הדירוג הכללי אינו משמש לעולם, ומדד נמוך לבדו אינו הופך לבדיחה
  function fromRatings(r) {
    if (!r) return []; var o = [];
    if (r.fitness === 5) o.push('runs'); if (r.defense === 5) o.push('anchor'); if (r.passing === 5) o.push('passer'); if (r.technique === 5 || (r.technique == null && r.control === 5)) o.push('tech'); if (r.teamwork === 5) o.push('teamplay'); if (r.attack === 5) o.push('attacker');
    if (r.control >= 4 && r.passing != null && r.passing <= 2) o.push('hog');
    return o;
  }
  // רשימת המאפיינים בפועל: [{id|text, pub, src}]. רשימה שהמנהל שמר גוברת על כל זיהוי אוטומטי
  function traits(p, rating) {
    if (p && p.profile && Array.isArray(p.profile.traits)) return p.profile.traits.map(function (t) { return { id: t.id || null, text: t.id ? label(t.id) : t.text, pub: t.pub !== false, src: 'admin' }; });
    var seen = {}, out = [];
    parse(p && p.traits).forEach(function (id) { seen[id] = 1; out.push({ id: id, text: label(id), pub: true, src: 'card' }); });
    fromRatings(rating).forEach(function (id) { if (!seen[id] && !(id === 'anchor' && seen.defender)) { seen[id] = 1; out.push({ id: id, text: label(id), pub: true, src: 'metrics' }); } });
    return out;
  }
  // מה שמותר להופיע בכתבות: מאפיינים שסומנו לשיתוף בלבד
  function forCommentary(p, rating) {
    var list = traits(p, rating).filter(function (t) { return t.pub; });
    return {
      ids: list.filter(function (t) { return t.id && def(t.id) && def(t.id).joke !== false; }).map(function (t) { return t.id; }),
      custom: list.filter(function (t) { return !t.id && t.text; }).map(function (t) { return t.text; }),
      nick: (p && p.profile && p.profile.nick) || '', position: (p && p.profile && p.profile.position) || ''
    };
  }
  // מילים שאינן נכנסות למאפיין ציבורי או לכינוי: מאפיינים אישיים רגישים ועולם המשפט
  var SENSITIVE = 'שמן שמנה שמנמן רזה משקל גיל זקן זקנה קשיש גובה נמוך קירח קרח נכה נכות מחלה חולה ניתוח בריאות דיכאון דת דתי חילוני חרדי ערבי יהודי נוצרי מוסלמי עדה עדתי אתיופי רוסי מרוקאי תימני גרוש גירושין אשתו אישה משכורת חוב חובות עני עשיר הומו לסבית מין מיני סמים אלכוהול שתיין פוליטי שמאלני ימני'.split(' ');
  var LEGAL = 'משפט משפטי שופט שופטת עורך סנגור תובע תביעה נאשם חשוד אישום ערעור ערר פסק עונש ענישה עבירה פשע פושע חקירה מעצר עצור אסיר כלא ראיה ראיות עדות חוק'.split(' ');
  function badWord(text) {
    var toks = String(text || '').split(/[^א-ת]+/).filter(function (w) { return w && w !== 'לעצור' && w !== 'לשפוט'; }), all = SENSITIVE.concat(LEGAL);
    for (var i = 0; i < toks.length; i++) for (var j = 0; j < all.length; j++) if (toks[i] === all[j] || (toks[i].length === all[j].length + 1 && 'והבלכשמ'.indexOf(toks[i][0]) >= 0 && toks[i].slice(1) === all[j])) return toks[i];
    return null;
  }
  function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
  // ניקוי ואימות קלט מהמנהל. זורק Error עם הודעה בעברית
  function clean(raw) {
    raw = raw || {}; var o = { nick: str(raw.nick, 30), position: POSITIONS.indexOf(raw.position) >= 0 ? raw.position : '', style: str(raw.style, 120), strengths: str(raw.strengths, 160), weaknesses: str(raw.weaknesses, 160), note: str(raw.note, 600) }, b = badWord(o.nick);
    if (b) throw new Error('הכינוי כולל מילה שאינה מתאימה לכתבות: ' + b);
    if (raw.traits != null) {
      if (!Array.isArray(raw.traits) || raw.traits.length > 20) throw new Error('רשימת מאפיינים לא תקינה');
      var seen = {}; o.traits = [];
      raw.traits.forEach(function (t) {
        var id = t && t.id && def(t.id) ? t.id : null, tx = id ? '' : str(t && t.text, 40); if (!id && !tx) return;
        var known = id ? null : CATALOG.filter(function (c) { return c.label === tx; })[0]; if (known) { id = known.id; tx = ''; }
        var k = id || tx; if (seen[k]) return; seen[k] = 1; var pub = t.pub !== false, w = id ? null : badWord(tx);
        if (pub && w) throw new Error('המאפיין "' + tx + '" כולל מילה שאינה מתאימה לכתבות. אפשר לשמור אותו כפרטי');
        o.traits.push(id ? { id: id, pub: pub } : { text: tx, pub: pub });
      });
    }
    return o;
  }
  // מה ששחקן רגיל רואה: בלי הערה פרטית, בלי חולשות ובלי מאפיינים שלא אושרו לשיתוף
  function publicProfile(p, rating) {
    var f = p.profile || {};
    return { nick: f.nick || '', position: f.position || '', style: f.style || '', strengths: f.strengths || '', traits: traits(p, rating).filter(function (t) { return t.pub && t.src === 'admin'; }).map(function (t) { return { id: t.id, text: t.text, pub: true }; }) };
  }
  var api = { CATALOG: CATALOG, POSITIONS: POSITIONS, label: label, parse: parse, fromRatings: fromRatings, traits: traits, forCommentary: forCommentary, badWord: badWord, clean: clean, publicProfile: publicProfile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Personality = api;
})(typeof window !== 'undefined' ? window : {});
