'use strict';
const { build } = require('../../scripts/build.js');
const d = build(true); if (d.length) { console.log('✗ סטייה בין src ל-public: ' + d.join(', ') + ' (הרץ node scripts/build.js)'); process.exit(1); }
console.log('1 עברו, 0 נכשלו');
