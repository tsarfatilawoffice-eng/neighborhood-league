'use strict';
/* כיול והשוואת שיטות חלוקה (V3.2 סעיף 46). נתונים סינתטיים בלבד: לכל שחקן סינתטי יש יכולת התקפה "אמיתית" נסתרת,
   ולחלק מהשחקנים היא שונה מהדירוג הרשמי. הסקריפט אינו קורא ואינו כותב את מסד הנתונים של הליגה.
   שימוש: node scripts/v32-calibration.js [מספר ליגות] [מספר ערבים]   פלט: JSON */
const path = require('path'), pub = f => require(path.join('..', 'public', f + '.js'));
const Core = pub('core'), Cmp = pub('compare'), { league } = require('../tests/helpers/synth.js');
const N = +process.argv[2] || 40, NIGHTS = +process.argv[3] || 10;
const DRIFT = { s05: 5, s08: 4.5, s11: 4, s03: 2.5, s13: 3.5 }; // חמישה שחקנים שהיכולת האמיתית שלהם רחוקה מהדירוג הרשמי
const sum = {}, add = (id, k, v) => { const o = sum[id] || (sum[id] = { n: 0 }); o[k] = (o[k] || 0) + v; };
let recs = 0, right = 0, wrong = 0;
for (let seed = 1; seed <= N; seed++) {
  const L = league({ nights: NIGHTS, seed, trueAttack: DRIFT }), db = Core.newDb();
  db.players = L.players.map((p, i) => Object.assign({ key: 'synthkey' + String(1000 + i), created: '2027-01-01T00:00:00.000Z' }, p));
  db.official = L.official; db.ratingHistory = []; db.evenings = L.evenings; db.submissions = []; db.dismissed = []; db.rev++;
  const st = Core.handle(db, 'GET', '/api/state', db.adminKey, {}).data, ids = db.players.map(p => p.id), R = {}, T = {}, tr = {};
  // סרגל האמת: הדירוג הרשמי, ורק ההתקפה מוחלפת ביכולת האמיתית הנסתרת. אינו נשען על פלט הלמידה
  ids.forEach(i => { R[i] = st.official[i]; tr[i] = ''; T[i] = Object.assign({}, st.official[i], { attack: L.truth[i] }); });
  st.learning.recommendations.forEach(r => { if (r.metric !== 'attack') return; recs++; const d = L.truth[r.pid] - r.current; if (d * r.direction > 0) right++; else wrong++; });
  const rows = Cmp.methods({ ids, k: 3, ratings: R, traits: tr, settings: st.settings, adj: null, chem: (st.perf && st.perf.chem) || null, prevTeams: [], samples: 200, seed, learned: st.learning.draw, truth: T });
  rows.forEach(r => { sum[r.id] = sum[r.id] || { n: 0, label: r.label.split(' (')[0] }; sum[r.id].n++; add(r.id, 'gap', r.gap); add(r.id, 'learnedGap', r.learnedGap); add(r.id, 'trueGap', r.trueGap); add(r.id, 'violations', r.violations); });
}
const r2 = x => Math.round(x * 100) / 100, out = { leagues: N, nights: NIGHTS, players: 15, drifted: Object.keys(DRIFT).length, unit: 'נקודות כוח מתוך 100, פער בין הקבוצה החזקה לחלשה, ממוצע על כל הליגות',
  methods: Object.keys(sum).map(id => ({ id, label: sum[id].label, officialRulerGap: r2(sum[id].gap / sum[id].n), learnedRulerGap: r2(sum[id].learnedGap / sum[id].n), trueGap: r2(sum[id].trueGap / sum[id].n), starLimitViolations: r2(sum[id].violations / sum[id].n) })),
  attackRecommendations: { total: recs, inTrueDirection: right, againstTruth: wrong, perLeague: r2(recs / N) } };
console.log(JSON.stringify(out, null, 2));
