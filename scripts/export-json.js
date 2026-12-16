'use strict';
// ייצוא מסמך הליגה מ-SQLite ל-JSON (לגיבוי ידני, לבדיקות ולהשוואה). שימוש: node scripts/export-json.js DATA_DIR [out.json]
const path = require('path'), fs = require('fs');
const Store = require('../src/infrastructure/database/sqlite-store.js');
function exportDb(dir) { const s = Store.open(path.join(dir, 'league.sqlite')); try { s.migrate(); return s.load(); } finally { s.close(); } }
module.exports = { exportDb };
if (require.main === module) { const d = exportDb(process.argv[2] || 'data'); const out = process.argv[3]; if (out) fs.writeFileSync(out, JSON.stringify(d)); else console.log(JSON.stringify(d)); }
