/* Turns reminders on and off for this device, and tells the reminder service what to send.
   The service gets habit names, days, times and recent stars. Never the whole history. */
{
const URL0 = (window.STARS && window.STARS.reminders) || '';
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} return null; };
/* A small box shared with the service worker, which can't read localStorage */
const box = () => new Promise((ok, no) => { const r = indexedDB.open('stars', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('lit'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (store, mode, f) => { const d = await box(); try { return await new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const post = async (path, body, keep) => { const r = await fetch(URL0 + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: !!keep }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); };
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const copy = st => ({ ...st, set: { ...st.set } }); // so that a later change can be told from an earlier one
let timer = 0, cur = null, busy = null;
const sub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
async function send(keep) {
  clearTimeout(timer); timer = 0; const st = cur, id = LS('stars-device'); if (!st || !id || !st.set.remind) return false;
  const s = await sub(); if (!s) return false;
  const from = Stars.plus(Stars.today(new Date(), st.set.dayEnd), -2), done = Object.keys(st.done).filter(k => st.done[k] && k.split('|')[1] >= from && st.habits.some(h => k.startsWith(h.id + '|')));
  const habits = st.habits.slice(0, 60).map(h => ({ id: h.id, name: h.name, time: h.time, from: h.from, days: h.days, remind: h.remind, cue: h.cue || '' }));
  LS('stars-unsent', '1');
  await post('/save', { id, sub: s.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, habits, done, set: { dayEnd: st.set.dayEnd, weekStart: st.set.weekStart, evening: st.set.evening, eveningAt: st.set.eveningAt } }, keep);
  if (cur === st && !timer) LS('stars-unsent', null);
  return true;
}
async function drop() { const id = LS('stars-device'); try { const s = await sub(); if (s) await s.unsubscribe(); } catch {} if (id) { await post('/off', { id }); LS('stars-device', null); LS('stars-off', null); await tx('kv', 'readwrite', o => o.delete('device')).catch(() => {}); } }
window.Reminders = {
  apple,
  state() {
    if (!URL0) return 'helper';
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return apple && !navigator.standalone ? 'home' : 'none';
    return Notification.permission === 'denied' ? 'blocked' : 'ok';
  },
  async on(st) {
    // Permission first and by itself: iPhones only show the question straight after a tap
    if (await Notification.requestPermission() !== 'granted') return 'no';
    try {
      const { key } = await (await fetch(URL0 + '/key')).json(), pm = (await navigator.serviceWorker.ready).pushManager;
      const old = await pm.getSubscription(); if (old) await old.unsubscribe();
      await pm.subscribe({ userVisibleOnly: true, applicationServerKey: un64(key) });
      const id = LS('stars-device') || crypto.randomUUID(); LS('stars-device', id); LS('stars-off', null); await tx('kv', 'readwrite', o => o.put({ id, url: URL0 }, 'device'));
      cur = { ...st, set: { ...st.set, remind: true } };
      return await send() ? 'ok' : 'net';
    } catch (e) { console.warn(e); return 'net'; }
  },
  /* Called after every change. Sends once things have been still for a moment. */
  changed(st) {
    const was = cur && cur.set.remind; cur = copy(st);
    if (!st.set.remind) { clearTimeout(timer); timer = 0; if (was) { LS('stars-off', '1'); busy = drop().catch(() => {}); } return; }
    LS('stars-unsent', '1'); clearTimeout(timer); timer = setTimeout(() => send().catch(() => {}), 1200);
  },
  async test(st) { try { cur = copy(st); await send(); return (await post('/test', { id: LS('stars-device') })).sent > 0; } catch { return false; } },
  async lit() { try { const L = await tx('lit', 'readonly', o => o.getAllKeys()); if (L.length) await tx('lit', 'readwrite', o => { for (const k of L) o.delete(k); }); return L; } catch { return []; } },
  /* On opening: finish what couldn't be sent, and say that this device is still in use. False when the device has dropped reminders. */
  async start(st) {
    cur = copy(st); if (!URL0) return true;
    if (LS('stars-off')) { await drop().catch(() => {}); return true; }
    if (!st.set.remind) return true;
    if (this.state() !== 'ok' || Notification.permission !== 'granted') return false;
    try { if (!await sub()) return false; await send(); } catch {}
    return true;
  }
};
addEventListener('online', () => { if (LS('stars-off')) drop().catch(() => {}); else if (LS('stars-unsent')) send().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) send(true).catch(() => {}); });
}
