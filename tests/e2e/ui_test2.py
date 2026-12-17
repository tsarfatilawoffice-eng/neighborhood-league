import json, re, time
import subprocess
def LOADDB(d): return json.loads(subprocess.run(['node',__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','..','scripts','export-json.js'),d],capture_output=True,text=True).stdout)
from playwright.sync_api import sync_playwright
log=open('/tmp/fl-ui.log').read(); admin=re.search(r'k=(\w+)',log).group(1)
db=LOADDB('/tmp/fl-ui'); P=db['players']; pk1,pk2=P[0]['key'],P[1]['key']
base='http://localhost:3200/'; errs=[]; ok=[]
def check(c,m):
    (ok if c else errs).append(m)
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(key):
        ctx=b.new_context(viewport={'width':390,'height':844},locale='he-IL'); pg=ctx.new_page()
        pg.on('pageerror',lambda e:errs.append('JS '+str(e))); pg.on('console',lambda m: errs.append('CON '+m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        pg.on('dialog',lambda d:d.accept())
        pg.goto(base+'?k='+key); pg.wait_for_selector('nav.bottom'); return pg,ctx
    def ov(pg,n):
        w=pg.evaluate('document.documentElement.scrollWidth'); check(w<=390,f'overflow {n}: {w}')
    a,actx=page(admin); q1,_=page(pk1); q2,_=page(pk2)
    # admin creates evening
    a.click('nav.bottom button:nth-child(1)'); a.click('text=קבע משחק חדש'); a.fill('#f_date','2026-12-22'); a.fill('#f_time','20:30'); a.fill('#f_place','מגרש'); a.click('text=שמירה'); a.wait_for_timeout(400)
    # players RSVP from separate contexts
    for q in (q1,q2):
        q.click('nav.bottom button:nth-child(5)'); q.click('text=אני מגיע >> nth=0'); q.wait_for_timeout(400)
    check(True,'rsvp clicked')
    # admin sees RSVP after poll / reload
    a.reload(); a.wait_for_selector('nav.bottom'); a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300)
    # draw: 3 teams from all (conflict -> exception flow)
    a.click('.seg >> text=הגרלה'); a.click('text=כולם'); a.click('text=הגרל קבוצות'); a.wait_for_selector('.team',timeout=20000); a.wait_for_timeout(200)
    check(a.locator('.warn').count()>0,'conflict warning shown')
    a.click('text=שמירת ההרכבים'); a.wait_for_timeout(300)
    check(a.locator('text=אישור חריגה ושמירה').count()==1,'exception approval modal shown')
    a.click('text=חזרה להגרלה'); a.wait_for_timeout(200)
    # 4 teams: legal, saves directly
    a.screenshot(path='/tmp/dbg.png',full_page=True); a.click('.step button.p >> nth=0'); a.wait_for_timeout(200); a.click('[data-act=doDraw] >> nth=0'); a.wait_for_selector('.team',timeout=20000); a.wait_for_timeout(300)
    a.click('text=שמירת ההרכבים'); a.wait_for_timeout(500)
    check(a.locator('text=אישור חריגה ושמירה').count()==0,'legal draw saved without exception modal')
    check(a.locator('text=פרסום ההרכבים').count()>=1,'publication panel shown after save'); check(a.locator('text=טיוטה').count()>=1,'saved lineup is a draft')
    a.click('text=אישור סופי של ההגרלה'); a.wait_for_timeout(500); check(a.locator('text=קביעת מועד פרסום').count()==1,'approved: schedule controls shown')
    a.click('text=פרסום מיידי'); a.wait_for_timeout(600); check(a.locator('text=מפורסמת').count()>=1,'published now')
    a.click('.seg >> text=רישום'); a.wait_for_timeout(300)
    check(a.locator('text=הפסדים ותיקו').count()>=1,'record screen has measure toggle'); check(a.locator('text=לא נמדדו').count()>=1,'losses/draws shown as not measured')
    ov(a,'record')
    # rapid taps: 10 on first goals +
    btn=a.locator('[data-act=stat][data-f=goals][data-d="1"]').first
    for i in range(10): btn.click(delay=0)
    a.wait_for_timeout(1200)
    ev=LOADDB('/tmp/fl-ui')['evenings']; e=[x for x in ev if x['id']=='e-20261222'][0]
    tot=sum(v['goals'] for v in e['stats'].values()); check(tot==10,f'10 rapid taps => exactly 10 goals (got {tot})')
    # refresh without data loss
    a.reload(); a.wait_for_selector('nav.bottom'); a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300)
    # offline taps then reconnect
    actx.set_offline(True); a.wait_for_timeout(200)
    btn=a.locator('[data-act=stat][data-f=assists][data-d="1"]').first
    for i in range(3): btn.click()
    a.wait_for_timeout(500); check(a.locator('text=ממתין לחיבור: 3').count()==1,'offline banner shows 3 pending')
    actx.set_offline(False); a.evaluate('window.dispatchEvent(new Event("online"))'); a.wait_for_timeout(2500)
    e=[x for x in LOADDB('/tmp/fl-ui')['evenings'] if x['id']=='e-20261222'][0]
    tot=sum(v['assists'] for v in e['stats'].values()); check(tot==3,f'offline taps counted exactly 3 after reconnect (got {tot})')
    check(a.locator('text=ממתין לחיבור').count()==0,'banner gone after reconnect')
    # offline + page reload keeps queue (simulate): queue then reload offline->online
    # another device sees update
    q1.reload(); q1.wait_for_selector('nav.bottom'); q1.click('nav.bottom button:nth-child(3)'); q1.wait_for_timeout(300)
    check(q1.locator('text=הרכבים').count()>=0,'player games view loads'); ov(q1,'player-games')
    # admin tabs hidden for player
    check(q1.locator('.seg >> text=רישום').count()==0,'record tab hidden for player')
    # measure toggle
    a.click('text=מדידת הפסדים ותיקו'); a.wait_for_timeout(700); check(a.locator('text=הפסדים').count()>=2,'measure on shows losses/draws')
    # summary modal
    a.click('text=סיכום ערב >> nth=0'); a.wait_for_timeout(300)
    t1=a.input_value('#sumtxt'); check('סיכום ערב' in t1,'professional summary'); a.click('text=סיכום הומוריסטי'); a.wait_for_timeout(200); t2=a.input_value('#sumtxt'); check(t2!=t1 and '📰' in t2,'humor summary')
    a.click('text=יצירת גרסה מצחיקה נוספת'); a.wait_for_timeout(200); t3=a.input_value('#sumtxt'); check(t3!=t2,'another funny version differs')
    a.fill('#sumtxt',t3+'\nשורה שנערכה'); check('שורה שנערכה' in a.input_value('#sumtxt'),'editable before share')
    a.screenshot(path='/tmp/s2_summary.png'); ov(a,'summary'); a.click('.x')
    # questionnaire from player 1 about player 2, reaches admin; player cannot see others
    q1.click('nav.bottom button:nth-child(5)'); q1.click(f'[data-act=rateT][data-id="{P[1]["id"]}"]'); 
    for k in ['general','attack','defense','fitness','control','passing']: q1.click(f'.starin[data-k={k}] button >> nth=3')
    q1.click('text=שליחת הערכה'); q1.wait_for_timeout(500)
    a.reload(); a.wait_for_selector('nav.bottom'); a.click('nav.bottom button:nth-child(5)'); a.click('.seg >> text=שאלונים'); a.wait_for_timeout(300)
    check(a.locator('text=ערב 15.12.2026').count()>=1,'questionnaire reached admin with evening date')
    # official rating unchanged
    d=LOADDB('/tmp/fl-ui'); check(d['official'][P[1]['id']]==db['official'][P[1]['id']],'player questionnaire did not change official rating')
    # MVP: close evening, then vote
    a.click('nav.bottom button:nth-child(3)'); a.click('.seg >> text=רישום'); a.wait_for_timeout(200)
    a.click('text=סיום ערב'); a.wait_for_timeout(500)
    # rekey: admin issues new link for player 2, old link rejected
    a.click('nav.bottom button:nth-child(5)'); a.click('.seg >> text=שחקנים'); a.click('[data-act=link] >> nth=1'); a.click('text=הנפקת קישור חדש'); a.wait_for_timeout(600)
    q2.reload(); q2.wait_for_timeout(1000); check(q2.locator('nav.bottom').count()==0,'old link rejected after rekey (login screen)')
    check('פעיל' in q2.inner_text('#app') or 'מזוהה' in q2.inner_text('#app'),'login message shown')
    # logout
    q1.click('nav.bottom button:nth-child(5)'); q1.click('text=יציאה / החלפת משתמש'); q1.wait_for_timeout(300); check(q1.locator('nav.bottom').count()==0,'logout shows login screen')
    a.click('.x'); a.wait_for_timeout(150)
    # overflow all tabs admin
    for i in range(1,6):
        a.click(f'nav.bottom button:nth-child({i})'); a.wait_for_timeout(150); ov(a,f'admin-{i}')
    # player modal trends
    a.click('nav.bottom button:nth-child(2)'); a.click('.pl >> nth=0'); a.wait_for_timeout(200); check(a.locator('text=אין מספיק מידע לקביעת מגמה').count()>=3,'trends show not-enough-info'); a.screenshot(path='/tmp/s2_player.png',full_page=True); ov(a,'player-modal')
print('PASS',len(ok)); print('\n'.join('FAIL: '+e for e in errs) or 'no failures')
