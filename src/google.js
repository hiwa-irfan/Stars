/* Google sign-in, the hidden file in Drive that keeps devices the same, and the calendar.
   The app asks for two narrow permissions: its own hidden folder in Drive, and calendars that it made itself. */
{
const HELP = (window.STARS && window.STARS.reminders) || '', HOME = location.origin + ((window.STARS && window.STARS.path) || location.pathname);
const DRIVE = 'https://www.googleapis.com/auth/drive.appdata', CAL = 'https://www.googleapis.com/auth/calendar.app.created', TICK = '✓ ';
const D3 = 'https://www.googleapis.com/drive/v3/', C3 = 'https://www.googleapis.com/calendar/v3/calendars';
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} return null; };
const kv = async (mode, f) => { const d = await new Promise((ok, no) => { const r = indexedDB.open('stars', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('lit'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); try { return await new Promise((ok, no) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = () => b64(crypto.getRandomValues(new Uint8Array(32))), sec = (before = 0) => Math.max(Math.floor(Date.now() / 1000), (+before || 0) + 1);
const oops = code => Object.assign(new Error(code), { code });
let app, auth = null, at = '', exp = 0, timer = 0, running = false, again = false, client = LS('stars-client') || '';
const info = { busy: false, last: +LS('stars-synced') || 0, err: '' };

/* ---------- sign-in ---------- */
async function ask(body) {
  let r; try { r = await fetch(HELP + '/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw oops('net'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw oops(j.error === 'invalid_grant' ? 'auth' : 'net');
  return j;
}
async function token() {
  if (at && Date.now() < exp) return at;
  if (!auth) throw oops('auth');
  const j = await ask({ kind: 'refresh', token: auth.rt });
  at = j.access_token; exp = Date.now() + (j.expires_in - 90) * 1000; return at;
}
async function signIn() {
  if (!client) return;
  const v = rnd(), s = rnd(); LS('stars-pkce', JSON.stringify({ v, s }));
  const q = new URLSearchParams({ client_id: client, redirect_uri: HOME, response_type: 'code', scope: DRIVE + ' ' + CAL, state: s, code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' });
  if (auth && auth.email) q.set('login_hint', auth.email);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
/* Back from Google, with a code that is exchanged for a sign-in */
async function back() {
  const q = new URLSearchParams(location.search); if (!q.get('state')) return;
  history.replaceState(null, '', location.pathname);
  let p = {}; try { p = JSON.parse(LS('stars-pkce') || '{}'); } catch {} LS('stars-pkce', null);
  if (!p.s || p.s !== q.get('state')) return;
  if (!q.get('code')) return app.say('You’re not signed in. Nothing changed.');
  try {
    const j = await ask({ kind: 'code', code: q.get('code'), verifier: p.v });
    if (!j.refresh_token) throw oops('auth');
    if (!String(j.scope).includes(DRIVE)) return app.say('The app needs its own hidden folder in Google Drive to keep your stars the same everywhere. Sign in again and leave that box ticked.');
    at = j.access_token; exp = Date.now() + (j.expires_in - 90) * 1000; auth = { rt: j.refresh_token, cal: j.scope.includes(CAL), email: '' };
    LS('stars-md5', null); await kv('readwrite', o => o.put(auth, 'google')); info.err = ''; app.draw(); app.say('You’re signed in.');
    try { auth.email = (await api(D3 + 'about?fields=user(emailAddress)')).user.emailAddress; await kv('readwrite', o => o.put(auth, 'google')); } catch {}
  } catch (e) { app.say(e.code === 'net' ? 'Couldn’t finish signing in. Check your internet and try again.' : 'Signing in didn’t work. Try again.'); }
}
async function signOut() {
  const rt = auth && auth.rt; auth = null; at = ''; info.last = 0; info.err = ''; for (const k of ['stars-md5', 'stars-synced', 'stars-cal-base']) LS(k, null);
  await kv('readwrite', o => o.delete('google')).catch(() => {});
  if (rt) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: rt }) }).catch(() => {});
  app.draw();
}
async function api(url, o = {}, second) {
  const t = await token(); let r;
  try { r = await fetch(url, { method: o.method || 'GET', body: o.raw || (o.body && JSON.stringify(o.body)), headers: { Authorization: 'Bearer ' + t, ...(o.raw || o.body ? { 'Content-Type': o.type || 'application/json' } : {}) } }); } catch { throw oops('net'); }
  if (r.status === 401 && !second) { at = ''; return api(url, o, true); }
  if (r.status === 404 || r.status === 410) throw oops('gone'); if (r.status === 409) throw oops('taken'); if (r.status === 401) throw oops('auth');
  if (!r.ok) throw oops(r.status === 403 && /insufficient/i.test(await r.text().catch(() => '')) ? 'scope' : 'net');
  if (r.status === 204) return null;
  return o.text ? r.text() : r.json();
}

/* ---------- the same stars on every device ---------- */
async function files() {
  const list = (await api(D3 + 'files?' + new URLSearchParams({ spaces: 'appDataFolder', q: "name='stars.json'", fields: 'files(id,md5Checksum)', orderBy: 'createdTime', pageSize: '20' }))).files;
  const known = LS('stars-md5'); let remote = null;
  if (list.length !== 1 || list[0].md5Checksum !== known) for (const f of list) {
    let o = null; try { o = app.tidy(JSON.parse(await api(D3 + 'files/' + f.id + '?alt=media', { text: true }))); } catch (e) { if (e.code) throw e; }
    if (!o) throw oops('file'); // Never write over something that can't be read
    remote = remote ? Merge.combine(remote, o) : o;
  }
  if (remote) { const st = app.get(), was = Merge.pack(st), next = Merge.combine(st, remote); if (Merge.pack(next) !== was) app.put(next); }
  const now = Merge.pack(app.get());
  if (list.length && !remote && LS('stars-sent') === String(now.length) + quick(now)) return;
  if (list.length !== 1 || !remote || Merge.pack(remote) !== now) {
    const id = list.length ? list[0].id : (await api(D3 + 'files?fields=id', { method: 'POST', body: { name: 'stars.json', parents: ['appDataFolder'] } })).id;
    const f = await api('https://www.googleapis.com/upload/drive/v3/files/' + id + '?uploadType=media&fields=md5Checksum', { method: 'PATCH', raw: now });
    LS('stars-md5', f.md5Checksum);
    for (const x of list.slice(1)) await api(D3 + 'files/' + x.id, { method: 'DELETE' }).catch(() => {}); // Two devices signed in at the same moment. Both are in the first file now.
  } else LS('stars-md5', list[0].md5Checksum);
  LS('stars-sent', String(now.length) + quick(now));
}
const quick = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(16); };

/* ---------- calendar ---------- */
const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone, BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const url = (id, rest = '') => C3 + '/' + encodeURIComponent(id) + '/events' + rest;
const late = (time, st) => +time.slice(0, 2) < st.set.dayEnd ? 1 : 0; // After midnight still belongs to the evening before
const evId = h => 'st' + [...h.id].map(c => c.charCodeAt(0).toString(16)).join('') + 'r' + (h.rev || 0);
const sig = (h, st) => quick([h.name, h.cue, h.time, h.days, late(h.time, st)].join('|'));
function series(h, st) {
  let d = [h.since || h.from, st.cal.from].sort()[1]; while (!h.days.includes(Stars.dow(d))) d = Stars.plus(d, 1);
  const k = late(h.time, st); d = Stars.plus(d, k);
  const [H, M] = h.time.split(':').map(Number), e = H * 60 + M + 30, two = n => String(n).padStart(2, '0');
  return { summary: h.name, description: (h.cue ? 'Right after ' + h.cue + '.\n' : '') + 'From Everyday stars. Put ✓ in front of the title to light the star.', start: { dateTime: d + 'T' + h.time + ':00', timeZone: TZ() }, end: { dateTime: Stars.plus(d, e >= 1440 ? 1 : 0) + 'T' + two(Math.floor(e / 60) % 24) + ':' + two(e % 60) + ':00', timeZone: TZ() },
    recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=' + h.days.map(x => BY[(x + k) % 7]).join(',')], transparency: 'transparent', reminders: { useDefault: false, overrides: [] }, extendedProperties: { private: { star: h.id, sig: sig(h, st) } } };
}
async function all(id, q) { const out = []; let p = ''; do { const r = await api(url(id, '?' + new URLSearchParams({ maxResults: '250', ...q, ...(p ? { pageToken: p } : {}) }))); out.push(...(r.items || [])); p = r.nextPageToken; } while (p); return out; }
const localDay = (ms, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return [p.year + '-' + p.month + '-' + p.day, +p.hour]; };
async function calendar() {
  let st = app.get(); if (!st.cal.on) return;
  if (!st.cal.id) {
    const c = await api(C3, { method: 'POST', body: { summary: 'Everyday stars', description: 'Made by the Everyday stars app.', timeZone: TZ() } });
    st = app.get(); app.put({ ...st, cal: { on: true, id: c.id, from: Stars.today(new Date(), st.set.dayEnd), u: sec(st.cal.u) } }); await files(); st = app.get();
  }
  const id = st.cal.id, t = Stars.today(new Date(), st.set.dayEnd), min = new Date(Date.now() - 15 * 864e5).toISOString();
  const have = new Map((await all(id, { showDeleted: 'true', timeMin: min })).filter(e => !e.recurringEventId).map(e => [e.id, e]));
  st = app.get(); const want = new Map(st.habits.filter(h => h.cal !== false).map(h => [evId(h), h])), dropped = [];
  for (const [e, h] of want) {
    const x = have.get(e);
    if (x && x.status === 'cancelled') { dropped.push(h.id); continue; }
    try { if (!x) await api(url(id), { method: 'POST', body: { id: e, ...series(h, st) } }); else if ((x.extendedProperties?.private || {}).sig !== sig(h, st)) await api(url(id, '/' + e), { method: 'PATCH', body: series(h, st) }); }
    catch (err) { if (err.code === 'taken') dropped.push(h.id); else throw err; }
  }
  // Someone deleted the whole series in their calendar: that habit stays out of it from now on
  if (dropped.length) { st = app.get(); app.put({ ...st, habits: st.habits.map(h => dropped.includes(h.id) ? { ...h, cal: false, u: sec(h.u) } : h) }); again = true; }
  // Habits that were deleted, changed or left out: the past stays, the rest goes
  for (const [e, x] of have) {
    const p = x.extendedProperties?.private || {}; if (want.has(e) || !p.star || x.status === 'cancelled' || p.sig === 'ended') continue;
    if (Date.parse(x.start.dateTime) >= +Stars.at(t, '00:00', 0)) await api(url(id, '/' + e), { method: 'DELETE' }).catch(err => { if (err.code !== 'gone') throw err; });
    else await api(url(id, '/' + e), { method: 'PATCH', body: { recurrence: [x.recurrence[0].replace(/;UNTIL=[^;]*/, '') + ';UNTIL=' + new Date(+Stars.at(t, '00:00', 0) - 1000).toISOString().replace(/[-:]|\.\d+/g, '')], extendedProperties: { private: { ...p, sig: 'ended' } } } });
  }
  // Ticks, both ways. "base" is what the calendar said last time, which shows which side changed since.
  let base = {}; try { base = JSON.parse(LS('stars-cal-base') || '{}'); } catch {}
  const next = {}, push = [], lit = {};
  const seen = await all(id, { singleEvents: 'true', timeMin: min, timeMax: new Date(Date.now() + 864e5).toISOString() });
  st = app.get();
  for (const x of seen) {
    const h = st.habits.find(q => q.id === x.extendedProperties?.private?.star), o = x.originalStartTime || x.start; if (!h || !o.dateTime) continue;
    let [d, hour] = localDay(Date.parse(o.dateTime), o.timeZone || x.start.timeZone || TZ()); if (hour < st.set.dayEnd) d = Stars.plus(d, -1); if (d > t) continue;
    const k = h.id + '|' + d, raw = String(x.summary || ''), on = raw.trimStart().startsWith('✓'), mine = !!st.done[k];
    const v = base[k] === undefined ? (st.off[k] ? false : on || mine) : on !== !!base[k] ? on : mine;
    if (v !== mine) lit[k] = v; if (v !== on) push.push([x.id, k, v, raw.replace(/^\s*✓\s*/, '')]); else next[k] = on ? 1 : 0;
    if (v !== on && base[k] !== undefined) next[k] = base[k];
  }
  if (Object.keys(lit).length) { st = app.get(); const done = { ...st.done }, off = { ...st.off }; for (const k in lit) if (lit[k]) { done[k] = sec(off[k]); delete off[k]; } else { off[k] = sec(done[k]); delete done[k]; } app.put({ ...st, done, off }); again = true; }
  try { for (const [e, k, v, title] of push) { await api(url(id, '/' + e), { method: 'PATCH', body: { summary: (v ? TICK : '') + title } }); next[k] = v ? 1 : 0; } } finally { LS('stars-cal-base', JSON.stringify(next)); }
}

async function sync() {
  if (!auth || app.get().sample) return; if (running) { again = true; return; }
  const go = async () => {
    running = true; info.busy = true; app.status();
    try {
      do { again = false; await files(); if (auth.cal) await calendar(); } while (again && auth);
      info.err = ''; info.last = Date.now(); LS('stars-synced', String(info.last));
    } catch (e) {
      if (!auth) return;
      if (e.code === 'gone' && app.get().cal.on) { const st = app.get(); LS('stars-cal-base', null); app.put({ ...st, cal: { on: false, id: '', from: '', u: sec(st.cal.u) } }); app.say('The Everyday stars calendar isn’t there any more, so the link is off. You can turn it on again in Settings.'); again = true; }
      else { info.err = e.code || 'net'; if (!e.code) console.warn(e); }
    } finally { running = false; info.busy = false; app.status(); }
    if (again) later(1500);
  };
  // Two windows of the app take turns
  return navigator.locks ? navigator.locks.request('stars-sync', go) : go();
}
const later = (ms = 2500) => { clearTimeout(timer); timer = setTimeout(sync, ms); };
window.Google = {
  info, signIn, signOut, sync,
  state: () => auth ? 'in' : client ? 'out' : 'none',
  email: () => auth ? auth.email : '', canCal: () => !!auth && auth.cal,
  changed() { if (auth) later(); },
  async calendarOn(on) { const st = app.get(); LS('stars-cal-base', null); app.put({ ...st, cal: on ? { on: true, id: '', from: '', u: sec(st.cal.u) } : { on: false, id: '', from: '', u: sec(st.cal.u) } }); if (on) await sync(); else later(500); return st.cal.id; },
  async removeCalendar(id) { try { await api(C3 + '/' + encodeURIComponent(id), { method: 'DELETE' }); return true; } catch (e) { return e.code === 'gone'; } },
  async start(hooks) {
    app = hooks; if (!HELP) return;
    try { auth = await kv('readonly', o => o.get('google')) || null; } catch {}
    try { const j = await (await fetch(HELP + '/client')).json(); if (typeof j.client === 'string') { client = j.client; LS('stars-client', client || null); } } catch {}
    await back(); app.draw(); sync();
    setInterval(() => { if (!document.hidden) sync(); }, 120000);
    addEventListener('online', () => later(500)); document.addEventListener('visibilitychange', () => { if (!document.hidden) later(300); });
  }
};
}
