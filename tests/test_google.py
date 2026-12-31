"""Sign-in, syncing two devices and the calendar, against a stand-in for Google. Made-up data only.
Run: python3 build.py && python3 tests/test_google.py [folder for pictures]"""
import datetime as dt, hashlib, http.server, json, pathlib, re, sys, tempfile, threading
from urllib.parse import urlparse, parse_qs, unquote
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).parent.parent; PIC = sys.argv[1] if len(sys.argv) > 1 else None
root = pathlib.Path(tempfile.mkdtemp()); (root / 'Stars').symlink_to(R)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f'http://127.0.0.1:{srv.server_port}/Stars/'; UTC = dt.timezone.utc; BAG = dt.timezone(dt.timedelta(hours=3))
H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
class Google:
    def __init__(g): g.files = {}; g.cals = {}; g.n = 0; g.down = False; g.revoked = False; g.scope = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/calendar.app.created'; g.log = []
    def helper(g, r):
        q = r.request; p = urlparse(q.url).path
        if q.method == 'OPTIONS': return r.fulfill(status=204, headers=H)
        if p == '/client': return r.fulfill(headers=H, json={'client': 'test-client'})
        if p == '/token':
            b = json.loads(q.post_data)
            if g.revoked: return r.fulfill(status=400, headers=H, json={'error': 'invalid_grant'})
            return r.fulfill(headers=H, json={'access_token': 'at', 'expires_in': 3600, 'scope': g.scope, **({'refresh_token': 'rt'} if b['kind'] == 'code' else {})})
        r.fulfill(headers=H, json={'ok': True})
    def login(g, r):
        q = parse_qs(urlparse(r.request.url).query); assert q['redirect_uri'] == [U] and q['code_challenge_method'] == ['S256']
        r.fulfill(status=302, headers={'Location': U + '?state=' + q['state'][0] + '&code=c1'})
    def api(g, r):
        q = r.request; u = urlparse(q.url); a = {k: v[0] for k, v in parse_qs(u.query).items()}; p = unquote(u.path); m = q.method
        if m == 'OPTIONS': return r.fulfill(status=204, headers=H)
        if g.down: return r.abort()
        g.log.append((m, p)); ok = lambda j: r.fulfill(headers=H, json=j); no = lambda s: r.fulfill(status=s, headers=H, json={}); raw = q.post_data
        if p == '/drive/v3/about': return ok({'user': {'emailAddress': 'someone@example.com'}})
        if p == '/drive/v3/files' and m == 'GET': return ok({'files': [{'id': i, 'md5Checksum': hashlib.md5(b.encode()).hexdigest()} for i, b in g.files.items()]})
        if p == '/drive/v3/files': g.n += 1; g.files[f'f{g.n}'] = ''; return ok({'id': f'f{g.n}'})
        x = re.match(r'/(?:upload/)?drive/v3/files/(\w+)$', p)
        if x:
            if m == 'GET': return r.fulfill(headers=H, body=g.files[x[1]])
            if m == 'DELETE': g.files.pop(x[1]); return r.fulfill(status=204, headers=H)
            g.files[x[1]] = raw; return ok({'md5Checksum': hashlib.md5(raw.encode()).hexdigest()})
        if p == '/calendar/v3/calendars': g.n += 1; g.cals[f'c{g.n}@x'] = {}; return ok({'id': f'c{g.n}@x'})
        x = re.match(r'/calendar/v3/calendars/([^/]+)(?:/events(?:/(\w+))?)?$', p); c = g.cals.get(x[1])
        if c is None: return no(404)
        if '/events' not in p: del g.cals[x[1]]; return r.fulfill(status=204, headers=H)
        if m == 'POST':
            e = json.loads(raw); assert re.fullmatch('[a-v0-9]{5,}', e['id']), e['id']
            if e['id'] in c: return no(409)
            c[e['id']] = {**e, 'status': 'confirmed', 'ex': {}}; return ok(e)
        if x[2]:
            i, _, w = x[2].partition('_')
            if i not in c: return no(404)
            if m == 'DELETE': c[i]['status'] = 'cancelled'; return r.fulfill(status=204, headers=H)
            (c[i]['ex'].setdefault(w, {}) if w else c[i]).update(json.loads(raw)); return ok({})
        if a.get('singleEvents') == 'true': return ok({'items': [y for e in c.values() if e['status'] != 'cancelled' for y in g.expand(e, a['timeMin'], a['timeMax'])]})
        return ok({'items': [{k: v for k, v in e.items() if k != 'ex'} for e in c.values()]})
    def expand(g, e, lo, hi):
        P = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00')); lo, hi = P(lo), P(hi); rule = e['recurrence'][0]; days = re.search('BYDAY=([^;]+)', rule)[1].split(','); un = re.search(r'UNTIL=(\w+)', rule)
        un = dt.datetime.strptime(un[1], '%Y%m%dT%H%M%SZ').replace(tzinfo=UTC) if un else hi; t = dt.datetime.fromisoformat(e['start']['dateTime']).replace(tzinfo=BAG)
        while t < min(hi, un + dt.timedelta(seconds=1)):
            if t > lo and ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'][t.weekday()] in days:
                k = t.astimezone(UTC).strftime('%Y%m%dT%H%M%SZ'); s = {'dateTime': t.isoformat(), 'timeZone': 'Asia/Baghdad'}
                yield {**{a: b for a, b in e.items() if a not in ('ex', 'recurrence')}, 'id': e['id'] + '_' + k, 'recurringEventId': e['id'], 'start': s, 'originalStartTime': s, **e['ex'].get(k, {})}
            t += dt.timedelta(days=1)
    def live(g): return [e for c in g.cals.values() for e in c.values() if e['status'] != 'cancelled' and 'UNTIL' not in e['recurrence'][0]]
G = Google(); errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def device():
        c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Baghdad')
        c.route('https://stars-reminders.hiwa-irfan.workers.dev/**', G.helper); c.route('https://www.googleapis.com/**', G.api); c.route('https://accounts.google.com/**', G.login); c.route('https://oauth2.googleapis.com/**', lambda r: r.fulfill(body=''))
        g = c.new_page(); g.clock.install(time=dt.datetime(2027, 1, 6, 15, 0, tzinfo=UTC)); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(U); g.wait_for_timeout(400); return g
    tab = lambda g, v: g.click(f'nav [data-v={v}]')
    def tick(g, ms=3500): g.clock.run_for(ms); g.wait_for_timeout(500); g.clock.run_for(2000); g.wait_for_timeout(500)
    def sync(g): tab(g, 'settings'); g.click('#gsync'); tick(g, 100)
    def login(g): tab(g, 'settings'); g.click('#gin'); g.wait_for_timeout(1200); tick(g)
    def add(g, name, time='20:00', first=False): tab(g, 'today'); g.click('#first' if first else '#plus'); g.fill('#fName', name); g.fill('#fTime', time); g.click('#ok')
    shot = lambda g, n: PIC and (g.wait_for_timeout(200), g.screenshot(path=f'{PIC}/{n}.png', full_page=True))
    names = lambda g: (tab(g, 'habits'), g.locator('.hab b').all_inner_texts())[1]
    star = lambda g, n: (tab(g, 'today'), g.locator('.big', has_text=n))[1]
    lit = lambda g, n: star(g, n).get_attribute('aria-pressed') == 'true'
    A = device(); add(A, 'Read', first=True); add(A, 'Late', '00:30'); star(A, 'Read').click(); login(A)
    assert '?' not in A.url and len(G.files) == 1; tab(A, 'settings'); assert 'someone@example.com' in A.locator('#gsay').inner_text(), A.locator('#gsay').inner_text(); shot(A, 'google')
    # A second device with its own habit: both end up with everything
    B = device(); add(B, 'Walk', first=True); login(B); sync(A); assert sorted(names(A)) == sorted(names(B)) == ['Late', 'Read', 'Walk']; assert lit(B, 'Read')
    star(B, 'Read').click(); tick(B); sync(A); assert not lit(A, 'Read')
    # Nothing new means nothing is sent
    sync(A); sync(B); G.log.clear(); sync(A); assert not [x for x in G.log if x[0] != 'GET'], G.log
    # Calendar on
    tab(A, 'settings'); A.click('#gcal', force=True); tick(A); assert len(G.cals) == 1 and sorted(e['summary'] for e in G.live()) == ['Late', 'Read', 'Walk']
    ev = lambda n: next(e for e in G.live() if e['summary'] == n)
    assert ev('Read')['start']['dateTime'] == '2027-01-06T20:00:00' and ev('Late')['start']['dateTime'] == '2027-01-07T00:30:00'; sync(B); assert len(G.cals) == 1 and len(G.live()) == 3
    # Star to tick, tick to star, for the evening before too
    star(A, 'Read').click(); tick(A); assert ev('Read')['ex']['20270106T170000Z']['summary'] == '✓ Read'
    ev('Late')['ex']['20270106T213000Z'] = {'summary': '✓ Late'}; sync(B); assert lit(B, 'Late') and lit(B, 'Read'); sync(A); assert lit(A, 'Late')
    ev('Read')['ex']['20270106T170000Z'] = {'summary': 'Read'}; sync(A); assert not lit(A, 'Read'); sync(B); assert not lit(B, 'Read') and ev('Read')['ex']['20270106T170000Z']['summary'] == 'Read'
    star(B, 'Late').click(); tick(B); sync(A); assert not lit(A, 'Late') and ev('Late')['ex']['20270106T213000Z']['summary'] == 'Late'
    # Next day, then a new time: the old series ends yesterday, with its past, and a new one begins
    star(A, 'Read').click(); tick(A); old = ev('Read')['id']
    for g in (A, B): g.clock.run_for(86400000); g.wait_for_timeout(400)
    tab(A, 'habits'); A.locator('.hab', has_text='Read').click(); A.click('#oEdit'); assert A.locator('#fCalw').is_visible(); A.fill('#fTime', '19:00'); A.click('#ok'); tick(A)
    c = next(iter(G.cals.values())); assert 'UNTIL=20270106T205959Z' in c[old]['recurrence'][0] and ev('Read')['start']['dateTime'] == '2027-01-07T19:00:00' and ev('Read')['id'] != old
    sync(B); assert len([e for e in G.live() if e['summary'] == 'Read']) == 1
    # Delete and undo
    tab(A, 'habits'); A.locator('.hab', has_text='Walk').click(); A.click('#oEdit'); A.click('#del'); tick(A); assert len(G.live()) == 2; sync(B); assert 'Walk' not in names(B)
    tab(B, 'settings'); B.click('[data-b]'); tick(B); assert len(G.live()) == 3; sync(A); assert 'Walk' in names(A)
    # A series deleted in Google stays away, the habit stays here
    ev('Walk')['status'] = 'cancelled'; sync(A); sync(B); sync(A); assert len(G.live()) == 2 and 'Walk' in names(A)
    # No internet, then back
    G.down = True; star(A, 'Read').click(); tick(A); tab(A, 'settings'); assert A.locator('#gtag').inner_text() == 'Not synced'; G.down = False; sync(A); sync(B); assert lit(B, 'Read')
    # A copy in Drive that can't be read is left alone
    f = next(iter(G.files)); keep = G.files[f]; G.files[f] = '{broken'; star(A, 'Read').click(); tick(A); assert G.files[f] == '{broken'; G.files[f] = keep; sync(A); sync(B); assert not lit(B, 'Read')
    # The whole calendar deleted in Google
    G.cals.clear(); sync(A); assert not A.locator('#gcal').is_checked() and not G.cals; sync(B); assert not B.locator('#gcal').is_checked() and not G.cals
    # Off, with the calendar deleted on request
    B.click('#gcal', force=True); tick(B); assert len(G.cals) == 1; B.click('#gcal', force=True); B.click('#toast button'); B.wait_for_timeout(400); assert not G.cals
    # Signed out by Google, and by hand
    G.revoked = True; A.clock.run_for(7200000); A.wait_for_timeout(300); sync(A); assert 'signed you out' in A.locator('#gsay').inner_text() and A.locator('#gin').is_visible(); G.revoked = False
    B.click('#gout'); B.wait_for_timeout(300); assert B.locator('#gin').is_visible() and len(names(B)) == 3
    # Said no to a permission
    G.scope = 'https://www.googleapis.com/auth/drive.appdata'; C = device(); login(C); assert C.locator('#gcal').is_disabled() if (tab(C, 'settings'), True)[1] else 0
    b.close()
assert not errs, errs
print('google ok')
