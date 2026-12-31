// The reminder service's own rules: clocks in other time zones, what the app may send, and what goes out when.
import './model.js';
const S = globalThis.Stars;
const HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*notify\.windows\.com$/];

/* Times. The rules in model.js read a clock through Date's local methods, and here "local" is UTC.
   So a person's own clock is written as if it were UTC, and turned back when the alarm is set. */
const offset = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms)).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};
export const wall = (ms, tz) => ms + offset(ms, tz);
export const real = (w, tz) => { let ms = w - offset(w, tz); return w - offset(ms, tz); };

/* Only lets through what the app sends, in the sizes the app sends. */
const HM = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d\d-\d\d$/, ID = /^[\w-]{1,40}$/;
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export function check(d) {
  if (!d || typeof d !== 'object') return null;
  let u;
  try { u = new URL(d.sub.endpoint); offset(Date.now(), String(d.tz)); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || !HOSTS.some((h) => h.test(u.hostname)) || u.href.length > 1500) return null;
  const { p256dh, auth } = d.sub.keys || {};
  if (!/^[\w-]{86,88}=*$/.test(p256dh || '') || !/^[\w-]{22}=*$/.test(auth || '')) return null;
  const s = d.set || {};
  if (!int(s.dayEnd, 0, 6) || !int(s.weekStart, 0, 6) || !HM.test(s.eveningAt)) return null;
  if (!Array.isArray(d.habits) || d.habits.length > 60 || !Array.isArray(d.done) || d.done.length > 400) return null;
  const habits = [];
  for (const h of d.habits) {
    if (!h || !ID.test(h.id) || typeof h.name !== 'string' || !h.name || h.name.length > 60 || !HM.test(h.time) || !DAY.test(h.from) || !int(h.remind, -1, 1440)) return null;
    if (!Array.isArray(h.days) || h.days.length > 7 || !h.days.every((x) => int(x, 0, 6))) return null;
    if (h.cue !== undefined && (typeof h.cue !== 'string' || h.cue.length > 60)) return null;
    habits.push({ cue: h.cue || '', id: h.id, name: h.name, time: h.time, from: h.from, remind: h.remind, days: h.days });
  }
  const done = {};
  for (const k of d.done) { if (typeof k !== 'string' || k.length > 60) return null; done[k] = true; }
  return { sub: { endpoint: u.href, p256dh, auth }, tz: String(d.tz), habits, done, set: { dayEnd: s.dayEnd, weekStart: s.weekStart, remind: true, evening: !!s.evening, eveningAt: s.eveningAt } };
}

/* What goes out at one moment, as one notification */
export function due(st, at) {
  const L = S.reminders(st, new Date(at - 1), 2).filter((r) => +r.when === at);
  if (!L.length) return null;
  const own = L.filter((r) => r.id), eve = L.find((r) => !r.id), keys = own.map((r) => r.id + '|' + r.day);
  if (!own.length) return { title: eve.title, body: eve.body, keys: [], tag: 'evening' };
  if (own.length === 1) return { title: own[0].title, body: own[0].body, keys, tag: keys[0] };
  return { title: own.length + ' stars to light', body: own.map((r) => r.title).join(', '), keys, tag: 'at-' + at };
}
