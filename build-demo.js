// בונה קובץ HTML יחיד לדמו (נתונים נשמרים רק בדפדפן). לא לשימוש בפרודקשן.
const fs = require('fs'), r = f => fs.readFileSync('public/' + f, 'utf8');
let h = r('index.html')
  .replace('<link rel="stylesheet" href="style.css">', '<style>' + r('style.css') + '</style>')
  
  .replace('<script src="engine.js"></script>', '<script>' + r('engine.js') + '</script>')
  .replace('<script src="ratings.js"></script>', '<script>' + r('ratings.js') + '</script>')
  .replace('<script src="performance.js"></script>', '<script>' + r('performance.js') + '</script>')
  .replace('<script src="core.js"></script>', '<script>window.DEMO_MODE=true;</script><script>' + r('core.js') + '</script>')
  .replace('<script src="summary.js"></script>', '<script>' + r('summary.js') + '</script>')
  .replace('<script src="app.js"></script>', '<script>' + r('app.js') + '</script>');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/league-demo.html', h); console.log('dist/league-demo.html', h.length);
