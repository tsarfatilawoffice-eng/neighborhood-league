import subprocess
def LOADDB(d): return json.loads(subprocess.run(['node',__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','..','scripts','export-json.js'),d],capture_output=True,text=True).stdout)
import json, re
from playwright.sync_api import sync_playwright
log=open('/tmp/fl-ui2.log').read(); admin=re.search(r'k=(\w+)',log).group(1)
base='http://localhost:3201/'; errs=[]; ok=[]
def check(c,m): (ok if c else errs).append(m)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},locale='he-IL',accept_downloads=True); a=ctx.new_page()
    a.on('pageerror',lambda e:errs.append('JS '+str(e)))
    a.on('console',lambda m: errs.append('CON '+m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    a.on('dialog',lambda d:d.accept(d.default_value or '2'))
    a.goto(base+'?k='+admin); a.wait_for_selector('nav.bottom')
    def ov(n):
        w=a.evaluate('document.documentElement.scrollWidth'); check(w<=390,f'overflow {n}: {w}')
    a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300); a.click('.seg >> text=רישום'); a.wait_for_timeout(400)
    check(a.locator('text=סדר משחקים ושעון').count()==1,'schedule card')
    check(a.locator('#clk').inner_text()=='10:00','clock shows 10:00')
    a.click('[data-act=clkLen][data-d="-1"]'); check(a.locator('#clk').inner_text()=='9:00','clock length -1 min')
    a.click('text=התחלה'); a.wait_for_timeout(2300); t=a.locator('#clk').inner_text(); check(t in ('8:57','8:58','8:56'),'clock counts down ('+t+')')
    a.reload(); a.wait_for_selector('nav.bottom'); a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300); a.click('.seg >> text=רישום'); a.wait_for_timeout(400)
    t2=a.locator('#clk').inner_text(); check(t2 in ('8:55','8:56','8:57','8:54','8:53'),'clock survives refresh and keeps running ('+t2+')')
    a.click('text=עצירה'); t3=a.locator('#clk').inner_text(); a.wait_for_timeout(1500); check(a.locator('#clk').inner_text()==t3,'clock paused'); a.click('text=איפוס'); check(a.locator('#clk').inner_text()=='9:00','clock reset')
    a.click('text=יצירת סדר משחקים'); a.wait_for_timeout(500)
    ev=LOADDB('/tmp/fl-ui2')['evenings']; e=[x for x in ev if x.get('matches')][0]; k=len(e['teams'])
    check(len(e['matches'])==k*(k-1)//2,f'round robin for {k} teams = {len(e["matches"])} matches')
    a.locator('[data-act=mScore]').first.click(); a.wait_for_timeout(500)
    e=[x for x in LOADDB('/tmp/fl-ui2')['evenings'] if x.get('matches')][0]; check(e['matches'][0]['ga']==2 and e['matches'][0]['gb']==2,'match score saved (2:2 via prompt)')
    check(a.locator('text=2 : 2').count()==1,'score displayed'); ov('record-schedule'); a.screenshot(path='/tmp/m1.png',full_page=True)
    # titles tab
    a.click('nav.bottom button:nth-child(4)'); a.wait_for_timeout(300); a.click('.seg >> text=תארים'); a.wait_for_timeout(300)
    t=a.inner_text('body'); check('תארי הערב' in t and 'תארי העונה' in t,'titles tab'); check('מלך השערים' in t,'top scorer title'); ov('titles'); a.screenshot(path='/tmp/m2.png',full_page=True)
    # player card fitness index
    a.click('nav.bottom button:nth-child(2)'); a.wait_for_timeout(300); a.locator('.prow, [data-act=player]').first.click(); a.wait_for_timeout(400)
    check(a.locator('text=מדד כושר משחק עדכני').count()==1,'fitness index card'); check(a.locator('text=אין מספיק נתונים: נדרשים 4 ערבים').count()==1,'fitness index honest with <4 evenings'); a.screenshot(path='/tmp/m3.png',full_page=True); a.click('.modal .x')
    # summary image
    a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300); a.click('.seg >> text=רישום'); a.wait_for_timeout(300); a.click('text=כתבות וסיכום'); a.wait_for_timeout(500); a.click('text=כתיבה עכשיו >> nth=0') if a.locator('text=כתיבה עכשיו').count() else None; a.wait_for_timeout(600); a.click('text=שיתוף: וואטסאפ >> nth=0'); a.wait_for_timeout(300)
    with a.expect_download(timeout=8000) as d: a.click('[data-act=shImg]')
    path=d.value.path(); import os; sz=os.path.getsize(path); check(sz>20000,f'summary image downloaded ({sz} bytes)')
    import shutil; shutil.copy(path,'/tmp/summary.png')
    b.close()
print('ok',len(ok),'errs',errs)
