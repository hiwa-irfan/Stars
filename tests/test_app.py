"""Opens the built app in a real browser with made-up data. The reminder service is replaced with a stand-in.
Run: python3 build.py && python3 tests/test_app.py [folder for pictures]"""
import http.server, json, pathlib, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).parent.parent; PIC = sys.argv[1] if len(sys.argv) > 1 else None
subprocess.run(['node', str(R / 'tests/test_rules.js')], check=True, env={'PATH': '/usr/bin:/usr/local/bin:/opt/node22/bin:' + __import__('os').environ['PATH'], 'TZ': 'Asia/Baghdad'})
root = pathlib.Path(tempfile.mkdtemp()); (root / 'Stars').symlink_to(R)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f'http://127.0.0.1:{srv.server_port}/Stars/'
errs = []; got = []; up = [True]
FAKE = '''(()=>{let s=localStorage.getItem('fake-sub')?1:0;const S={toJSON:()=>({endpoint:'https://fcm.googleapis.com/x',keys:{p256dh:'a',auth:'b'}}),unsubscribe:async()=>{s=0;localStorage.removeItem('fake-sub')}};
PushManager.prototype.getSubscription=async()=>s?S:null;PushManager.prototype.subscribe=async()=>{s=1;localStorage.setItem('fake-sub',1);return S};
Object.defineProperty(Notification,'permission',{get:()=>localStorage.getItem('fake-perm')||'default'});Notification.requestPermission=async()=>{const p=window.PERM||'granted';localStorage.setItem('fake-perm',p);return p}})()'''
def helper(r):
    q = r.request; H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
    if not up[0]: return r.abort()
    if q.method == 'OPTIONS': return r.fulfill(status=204, headers=H)
    p = q.url.split('.dev', 1)[1]
    if q.method == 'POST': got.append((p, json.loads(q.post_data)))
    r.fulfill(status=200, headers=H, json={'key': 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', 'ok': True, 'sent': 201})
with sync_playwright() as p:
    b = p.chromium.launch()
    def ctx(w=390, h=844, **k):
        c = b.new_context(viewport={'width': w, 'height': h}, timezone_id='Asia/Baghdad', **k)
        c.route('https://stars-reminders.hiwa-irfan.workers.dev/**', helper); c.add_init_script(FAKE)
        g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and 'ERR_INTERNET' not in m.text else None)
        g.goto(U); g.evaluate('new Promise(r=>{const f=()=>navigator.serviceWorker.controller?r():setTimeout(f,50);f()})'); g.wait_for_timeout(300); return c, g
    tab = lambda g, v: (g.click(f'nav [data-v={v}]'), g.wait_for_timeout(280))
    def add(g, name, first=False):
        g.click('#first' if first else '#plus'); g.fill('#fName', name); g.click('#ok')
    def shot(g, n, full=False):
        if PIC: g.wait_for_timeout(200); g.screenshot(path=f'{PIC}/{n}.png', full_page=full)
    # Every page at three sizes
    for name, w, h in [('phone', 390, 844), ('small', 360, 640), ('desk', 1280, 860)]:
        c, g = ctx(w, h); assert g.locator('#none').is_visible()
        shot(g, name + '-start'); g.click('#look'); assert g.locator('.big').count()
        for v in ['today', 'year', 'habits', 'settings']:
            tab(g, v); o = g.evaluate('document.documentElement.scrollWidth-innerWidth')
            if o > 0: errs.append(f'{name} {v} is {o} too wide')
            shot(g, f'{name}-{v}', name == 'phone')
        for f in ['Lalezar', 'Google Sans']: assert g.evaluate(f'document.fonts.check("16px \\"{f}\\"")')
        tab(g, 'habits'); g.click('.hab >> nth=0'); g.wait_for_timeout(900); shot(g, name + '-one'); n = g.locator('#oPat .p,#oPat .q').count(); assert n == 61, n; g.click('#oClose'); g.click('.hab >> nth=3'); g.wait_for_timeout(800); shot(g, name + '-one-part'); n = g.locator('#oPat .p,#oPat .q').count(); assert 5 < n < 61; g.click('#oEdit'); g.wait_for_timeout(250); shot(g, name + '-edit'); g.click('#cancel'); c.close()
    # Own habits, hostile and Kurdish names, saving, offline
    c, g = ctx(); add(g, '<img src=x onerror=alert(1)>', True); add(g, 'خوێندنەوە'); shot(g, 'kurdish')
    assert g.locator('.big').count() == 2 and not g.locator('.big img').count()
    assert g.locator('#ask').is_visible(); g.click('.big >> nth=0')
    c.set_offline(True); g.reload(); g.wait_for_timeout(300)
    assert g.get_attribute('.big >> nth=0', 'aria-pressed') == 'true'; add(g, 'Offline'); g.reload(); assert g.locator('.big').count() == 3; c.set_offline(False)
    # Reminders on: only what's needed is sent
    assert not got; g.click('#askYes'); g.wait_for_timeout(500); s = [x for x in got if x[0] == '/save'][-1][1]
    assert s['tz'] == 'Asia/Baghdad' and len(s['habits']) == 3 and len(s['done']) == 1 and set(s['habits'][0]) == {'id', 'name', 'time', 'from', 'days', 'remind', 'cue'}
    g.click('.big >> nth=1'); g.wait_for_timeout(1700); assert len(got[-1][1]['done']) == 2
    tab(g, 'settings'); assert g.locator('#rtag').inner_text() == 'On'; g.click('#try'); g.wait_for_timeout(300); assert got[-1][0] == '/test'; shot(g, 'reminders-on', True)
    # A star lit from a notification, through the service worker's box
    tab(g, 'today'); k = g.get_attribute('.big >> nth=2', 'data-k')
    g.evaluate('''k=>new Promise(ok=>{const r=indexedDB.open('stars',1);r.onsuccess=()=>{const t=r.result.transaction('lit','readwrite');t.objectStore('lit').put(1,k);t.oncomplete=()=>{r.result.close();ok()}}})''', k)
    g.reload(); g.wait_for_timeout(400); assert g.get_attribute('.big >> nth=2', 'aria-pressed') == 'true'
    # Changes made while the service can't be reached are sent later
    up[0] = False; g.click('.big >> nth=0'); g.wait_for_timeout(1600); n = len(got); up[0] = True; g.reload(); g.wait_for_timeout(700); assert len(got) > n and len(got[-1][1]['done']) == 2
    # Off, without internet: it's still deleted at the next chance
    tab(g, 'settings'); up[0] = False; g.click('#remind'); g.wait_for_timeout(400); up[0] = True; g.reload(); g.wait_for_timeout(600); assert got[-1][0] == '/off'
    # Said no
    g.evaluate("window.PERM='denied'"); tab(g, 'settings'); g.click('#remind'); g.wait_for_timeout(300); assert g.locator('#rtag').inner_text() == 'Off' and g.locator('#rwhy').is_visible()
    # Delete, undo, restore, and stars come back with it
    tab(g, 'habits'); g.click('.hab >> nth=1'); g.click('#oEdit'); g.click('#del'); assert g.locator('.hab').count() == 2; tab(g, 'settings'); g.click('[data-b]'); tab(g, 'today'); assert g.locator('.big').count() == 3 and g.locator('.big.on').count() == 2
    # A copy out and back in, and a wrong file
    tab(g, 'settings')
    with g.expect_download() as d: g.click('#out')
    f = d.value.path(); before = json.loads(pathlib.Path(f).read_text()); assert len(before['habits']) == 3
    g.set_input_files('#file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"habits":5}'}); g.wait_for_timeout(200); assert 'Nothing changed' in g.locator('#toast').inner_text()
    bad = {**before, 'habits': before['habits'] + [{'id': '"><b>', 'name': 'x'}], 'set': {'theme': '__proto__', 'own': {'bg': 'red'}}}
    g.set_input_files('#file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps(bad).encode()}); g.wait_for_timeout(200); tab(g, 'today'); assert g.locator('.big').count() == 3
    # Two windows of the app stay the same
    g2 = c.new_page(); g2.goto(U); g.click('.big >> nth=0'); g2.wait_for_timeout(300); assert g2.locator('.big.on').count() == g.locator('.big.on').count()
    # Something unreadable is put aside, not written over
    g2.close(); g.evaluate("localStorage.setItem('stars-app-1','{broken')"); g.reload(); g.wait_for_timeout(300); assert g.evaluate("Object.keys(localStorage).some(k=>k.startsWith('stars-app-1-unread-'))"); c.close()
    # Themes stay after opening again
    for t in ['snow', 'night', 'pome', 'sky', 'own']:
        c, g = ctx(); g.click('#look'); tab(g, 'settings'); g.click(f'[data-th={t}]'); x = 'getComputedStyle(document.body).backgroundColor'; g.wait_for_timeout(450); a = g.evaluate(x); tab(g, 'today'); g.reload(); g.wait_for_timeout(300); assert g.evaluate(x) == a; shot(g, 't-' + t); c.close()
    # Years of stars stay quick
    c, g = ctx(); ms = g.evaluate('''()=>{const h=[],d={};for(let i=0;i<20;i++){h.push({id:'h'+i,name:'Habit '+i,time:'10:00',from:'2022-01-01',days:[0,1,2,3,4,5,6],c:i%10,enough:5,late:1,remind:0});for(let s='2022-01-01';s<'2027-01-01';s=Stars.plus(s,1))if((i+s.charCodeAt(9))%3)d['h'+i+'|'+s]=true}localStorage.setItem('stars-app-1',JSON.stringify({v:1,habits:h,done:d,bin:[],set:{}}))}'''); g.reload(); g.wait_for_timeout(500)
    ms = g.evaluate("()=>{const t=performance.now();document.querySelector('nav [data-v=year]').click();return performance.now()-t}"); tap = g.evaluate("()=>{document.querySelector('nav [data-v=today]').click();const t=performance.now();document.querySelector('.big').click();return performance.now()-t}"); print('5 years, 20 habits: year view', round(ms), 'ms, one tap', round(tap), 'ms'); c.close()
    # Random taps
    c, g = ctx(); g.evaluate('''async()=>{HTMLInputElement.prototype.click=function(){this.type!=='file'&&this.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))};let r=5;const n=()=>(r=r*16807%2147483647)/2147483647,one=document.getElementById('one'),dlg=document.getElementById('dlg');for(let i=0;i<1500;i++){const L=[...(dlg.open?dlg:one.open?one:document).querySelectorAll('button:not(#out),input[type=checkbox]')].filter(e=>e.offsetParent!==null&&!e.disabled);if(L.length)L[Math.floor(n()*L.length)].click();if(i%50==0)await new Promise(r=>setTimeout(r))}}'''); c.close()
    b.close()
assert not errs, errs
print('app ok')
