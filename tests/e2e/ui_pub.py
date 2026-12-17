import json, re, subprocess, time, urllib.request, datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
DIR='/tmp/fl-ui4'; base='http://localhost:3203/'; errs=[]; ok=[]
def check(c,m): (ok if c else errs).append(m)
log=open('/tmp/fl-ui4.log').read(); admin=re.search(r'k=(\w+)',log).group(1)
db=json.loads(subprocess.check_output(['node','scripts/export-json.js',DIR],stderr=subprocess.DEVNULL))
pk=db['players'][0]['key']
open('/tmp/pubdb.json','w').write(json.dumps(db))


def api(key,m,u,b=None):
    r=urllib.request.Request(base.rstrip('/')+u,method=m,data=json.dumps(b).encode() if b is not None else None,headers={'Content-Type':'application/json','X-Key':key})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'err':e.code,**json.loads(e.read())}
open('/tmp/pubst.json','w').write(json.dumps(api(admin,'GET','/api/state')))
dr=json.loads(subprocess.check_output(['node','-e',"const C=require('./public/core.js'),db=JSON.parse(require('fs').readFileSync('/tmp/pubdb.json','utf8'));const st={official:JSON.parse(require('fs').readFileSync('/tmp/pubst.json','utf8')).official};const ids=db.players.filter(p=>p.active).map(p=>p.id).slice(0,8);let d=C.makeDraw(st.official,ids,2);console.log(JSON.stringify({t:d.teams,v:C.violations(st.official,d.teams).length,c:C.violations(st.official,d.teams).map(v=>['אדומים','כחולים'][v.team]+':'+v.level)}))"],stderr=subprocess.DEVNULL))
print('draw violations',dr['v'])
T=dr['t']
fut=(datetime.date.today()+datetime.timedelta(days=3)).isoformat()
ev=api(admin,'POST','/api/evenings',{'date':fut}); eid=[e for e in ev['state']['evenings'] if e['date']==fut][0]['id']
r=api(admin,'POST',f'/api/evenings/{eid}/teams',{'teams':[{'color':'אדומים','pids':T[0]},{'color':'כחולים','pids':T[1]}],'approvedExceptions':dr['c']})
check('state' in r,'teams saved '+str(r.get('error'))); print('save', list(r.keys())[:3], r.get('error'), r.get('violations'))
with sync_playwright() as p:
    b=p.chromium.launch(); mk=lambda: b.new_context(viewport={'width':390,'height':844},locale='he-IL').new_page()
    a=mk(); q=mk()
    for pg in (a,q):
        pg.on('pageerror',lambda e:errs.append('JS '+str(e)))
        pg.on('console',lambda m: errs.append('CON '+m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        pg.on('dialog',lambda d:d.accept())
    q.goto(base+'?k='+pk); q.wait_for_selector('nav.bottom'); t=q.inner_text('body')
    check('הקבוצות מוכנות' not in t and 'שיתוף הקבוצות' not in t and q.locator('.team').count()==0,'player sees no lineup while draft')
    raw=api(pk,'GET','/api/state'); check(eid in json.dumps(raw) and not any(e['id']==eid and e['teams'] for e in raw['evenings']),'API hides draft teams')
    a.goto(base+'?k='+admin); a.wait_for_selector('nav.bottom'); a.click('nav.bottom button:nth-child(3)'); a.wait_for_timeout(300); a.click('.seg >> text=הגרלה'); a.wait_for_timeout(400)
    a.screenshot(path='/tmp/pub_dbg.png',full_page=True); print(a.inner_text('body')[:600])
    a.click('text=אישור סופי של ההגרלה'); a.wait_for_timeout(500)
    at=datetime.datetime.now(ZoneInfo('Asia/Jerusalem'))+datetime.timedelta(seconds=50)
    a.fill('input[data-chg=pd]',at.strftime('%Y-%m-%d')); a.fill('input[data-chg=pt]',at.strftime('%H:%M'))
    a.click('text=קביעת מועד פרסום'); a.wait_for_timeout(600); check(a.locator('text=מתוזמנת לפרסום').count()>=1,'scheduled state shown to admin')
    a.screenshot(path='/tmp/pub_admin.png',full_page=True)
    q.reload(); q.wait_for_selector('nav.bottom'); q.wait_for_timeout(500); t=q.inner_text('body')
    check('הקבוצות מוכנות' in t,'player sees ready screen'); check('שיתוף הקבוצות' not in t and q.locator('.team').count()==0,'no teams before time'); check(re.search(r'\d\d:\d\d:\d\d',t) is not None,'countdown visible')
    q.screenshot(path='/tmp/pub_wait.png',full_page=True)
    deadline=time.time()+150; shown=False
    while time.time()<deadline:
        q.wait_for_timeout(1500)
        if 'שיתוף הקבוצות' in q.inner_text('body'): shown=True; break
    check(shown,'teams revealed automatically at publish time (admin page idle)')
    t=q.inner_text('body'); check('8 משתתפים' in t,'participant count'); check('הגרלה שוויונית' in t,'fairness note')
    w=q.evaluate('document.documentElement.scrollWidth'); check(w<=390,f'overflow {w}')
    q.screenshot(path='/tmp/pub_done.png',full_page=True)
    b.close()
print('ok',len(ok),'errs',errs)
