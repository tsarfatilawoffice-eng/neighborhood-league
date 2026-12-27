'use strict';
// נתוני בדיקה סינתטיים בלבד. אין כאן שחקנים או תוצאות אמיתיים, והקובץ אינו נטען על ידי השרת.
// לכל שחקן סינתטי יש "יכולת אמת" נסתרת שממנה נגזרים השערים, כדי לבדוק אם מנוע הלמידה מזהה אותה.
const lcg = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const GOALS_PER_GAME = { 5: 0.75, 4.5: 0.62, 4: 0.5, 3.5: 0.38, 3: 0.25, 2.5: 0.18, 2: 0.12, 1.5: 0.07, 1: 0.03 };
// opt: { n, nights, seed, games (לכל קבוצה בערב), official: [רמה כללית לכל שחקן], trueAttack: {id: רמה}, mutate(ev, i) }
function league(opt) {
  opt = opt || {}; const n = opt.n || 15, nights = opt.nights == null ? 8 : opt.nights, r = lcg(opt.seed || 1), games = opt.games || 4, k = opt.k || 3;
  const gen = opt.official || [5, 4.5, 4, 4, 3.5, 3.5, 3, 3, 3, 2.5, 2.5, 2, 2, 1.5, 1];
  const players = [], official = {};
  for (let i = 0; i < n; i++) { const id = 's' + String(i + 1).padStart(2, '0'), g = gen[i % gen.length]; players.push({ id, name: 'בדיקה ' + (i + 1), active: true, traits: '' }); official[id] = { general: g, attack: g, defense: 3, fitness: 3, control: null, passing: 3, technique: null, teamwork: null }; }
  const truth = Object.assign({}, ...players.map(p => ({ [p.id]: official[p.id].attack })), opt.trueAttack || {});
  const evenings = [];
  for (let e = 0; e < nights; e++) {
    const order = players.map(p => p.id).sort(() => r() - 0.5), per = Math.floor(n / k), teams = [], stats = {};
    for (let t = 0; t < k; t++) teams.push({ color: ['אדומים', 'כחולים', 'ירוקים', 'צהובים'][t], pids: order.slice(t * per, t === k - 1 ? n : (t + 1) * per), wins: 0, losses: 0, draws: 0 });
    players.forEach(p => { let g = 0; for (let m = 0; m < games; m++) { const lam = GOALS_PER_GAME[truth[p.id]]; if (r() < lam) g++; if (r() < lam * 0.35) g++; } stats[p.id] = { goals: g, assists: r() < 0.5 ? 1 : 0 }; });
    // תוצאות: כל קבוצה משחקת games משחקים. מאזן לפי סך השערים של הקבוצה
    const tg = teams.map(t => t.pids.reduce((s, id) => s + stats[id].goals, 0)), best = Math.max(...tg), worst = Math.min(...tg);
    teams.forEach((t, i) => { t.wins = tg[i] === best ? 3 : tg[i] === worst ? 1 : 2; t.draws = 0; t.losses = games - t.wins; });
    const d = new Date(Date.UTC(2027, 0, 5 + e * 7)), ev = { id: 'se' + (e + 1), date: d.toISOString().slice(0, 10), time: '20:00', place: '', note: '', status: 'played', attendance: {}, teams, stats, log: [], mvp: {}, created: d.toISOString() };
    players.forEach(p => { ev.attendance[p.id] = 'yes'; });
    if (opt.mutate) opt.mutate(ev, e);
    evenings.push(ev);
  }
  return { players, official, evenings, truth };
}
module.exports = { league, lcg, GOALS_PER_GAME };
