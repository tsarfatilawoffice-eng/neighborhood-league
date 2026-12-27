'use strict';
// בונה את קבצי הדפדפן והשרת המשותפים: מעתיק את מודולי המקור מ-src אל public (מבנה שטוח, בלי bundler ובלי תלויות).
// מקור האמת הוא src/. אין לערוך את הקבצים המועתקים ב-public. בדיקה (tests/unit/build-sync.test.js) מוודאת שאין סטייה.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MAP = [
  ['src/domain/team-draw/engine.js', 'public/engine.js'],
  ['src/domain/ratings/ratings.js', 'public/ratings.js'],
  ['src/domain/performance/performance.js', 'public/performance.js'],
  ['src/domain/ratings/computed.js', 'public/computed.js'],
  ['src/domain/learning/skills.js', 'public/skills.js'],
  ['src/domain/awards/awards.js', 'public/awards.js'],
  ['src/domain/team-draw/compare.js', 'public/compare.js'],
  ['src/domain/commentary/personality.js', 'public/personality.js'],
  ['src/domain/commentary/templates.js', 'public/templates.js'],
  ['src/domain/commentary/humor.js', 'public/humor.js'],
  ['src/domain/commentary/team-analysis.js', 'public/team-analysis.js'],
  ['src/domain/commentary/preview.js', 'public/preview.js'],
  ['src/domain/commentary/share.js', 'public/share.js'],
  ['src/application/news.js', 'public/news.js'],
  ['src/domain/summary/summary.js', 'public/summary.js'],
  ['src/application/core.js', 'public/core.js']
];
const HEADER = '/* קובץ שנוצר אוטומטית מ-%SRC% באמצעות scripts/build.js. אין לערוך כאן. */\n';
function build(check) {
  const drift = [];
  MAP.forEach(([from, to]) => {
    const src = fs.readFileSync(path.join(ROOT, from), 'utf8'), out = HEADER.replace('%SRC%', from) + src, dest = path.join(ROOT, to);
    const cur = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null;
    if (cur !== out) { drift.push(to); if (!check) fs.writeFileSync(dest, out); }
  });
  return drift;
}
module.exports = { build, MAP };
if (require.main === module) { const d = build(process.argv.includes('--check')); console.log(d.length ? (process.argv.includes('--check') ? 'סטייה: ' : 'עודכנו: ') + d.join(', ') : 'הכול מסונכרן'); process.exit(process.argv.includes('--check') && d.length ? 1 : 0); }
