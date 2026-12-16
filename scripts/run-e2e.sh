#!/bin/bash
# בדיקות קבלה בטלפון (Playwright, מסך 390x844). כל בדיקה על מסד נקי חדש.
cd "$(dirname "$0")/.." || exit 1
run() { # שם סקריפט, תיקיית נתונים, פורט, קובץ לוג
  pkill -9 -f "node server.js"; rm -rf "$2" "$4"; (DATA_DIR="$2" PORT="$3" nohup node server.js > "$4" 2>&1 &); for i in $(seq 1 40); do curl -sf "http://localhost:$3/healthz" >/dev/null && break; sleep 0.25; done
  echo "== $1"; python3 "tests/e2e/$1.py" 2>&1 | tail -${TAIL:-6}
}
run ui_test2 /tmp/fl-ui 3200 /tmp/fl-ui.log
run ui_paste /tmp/fl-ui2 3201 /tmp/fl-ui2.log
run ui_more  /tmp/fl-ui2 3201 /tmp/fl-ui2.log
echo '== ui_events'; python3 tests/e2e/ui_events.py 2>&1 | tail -${TAIL:-8}
pkill -9 -f "node server.js"
