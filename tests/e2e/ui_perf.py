import json, re, subprocess
from playwright.sync_api import sync_playwright
log=open('/tmp/fl-ui3.log').read(); admin=re.search(r'k=(\w+)',log).group(1)
base='http://localhost:3202/'; errs=[]; ok=[]
def check(c,m): (ok if c else errs).append(m)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},locale='he-IL'); a=ctx.new_page()
    a.on('pageerror',lambda e:errs.append('JS '+str(e)))
    a.on('console',lambda m: errs.append('CON '+m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    a.on('dialog',lambda d:d.accept())
    def ov(n):
        w=a.evaluate('document.documentElement.scrollWidth'); check(w<=390,f'overflow {n}: {w}')
    a.goto(base+'?k='+admin); a.wait_for_selector('nav.bottom')
    # פרופיל שחקן
    a.click('nav.bottom button:nth-child(2)'); a.wait_for_timeout(300); a.locator('.prow, [data-act=player]').first.click(); a.wait_for_timeout(400)
    t=a.inner_text('.modal'); check('מדדי הצלחה' in t,'success metrics card'); check('השילובים המוצלחים ביותר' in t,'best pairs card'); check('טרם נאסף מספיק מידע' in t,'insufficient text shown'); check('NaN' not in t and 'undefined' not in t,'no NaN/undefined in profile')
    ov('profile'); a.screenshot(path='/tmp/p1.png',full_page=True); a.click('.modal .x')
    # סטטיסטיקה > צמדים
    a.click('nav.bottom button:nth-child(4)'); a.wait_for_timeout(300)
    if a.locator('.seg >> text=שילובים').count(): a.click('.seg >> text=שילובים'); a.wait_for_timeout(300); t=a.inner_text('body'); check('NaN' not in t and 'undefined' not in t,'pairs tab clean'); ov('pairs'); a.screenshot(path='/tmp/p2.png',full_page=True)
    else: errs.append('no pairs tab')
    # לשונית מודל (מנהל)
    tabs=a.locator('nav.bottom button').count(); found=False
    for i in range(1,tabs+1):
        if 'מודל' in a.locator(f'nav.bottom button:nth-child({i})').inner_text(): a.click(f'nav.bottom button:nth-child({i})'); found=True; break
    if not found:
        # אולי בתוך מסך הניהול
        a.click('nav.bottom button:last-child'); a.wait_for_timeout(300)
        if a.locator('.seg >> text=מודל').count(): a.click('.seg >> text=מודל'); found=True
    check(found,'model tab reachable')
    if found:
        a.wait_for_timeout(500); t=a.inner_text('body'); check('NaN' not in t and 'undefined' not in t,'model tab clean'); ov('model'); a.screenshot(path='/tmp/p3.png',full_page=True)
        if a.locator('[data-act=loadModel]').count(): a.click('[data-act=loadModel]'); a.wait_for_timeout(700); t=a.inner_text('body'); check('טרם נאסף מספיק מידע' in t,'evaluation honest'); ov('model loaded'); a.screenshot(path='/tmp/p4.png',full_page=True)
    print('ok',len(ok),'errs',errs)
    b.close()
