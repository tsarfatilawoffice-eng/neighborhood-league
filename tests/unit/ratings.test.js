'use strict';
const R = require('../../src/domain/ratings/ratings.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const M = (g, a, d, f, c, p) => ({ general: g, attack: a, defense: d, fitness: f, control: c, passing: p });
const players = [{ id: 'a', active: true }, { id: 'b', active: true }, { id: 'z', active: false }];
const base = () => ({ players, official: { a: M(3, 3, 3, 3, 3, 3), b: M(3, 3, 3, 3, 3, 3), z: M(3, 3, 3, 3, 3, 3) }, submissions: [], peerSubs: [], dismissed: [], stats: { players: { a: { nights: 0, mNights: 0, avgGoals: 0, avgAssists: 0, successPct: null }, b: { nights: 0, mNights: 0, avgGoals: 0, avgAssists: 0, successPct: null } } } });
const adm = (target, m) => ({ id: 1, rater: 'admin', target, evening: 'e1', metrics: m });
const peer = (rater, target, ev, m) => ({ rater, target, evening: ev, metrics: m });

// 1. בלי ראיה עצמאית אין המלצה
let i = base(); ok(R.recommend(i).length === 0, 'בלי ראיות: אין המלצות');
// 2. הערכה עצמית בלבד אינה מספיקה
i = base(); i.submissions = [{ rater: 'a', target: 'a', evening: 'e1', metrics: M(5, 5, 5, 5, 5, 5) }]; ok(R.recommend(i).length === 0, 'הערכה עצמית לבדה לא יוצרת המלצה');
// 3. הערכת מנהל חזקה (5 מול רשמי 3): ציון משוקלל (3*.45+5*.25)/.7=3.71 -> המלצה +1
i = base(); i.submissions = [adm('a', M(5, 5, 5, 5, 5, 5))]; let out = R.recommend(i);
ok(out.length === 6 && out.every(x => x.suggested === 3.5 && x.current === 3), 'מנהל 5 מול 3: מוצעת עלייה של חצי כוכב בכל מדד');
const x = out[0]; ok(x.inputs.length === 2 && x.formula && x.sample && x.certainty === 'low' && x.requiresAdminApproval === true, 'לכל המלצה: נתונים, נוסחה, גודל מדגם, ודאות, וחובת אישור מנהל');
ok(Math.abs(x.blended - 3.71) < 0.01, 'הציון המשוקלל תואם חישוב ידני 3.71');
// 4. הפרש קטן אינו מספיק
i = base(); i.submissions = [adm('a', M(4, 4, 4, 4, 4, 4))]; ok(R.recommend(i).length === 0, 'מנהל 4 מול 3 (ציון 3.36): אין המלצה');
// 5. הערכות חברים: רק מ-3 חברים ו-2 ערבים
i = base(); i.peerSubs = [peer('b', 'a', 'e1', M(5, 5, 5, 5, 5, 5)), peer('c', 'a', 'e1', M(5, 5, 5, 5, 5, 5)), peer('d', 'a', 'e1', M(5, 5, 5, 5, 5, 5))]; i.submissions = [adm('a', M(5, 5, 5, 5, 5, 5))];
out = R.recommend(i); ok(out.every(x => !x.inputs.some(y => y.source === 'peers')), 'חברים מערב אחד בלבד לא נספרים');
i.peerSubs.push(peer('b', 'a', 'e2', M(5, 5, 5, 5, 5, 5))); out = R.recommend(i); ok(out.length && out.every(x => x.inputs.some(y => y.source === 'peers') && x.sample.peerEvenings === 2 && x.sample.peerRaters === 3), 'חברים מ-3 מעריכים ו-2 ערבים נספרים, ומדגם מתועד');
ok(out.every(x => x.certainty === 'medium'), 'ודאות בינונית עם שני מקורות עצמאיים');
// 6. מדד לא ידוע (null) לעולם לא מקבל המלצה
i = base(); i.official.a = M(3, null, 3, null, 3, 3); i.submissions = [adm('a', M(5, 5, 5, 5, 5, 5))]; out = R.recommend(i); ok(out.every(x => x.metric !== 'attack' && x.metric !== 'fitness'), 'מדד לא ידוע לא מקבל המלצת שינוי');
// 7. שחקן לא פעיל מדולג; dismissed מדולג
i = base(); i.submissions = [adm('z', M(5, 5, 5, 5, 5, 5)), adm('a', M(5, 5, 5, 5, 5, 5))]; out = R.recommend(i); ok(out.every(x => x.pid === 'a'), 'שחקן לא פעיל לא מקבל המלצות');
i.dismissed = ['a:general:3.5']; ok(R.recommend(i).every(x => x.key !== 'a:general:3.5'), 'המלצה שנדחתה לא חוזרת');
// 8. סטטיסטיקה רק מעלה ולא מורידה
i = base(); i.official.a = M(3, 3, 3, 3, 3, 3); i.stats.players.a = { nights: 5, mNights: 0, avgGoals: 0, avgAssists: 0, successPct: null }; i.stats.players.b = { nights: 5, mNights: 0, avgGoals: 3, avgAssists: 3, successPct: null }; i.submissions = [adm('a', M(3, 3, 3, 3, 3, 3))];
ok(R.recommend(i).length === 0, 'שחקן שלא כבש לא מורד בגלל סטטיסטיקה');
// 9. טהרות: הקלט לא משתנה, והפעלה חוזרת מניבה אותו פלט
i = base(); i.submissions = [adm('a', M(5, 5, 5, 5, 5, 5))]; const s0 = JSON.stringify(i); const o1 = JSON.stringify(R.recommend(i)); ok(JSON.stringify(i) === s0, 'המודול לא משנה את הקלט'); ok(JSON.stringify(R.recommend(i)) === o1, 'דטרמיניסטי');
// 10. applyChange: אינו משנה דבר, רק מחזיר רשומה
const before = M(3, 3, 3, 3, 3, 3), after = M(4, 3, 3, 3, 3, 3), ch = R.applyChange(before, after, { by: 'מנהל' }); ok(ch.changed && ch.fields.join() === 'general' && ch.entry.before !== before && JSON.stringify(before) === JSON.stringify(M(3, 3, 3, 3, 3, 3)), 'applyChange: מזהה שדה שהשתנה, ומעתיק (לא מפנה) לקלט');
ok(!R.applyChange(before, M(3, 3, 3, 3, 3, 3), {}).changed, 'applyChange: אין שינוי כשהערכים זהים');
// 11. sourcesFor מפריד מקורות
const sf = R.sourcesFor({ pid: 'a', official: before, submissions: [adm('a', after), { rater: 'a', target: 'a', evening: 'e1', metrics: M(5, 5, 5, 5, 5, 5) }], peerSubs: [peer('b', 'a', 'e1', after)], history: [{ pid: 'a' }, { pid: 'b' }] });
ok(sf.official === before && sf.admin.general === 4 && sf.self.general === 5 && sf.peers.length === 1 && sf.history.length === 1, 'sourcesFor: רשמי/מנהל/עצמי/חברים/היסטוריה בנפרד');
console.log(pass + ' עברו, ' + fail + ' נכשלו'); process.exit(fail ? 1 : 0);
