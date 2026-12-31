{
const S = Stars, { D, P, Y, plus, dow, key, has, planned } = S;
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], LD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MO = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const nice = s => WD[dow(s)] + ' ' + D(s).getDate() + ' ' + MO[D(s).getMonth()];
const hm = t => { const [h, m] = t.split(':'); return (h % 12 || 12) + ':' + m + (h < 12 ? ' AM' : ' PM'); };
const clock = d => hm(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));

/* ---------- themes ---------- */
/* Star colours come in two sets, so they stay visible on dark and on light backgrounds. */
const ONDARK = ['#ffd15c', '#ff8fa3', '#ff9d57', '#9be36b', '#8fd8ff', '#c9b2ff', '#6ff0cf', '#ff7f6e', '#fff0b8', '#f7a8e0'];
const ONLIGHT = ['#e09a00', '#e0446a', '#e2660c', '#4c9a1c', '#1786c9', '#7a55d6', '#0a9a80', '#d13d2a', '#8a6d3b', '#c23c9b'];
const COLS = ['Gold', 'Pink', 'Orange', 'Green', 'Blue', 'Violet', 'Mint', 'Red', 'Sand', 'Orchid'];
const TH = {
  tile: { n: 'Tile', bg: '#0c4a4d', deep: '#083a3d', tile: '#1b6a6c', plan: '#2c8585', ink: '#f6f3e4', soft: '#b9d8d2', acc: '#ffd15c' },
  snow: { n: 'Snow', bg: '#ffffff', deep: '#f3f5f7', tile: '#dde3e8', plan: '#bcc7d0', ink: '#16202a', soft: '#55626d', acc: '#0b7a75' },
  night: { n: 'Night', bg: '#12131f', deep: '#0b0c15', tile: '#2b2e45', plan: '#474c70', ink: '#eeeefa', soft: '#a9acc8', acc: '#ffd15c' },
  pome: { n: 'Pomegranate', bg: '#5a1230', deep: '#450b23', tile: '#7d2a4a', plan: '#a0476a', ink: '#fff1ea', soft: '#ecc3cc', acc: '#ffb86b' },
  sky: { n: 'Sky', bg: '#d3eaff', deep: '#bfdffb', tile: '#a5cdf0', plan: '#7fb2e0', ink: '#0d2740', soft: '#33506f', acc: '#b83a0e' }
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const a = rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const light = h => lum(h) > .19;
function made(c) {
  const L = light(c.bg), ink = L ? '#10161c' : '#fbfaf5';
  return { n: 'My own', bg: c.bg, deep: mix(c.bg, L ? '#000000' : '#000000', L ? .06 : .25), tile: mix(c.bg, ink, .16), plan: mix(c.bg, ink, .32), ink, soft: mix(c.bg, ink, .8), acc: c.acc };
}
const theme = () => st.set.theme === 'own' ? made(st.set.own) : TH[st.set.theme] || TH.tile;
const col = h => (light(theme().bg) ? ONLIGHT : ONDARK)[h.c % 10];
function paint() {
  const t = theme(), r = document.documentElement.style;
  for (const k of ['bg', 'deep', 'tile', 'plan', 'ink', 'soft', 'acc']) r.setProperty('--' + k, t[k]);
  r.setProperty('--onacc', lum(t.acc) > .3 ? '#08292b' : '#ffffff');
  r.colorScheme = light(t.bg) ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]').content = t.bg;
  try { localStorage.setItem('stars-look', r.cssText); } catch {}
}

/* ---------- saved state ---------- */
const LSK = 'stars-app-1';
const SET = { theme: 'tile', own: { bg: '#22334d', acc: '#ffb35c' }, weekStart: 0, dayEnd: 3, remind: false, evening: true, eveningAt: '21:00' };
/* The time of a change in seconds. Always later than the change it replaces, even if another device's clock runs ahead. */
const stamp = (before = 0) => Math.max(Math.floor(Date.now() / 1000), (+before || 0) + 1), NOCAL = { on: false, id: '', from: '', u: 0 };
const light1 = k => { st.done[k] = stamp(st.off[k]); delete st.off[k]; }, dark1 = k => { const t = stamp(st.done[k]); delete st.done[k]; st.off[k] = t; };
const uid = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function sample() {
  const t = S.today(new Date(), SET.dayEnd), from = plus(t, -118), habits = [
    ['Drink water', 4, [0, 1, 2, 3, 4, 5, 6], '08:00', 5, 0, 0, 'breakfast'], ['Walk', 3, [0, 2, 4, 6], '17:30', 3, 'week', 10], ['Read 20 pages', 5, [0, 1, 2, 3, 4, 5, 6], '21:30', 5, 1, 0, 'getting into bed'],
    ['Guitar', 2, [1, 3, 5], '19:00', 2, 'week', 30], ['Call family', 1, [4, 5], '18:00', 1, 6, 0], ['Sleep by 12', 0, [0, 1, 2, 3, 4], '23:45', 4, 0, -1]
  ].map((a, i) => ({ id: 'ex' + i, name: a[0], c: a[1], days: a[2], time: a[3], enough: a[4], late: a[5], remind: a[6], cue: a[7] || '', from }));
  const done = {}; let r = 7;
  const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  habits.forEach((h, i) => { for (let s = from; s < t; s = plus(s, 1)) if (planned(h, s) && rnd() < [.9, .7, .8, .62, .75, .66][i] - (dow(s) === 1 ? .25 : 0)) done[key(h, s)] = true; });
  habits.filter(h => planned(h, t)).slice(0, 2).forEach(h => done[key(h, t)] = true);
  return { v: 1, sample: true, habits, done, off: {}, gone: {}, cal: NOCAL, bin: [], set: { ...st.set, remind: false } };
}
let st, view = 'today', tab = 'all', one = '', came = '', sel = '', yr = 0, draft = null, popped = '';
/* Only what the app understands gets in, whether it comes from this device or from a saved copy. */
const HMR = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d\d-\d\d$/, HEX = /^#[0-9a-f]{6}$/i, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
function tidyHabit(h) {
  if (!h || typeof h.name !== 'string' || !h.name.trim() || !/^[\w-]{1,40}$/.test(h.id) || !HMR.test(h.time) || !DAY.test(h.from) || !Array.isArray(h.days)) return null;
  const days = [0, 1, 2, 3, 4, 5, 6].filter(i => h.days.includes(i)); if (!days.length) return null;
  return { id: h.id, name: h.name.trim().slice(0, 40), cue: typeof h.cue === 'string' ? h.cue.trim().slice(0, 40) : '', time: h.time, from: h.from, days, c: int(h.c, 0, 9) ? h.c : 0, enough: int(h.enough, 1, days.length) ? h.enough : days.length, late: [0, 1, 6, 'week'].includes(h.late) ? h.late : 1, remind: int(h.remind, -1, 1440) ? h.remind : 0, u: int(h.u, 0, 1e11) ? h.u : 0, rev: int(h.rev, 0, 1e6) ? h.rev : 0, since: DAY.test(h.since) ? h.since : h.from, cal: h.cal !== false };
}
function tidy(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.habits) || !o.done || typeof o.done !== 'object') return null;
  const s = { ...SET, ...o.set }, seen = new Set(), once = h => h && !seen.has(h.id) && seen.add(h.id);
  const habits = o.habits.map(tidyHabit).filter(once), bin = (Array.isArray(o.bin) ? o.bin : []).map(b => ({ at: +(b && b.at) || 0, h: tidyHabit(b && b.h) })).filter(b => once(b.h));
  const stars = m => { const r = {}; for (const k of Object.keys(m || {})) if ((m[k] === true || int(m[k], 1, 1e11)) && /^[\w-]{1,40}\|\d{4}-\d\d-\d\d$/.test(k)) r[k] = m[k]; return r; };
  const done = stars(o.done), off = stars(o.off), gone = {}; for (const k in o.gone || {}) if (/^[\w-]{1,40}$/.test(k) && int(o.gone[k], 1, 1e11)) gone[k] = o.gone[k];
  const c = o.cal || {}, cal = c.on === true && typeof c.id === 'string' && c.id.length < 200 ? { on: true, id: c.id, from: DAY.test(c.from) ? c.from : '', u: int(c.u, 0, 1e11) ? c.u : 0 } : { ...NOCAL, u: int(c.u, 0, 1e11) ? c.u : 0 };
  return { v: 1, sample: o.sample === true, habits, done, off, gone, cal, bin, set: { u: int(s.u, 0, 1e11) ? s.u : 0, theme: s.theme === 'own' || Object.hasOwn(TH, s.theme) ? s.theme : 'tile', own: { bg: HEX.test(s.own?.bg) ? s.own.bg : SET.own.bg, acc: HEX.test(s.own?.acc) ? s.own.acc : SET.own.acc },
    weekStart: [0, 1, 6].includes(s.weekStart) ? s.weekStart : 0, dayEnd: int(s.dayEnd, 0, 4) ? s.dayEnd : 3, remind: s.remind === true, evening: s.evening !== false, eveningAt: HMR.test(s.eveningAt) ? s.eveningAt : '21:00', asked: s.asked === true } };
}
const fresh = () => ({ v: 1, habits: [], done: {}, off: {}, gone: {}, cal: NOCAL, bin: [], set: { ...SET } });
function load() {
  let raw = null; try { raw = localStorage.getItem(LSK); } catch {}
  if (!raw) return fresh();
  let o = null; try { o = tidy(JSON.parse(raw)); } catch {}
  // Never write over something that couldn't be read
  if (!o) { try { localStorage.setItem(LSK + '-unread-' + Date.now(), raw); } catch {} return fresh(); }
  return o;
}
st = load();
{ const old = st.bin.filter(b => b.at < Date.now() - 30 * 864e5); if (old.length) { st.bin = st.bin.filter(b => !old.includes(b)); for (const b of old) st.gone[b.h.id] = stamp(b.at / 1000 | 0); for (const m of [st.done, st.off]) for (const k of Object.keys(m)) if (old.some(b => k.startsWith(b.h.id + '|'))) delete m[k]; } }
let warned = false;
function save(fromSync) {
  try { localStorage.setItem(LSK, JSON.stringify(st)); warned = false; } catch { if (!warned) { warned = true; toast('This browser isn’t letting the app save. Don’t close it before you’ve saved a copy in Settings.'); } }
  Reminders.changed(st);
  if (!fromSync) Google.changed();
}
const setting = o => { Object.assign(st.set, o, { u: stamp(st.set.u) }); save(); };
const today = () => S.today(new Date(), st.set.dayEnd);

/* ---------- drawing ---------- */
const when = h => h.cue ? 'After ' + h.cue : hm(h.time);
const mins = h => { const [a, b] = h.time.split(':').map(Number); return (a < st.set.dayEnd ? a + 24 : a) * 60 + b; };
function draw() {
  for (const v of ['today', 'year', 'habits', 'settings']) $('v-' + v).hidden = v !== view;
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('plus').hidden = view === 'settings' || view === 'year' || !st.habits.length;
  ({ today: drawToday, year: drawYear, habits: drawHabits, settings: drawSettings })[view]();
}
function drawToday() {
  const now = today(); if (sel && (sel >= now || sel < plus(now, -6))) sel = '';
  const t = sel || now, L = st.habits.filter(h => planned(h, t)).sort((a, b) => mins(a) - mins(b)), k = L.filter(h => has(st, h, t)).length;
  $('sample').hidden = !st.sample;
  $('date').textContent = LD[dow(t)] + ' ' + D(t).getDate() + ' ' + MO[D(t).getMonth()];
  $('ask').hidden = st.sample || st.set.asked || st.set.remind || !st.habits.some(h => h.remind >= 0) || Reminders.state() !== 'ok';
  $('none').hidden = st.habits.length > 0; $('strip').hidden = !st.habits.length;
  $('line').textContent = !st.habits.length ? '' : !L.length ? 'Nothing planned' : k === L.length ? 'Every star is lit' : k + ' of ' + L.length + ' lit';
  const th = theme(), g = light(th.bg) ? ONLIGHT[0] : ONDARK[0];
  $('strip').innerHTML = [6, 5, 4, 3, 2, 1, 0].map(i => { const s = plus(now, -i), l = st.habits.filter(h => planned(h, s)), n = l.filter(h => has(st, h, s)).length; return `<button data-d="${s}" aria-pressed="${s === t}" aria-label="${nice(s)}, ${n} of ${l.length} lit" style="--c:${n ? mix(th.bg, g, .3 + .7 * n / l.length) : th.tile}">${i ? WD[dow(s)] : 'Today'}<i></i></button>`; }).join('');
  $('stars').innerHTML = L.map(h => { const q = key(h, t), on = has(st, h, t); return `<button class="big${on ? ' on' : ''}${popped === q ? came ? ' back' : ' pop' : ''}" style="--c:${col(h)}" aria-pressed="${on}" data-k="${esc(q)}"><i></i><b dir="auto">${esc(h.name)}</b><span class="s" dir="auto">${esc(when(h))}</span></button>`; }).join('');
  popped = came = '';
  const O = S.openLate(st, now); $('lateband').hidden = !O.length;
  $('late').innerHTML = O.map(o => `<button style="--c:${col(o.h)}" data-k="${esc(key(o.h, o.s))}"><i class="dot"></i><span><b dir="auto">${esc(o.h.name)}</b><span class="s">From ${WD[dow(o.s)]}, until ${o.u === now ? 'tonight' : WD[dow(o.u)]}</span></span></button>`).join('');
}
const narrow = () => innerWidth < 700;
function drawYear() {
  const t = today(), h = st.habits.find(x => x.id === tab), Y0 = +t.slice(0, 4), first = Math.min(Y0, ...st.habits.map(x => +x.from.slice(0, 4)));
  if (!h) tab = 'all'; if (!yr || yr > Y0) yr = Y0; if (yr < first) yr = first;
  $('yh').textContent = yr; $('prev').disabled = yr <= first; $('nextb').disabled = yr >= Y0;
  for (const b of ['prev', 'nextb']) $(b).style.opacity = $(b).disabled ? .4 : 1;
  $('tabs').innerHTML = [{ id: 'all', name: 'Everything' }, ...st.habits].map(x => `<button aria-pressed="${tab === x.id}" data-t="${esc(x.id)}">${esc(x.name)}</button>`).join('');
  const c = h ? col(h) : light(theme().bg) ? ONLIGHT[0] : ONDARK[0]; let o = '';
  for (let d = 1; d < 32; d++) o += `<small style="--m:1;--d:${d + 1}">${d}</small>`;
  for (let m = 0; m < 12; m++) {
    o += `<small style="--m:${m + 2};--d:1">${narrow() ? MO[m][0] : MO[m]}</small>`;
    for (let d = 1, n = P(yr, m + 1, 0).getDate(); d <= n; d++) {
      const s = Y(P(yr, m, d)), f = s > t; let on, p, a = 1;
      if (h) { on = has(st, h, s); p = planned(h, s); }
      else { const l = st.habits.filter(x => planned(x, s)).length, q = st.habits.filter(x => has(st, x, s)).length; on = q > 0; p = l; a = on ? .35 + .65 * Math.min(1, q / Math.max(1, l)) : 1; }
      o += `<button class="${on ? 'on' : f ? 'off' : p ? 'plan' : ''}${s === t ? ' now' : ''}" style="--m:${m + 2};--d:${d + 1};--c:${a < 1 ? mix(theme().bg, c, a) : c}" data-s="${s}" aria-label="${nice(s)}${on ? ', lit' : ''}"${f ? ' disabled' : ''}></button>`;
    }
  }
  $('wall').innerHTML = o;
  if (!$('say').dataset.keep) $('say').textContent = h ? 'Tap any past day to light it or switch it off.' : 'The brighter the star, the more you did that day.';
  delete $('say').dataset.keep;
  const ks = Object.keys(st.done).filter(k => st.done[k] && k.split('|')[1].slice(0, 4) === String(yr) && st.habits.some(x => k.startsWith(x.id + '|')) && (!h || k.startsWith(h.id + '|')));
  const days = new Set(ks.map(k => k.split('|')[1])).size;
  $('stats').innerHTML = `<div><b>${days}</b><span>${days === 1 ? 'day' : 'days'} lit</span></div>` + (h ? `<div><b>${S.goodWeeks(st, h, t)}</b><span>good weeks in a row</span></div>` : `<div><b>${ks.length}</b><span>stars this year</span></div>`);
  const W = Array.from({ length: 7 }, () => ({ done: 0, plan: 0 }));
  for (const x of h ? [h] : st.habits) S.byWeekday(st, x, t).forEach((v, i) => { W[i].done += v.done; W[i].plan += v.plan; });
  const share = i => W[i].plan ? W[i].done / W[i].plan : null, ord = [0, 1, 2, 3, 4, 5, 6].map(i => (i + st.set.weekStart) % 7).filter(i => W[i].plan);
  const total = ord.reduce((n, i) => n + W[i].plan, 0); $('dayband').hidden = !ord.length;
  if (ord.length) {
    const low = ord.reduce((a, b) => share(b) < share(a) ? b : a), high = ord.reduce((a, b) => share(b) > share(a) ? b : a);
    $('dayline').textContent = total < 14 || ord.length < 2 ? 'This gets useful after about two weeks.' : share(high) - share(low) < .1 ? 'Your days are about even.' : `${LD[high]} goes best. ${LD[low]} slips most often${h ? ', so try another day or time for it.' : '.'}`;
    $('days').innerHTML = ord.map(i => `<div style="--c:${c}"><span>${WD[i]}</span><i><u style="width:${Math.round(share(i) * 100)}%"></u></i><span class="s">${W[i].done} of ${W[i].plan}</span></div>`).join('');
  }
}
const dayText = h => h.days.length === 7 ? 'Every day' : LD.map((_, i) => (i + st.set.weekStart) % 7).filter(i => h.days.includes(i)).map(i => WD[i]).join(', ');
/* One piece of the pattern for each star. After a full pattern the next one starts, in the habit's lighter colour. */
function pattern(h, fresh) {
  const n = S.count(st, h), N = S.pieces.length, full = n >= N, k = mix(theme().bg, col(h), .5);
  return `<svg class="pat" viewBox="-3.6 -3.6 7.2 7.2" style="--c:${col(h)};--k:${k}" aria-hidden="true">${S.pieces.map((p, i) => `<path d="${p.d}"${i < n ? ` class="${p.star ? 'p' : 'q'}${fresh && i === n - 1 ? ' new' : ''}"` : ''}/>`).join('')}</svg>`;
}
function openOne(id) {
  const h = st.habits.find(x => x.id === id), n = S.count(st, h), N = S.pieces.length, w = S.goodWeeks(st, h, today()); one = id;
  $('oh').textContent = h.name; $('oWhen').textContent = dayText(h) + ', ' + (h.cue ? 'right after ' + h.cue : 'at ' + hm(h.time)); $('oPat').innerHTML = pattern(h, true);
  $('oSay').textContent = !n ? 'Your first star puts the middle piece in place.' : n < N ? `${n} of ${N} pieces. Every star adds one, and a missed day never takes one away.` : `The pattern is full, with ${n} stars.`;
  $('oMore').textContent = n >= N ? (h.remind >= 0 && st.set.remind ? 'Does it happen by itself now? Then try turning its reminder off.' : 'Keep going for as long as it’s good for you.') : w > 1 ? w + ' good weeks in a row.' : n ? 'Habits often take about two months to settle, but it varies a lot from person to person.' : '';
  $('one').showModal();
}
function drawHabits() {
  const w = S.weekOf(today(), st.set.weekStart);
  $('week').innerHTML = st.habits.map(h => {
    const { done, plan, enough } = S.week(st, h, w), m = Math.max(done, plan), sp = S.spare(st, h, today());
    return `<button class="hab" style="--c:${col(h)}" data-o="${esc(h.id)}">${pattern(h)}<b dir="auto">${esc(h.name)}</b><ol aria-label="${done} of ${plan}">${Array.from({ length: m }, (_, i) => `<li class="${i < done ? 'on' : i >= enough ? 'ex' : ''}"></li>`).join('')}</ol><span class="s">${dayText(h)}, ${h.cue ? 'after ' + esc(h.cue) : hm(h.time)}</span><span class="s n">${!plan ? 'Starts next week' : done >= plan ? 'All done' : done >= enough ? 'Good week' : enough - done + ' to go, ' + (sp ? sp + ' spare' : 'none spare')}</span></button>`;
  }).join('') || '<p>No habits yet. Add one from the Today page.</p>';
}
function drawSettings() {
  const s = st.set;
  $('themes').innerHTML = [...Object.entries(TH), ['own', made(s.own)]].map(([k, t]) => `<button data-th="${k}" aria-pressed="${s.theme === k}" style="--a:${t.bg};--b:${t.plan};--d:${t.acc};--e:${t.ink}"><span><i></i><i></i><i></i></span>${t.n}</button>`).join('');
  $('own').hidden = s.theme !== 'own'; $('cbg').value = s.own.bg; $('cac').value = s.own.acc;
  for (const k of ['dayEnd', 'weekStart', 'eveningAt']) $(k).value = s[k];
  for (const k of ['remind', 'evening']) $(k).checked = s[k];
  const can = Reminders.state(), why = { helper: 'Reminders aren’t set up for this copy of the app.', sample: 'Start with your own habits first.', home: 'On an iPhone or iPad, add the app to your home screen first: tap Share, then Add to Home Screen. Open it from there and come back here.', none: 'This browser can’t receive reminders. Try Chrome, Edge, Firefox or Safari.', blocked: 'Notifications are blocked for this app. Allow them in your browser or phone settings, then come back.' }[st.sample ? 'sample' : can];
  $('rtag').textContent = s.remind ? 'On' : 'Off'; $('remind').disabled = !!why && !s.remind; $('rwhy').hidden = !why; $('rwhy').textContent = why || '';
  $('rset').hidden = !s.remind; $('evw').hidden = !s.evening;
  const g = Google.state(), I = Google.info; $('goog').hidden = g === 'none' || st.sample; $('gin').hidden = g === 'in' && I.err !== 'auth' && I.err !== 'scope'; $('gset').hidden = g !== 'in'; $('gtag').textContent = g !== 'in' ? 'Off' : I.busy ? 'Syncing' : I.err ? 'Not synced' : 'On';
  $('gsay').textContent = g !== 'in' ? 'Keeps your stars the same on all your devices, and can put your habits in your calendar. The app can’t see your files or your other calendars.' : { net: 'Couldn’t reach Google. Your stars are safe here, and it tries again by itself.', auth: 'Google has signed you out. Sign in again to go on syncing. Your stars are safe here.', scope: 'A permission is missing. Sign in again and leave both boxes ticked.', file: 'The copy in Google Drive can’t be read, so nothing is written over it. Your stars are safe here.' }[I.err] || (Google.email() ? 'Signed in as ' + Google.email() + '. ' : '') + (I.last ? 'Synced at ' + clock(new Date(I.last)) + '.' : '');
  $('gcal').checked = st.cal.on; $('gcal').disabled = !Google.canCal(); $('kept').textContent = g === 'in' ? 'Kept on this device and in your Google Drive. You can still save a copy.' : 'Everything is kept on this device. Save a copy now and then, so a lost phone doesn’t mean lost stars.';
  $('binw').hidden = !st.bin.length; $('bin').innerHTML = st.bin.map(b => `<div><b dir="auto">${esc(b.h.name)}</b><button class="b" data-b="${esc(b.h.id)}">Restore</button></div>`).join('');
  const home = matchMedia('(display-mode:standalone)').matches || navigator.standalone; $('inst').hidden = home || !(asked || Reminders.apple); $('insb').hidden = !asked;
  $('insp').textContent = asked ? 'It opens like any other app and works without internet.' : 'Tap Share, then Add to Home Screen. It opens like any other app and works without internet.';
  const t = Y(new Date()), R = S.reminders(st, new Date(), 7).slice(0, 5);
  $('next').innerHTML = R.map(r => { const d = Y(r.when); return `<li><span class="s">${d === t ? 'Today' : d === plus(t, 1) ? 'Tomorrow' : WD[dow(d)]}<br>${clock(r.when)}</span><span>${esc(r.title)}<br><span class="s">${esc(r.body)}</span></span></li>`; }).join('') || `<li><span class="s">Nothing</span><span class="s">${s.remind ? 'None of your habits has a reminder.' : 'Reminders are off.'}</span></li>`;
}

/* ---------- actions ---------- */
let tt, asked = null;
function toast(text, undo, word) {
  $('toast').firstElementChild.textContent = text; const b = $('toast').lastElementChild; b.hidden = !undo; b.textContent = word || 'Undo'; b.onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, word ? 60000 : undo ? 8000 : 5000);
}
function flip(k) {
  const [id, s] = k.split('|'), h = st.habits.find(x => x.id === id);
  if (st.done[k]) dark1(k); else { came = s === today() && S.back(st, h, s) ? k : ''; light1(k); popped = k; if (came) toast('Welcome back. Coming back is the part that counts.'); }
  save();
  if (view === 'today' && s !== (sel || today())) toast(h.name + ' is lit for ' + nice(s) + '.', () => { dark1(k); save(); draw(); });
  $('say').textContent = nice(s) + ', ' + h.name + (st.done[k] ? ': lit.' : ': switched off.'); $('say').dataset.keep = 1;
  draw();
}
const IDEAS = [['Drink water', 4, '08:00'], ['Read', 5, '21:30'], ['Exercise', 3, '18:00'], ['Study', 0, '20:00'], ['Journal', 6, '22:00'], ['Pray', 8, '05:00'], ['Learn a language', 1, '07:00'], ['Tidy up', 2, '19:00']];
function read() {
  return { id: draft.id, name: $('fName').value, time: $('fTime').value, cue: $('fCue').value.trim().replace(/^(right )?after /i, ''), days: [0, 1, 2, 3, 4, 5, 6].filter(i => $('fd' + i).checked), enough: +$('fEnough').value, late: $('fLate').value === 'week' ? 'week' : +$('fLate').value,
    remind: +$('fRemind').value, cal: $('fCal').checked, c: +(document.querySelector('[name=fc]:checked') || { value: 0 }).value };
}
function good(n, v) { $('fEnough').innerHTML = Array.from({ length: Math.max(1, n) }, (_, i) => `<option value="${i + 1}">${i + 1 === n ? (n === 1 ? 'That 1 day' : 'All ' + n + ' days') : i + 1 + ' of ' + n + ' days'}</option>`).join(''); $('fEnough').value = Math.min(v, Math.max(1, n)); }
function edit(d) {
  draft = d; const old = !!d.id;
  $('dh').textContent = old ? 'Change habit' : 'Add a habit'; $('ok').textContent = old ? 'Save' : 'Add habit'; $('del').hidden = !old; $('ideas').hidden = old;
  $('ideas').innerHTML = IDEAS.map((x, i) => `<button type="button" data-i="${i}">${x[0]}</button>`).join('');
  $('fDays').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => (i + st.set.weekStart) % 7).map(i => `<label><input type="checkbox" id="fd${i}"${d.days.includes(i) ? ' checked' : ''}><span>${WD[i]}</span></label>`).join('');
  $('fCol').innerHTML = COLS.map((n, i) => `<label style="--c:${col({ c: i })}"><input type="radio" name="fc" value="${i}" aria-label="${n}"${d.c === i ? ' checked' : ''}><i></i></label>`).join('');
  $('fName').value = d.name; $('fCue').value = d.cue || ''; $('fTime').value = d.time; good(d.days.length, d.enough); $('fLate').value = d.late; $('fRemind').value = d.remind; $('fCal').checked = d.cal !== false; $('fCalw').hidden = !st.cal.on;
  $('fName').setCustomValidity(''); if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0;
}
const blank = () => edit({ id: '', name: '', cue: '', c: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find(i => !st.habits.some(h => h.c === i)) ?? 0, days: [0, 1, 2, 3, 4, 5, 6], time: '20:00', enough: 5, late: 1, remind: 0 });
$('fDays').addEventListener('change', () => { const r = read(), was = $('fEnough').options.length; good(r.days.length, r.enough === was ? r.days.length : r.enough); });
$('form').addEventListener('submit', e => {
  e.preventDefault(); const r = read(); r.name = r.name.trim();
  if (!r.name) { $('fName').value = ''; $('fName').reportValidity(); return; }
  if (!r.days.length) { toast('Choose at least one day.'); $('dlg').close(); edit(r); return; }
  r.u = stamp((st.habits.find(x => x.id === r.id) || {}).u);
  if (r.id) {
    const h = st.habits.find(x => x.id === r.id); if (!h) { $('dlg').close(); return; }
    if (h.time !== r.time || String(h.days) !== String(r.days) || (r.cal && !h.cal)) { r.rev = h.rev + 1; r.since = today(); }
    Object.assign(h, r);
  } else st.habits.push({ ...r, id: uid(), from: today(), since: today(), rev: 0 });
  save(); $('dlg').close(); draw();
});
$('dlg').addEventListener('close', () => draft = null);
$('oClose').onclick = () => $('one').close(); $('oEdit').onclick = () => { $('one').close(); edit({ ...st.habits.find(h => h.id === one) }); };
$('oYear').onclick = () => { $('one').close(); tab = one; view = 'year'; draw(); scrollTo(0, 0); };
$('cancel').onclick = () => $('dlg').close();
$('del').onclick = () => {
  const i = st.habits.findIndex(h => h.id === draft.id), h = st.habits[i]; if (!h) { $('dlg').close(); return; } st.habits.splice(i, 1); st.bin.push({ h, at: Math.max(Date.now(), (h.u + 1) * 1000) }); save(); $('dlg').close(); draw();
  toast(h.name + ' is deleted.', () => { const at = (st.bin.find(b => b.h.id === h.id) || { at: 0 }).at; st.bin = st.bin.filter(b => b.h.id !== h.id); st.habits = st.habits.filter(x => x.id !== h.id); st.habits.splice(i, 0, { ...h, u: stamp(at / 1000 | 0), rev: h.rev + 1, since: today() }); save(); draw(); });
};
$('fresh').onclick = () => { st = { ...fresh(), set: st.set }; tab = 'all'; save(); draw(); blank(); };
$('look').onclick = () => { st = sample(); save(); draw(); };
$('first').onclick = $('plus').onclick = blank;
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.v) { view = d.v; sel = ''; draw(); scrollTo(0, 0); }
  else if (d.d) { sel = d.d === today() ? '' : d.d; draw(); }
  else if (d.k) flip(d.k);
  else if (d.t) { tab = d.t; draw(); document.querySelector('#tabs [aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest' }); }
  else if (d.s) {
    if (tab !== 'all') flip(tab + '|' + d.s);
    else { const L = st.habits.filter(h => has(st, h, d.s)).map(h => h.name); $('say').textContent = nice(d.s) + ': ' + (L.length ? L.join(', ') : 'nothing lit') + '. Choose a habit above to change a day.'; }
  }
  else if (d.o) openOne(d.o);
  else if (d.i) { const x = IDEAS[d.i]; $('fName').value = x[0]; $('fTime').value = x[2]; document.querySelector(`[name=fc][value="${x[1]}"]`).checked = true; }
  else if (d.b) { const b = st.bin.find(x => x.h.id === d.b); st.bin = st.bin.filter(x => x !== b); st.habits.push({ ...b.h, u: stamp(b.at / 1000 | 0), rev: b.h.rev + 1, since: today() }); save(); draw(); toast(b.h.name + ' is back, with its stars.'); }
  else if (d.th) { setting({ theme: d.th }); paint(); draw(); }
});
$('prev').onclick = () => { yr--; draw(); }; $('nextb').onclick = () => { yr++; draw(); };
for (const k of ['dayEnd', 'weekStart']) $(k).onchange = e => { setting({ [k]: +e.target.value }); draw(); };
$('evening').onchange = e => { setting({ evening: e.target.checked }); draw(); };
async function remind(on) {
  if (!on) { st.set.remind = false; st.set.asked = true; save(); draw(); return; }
  const r = await Reminders.on(st);
  st.set.asked = true; st.set.remind = r === 'ok'; save(); draw();
  toast({ ok: 'Reminders are on for this device.', no: 'Your device didn’t allow notifications, so reminders stay off.', net: 'Couldn’t reach the reminder service. Check your internet and try again.' }[r]);
}
$('remind').onchange = e => remind(e.target.checked);
$('askYes').onclick = () => remind(true); $('askNo').onclick = () => { st.set.asked = true; save(); draw(); };
$('gin').onclick = () => Google.signIn(); $('gsync').onclick = () => Google.sync();
$('gout').onclick = () => { Google.signOut(); toast('Signed out. Your stars are still on this device.'); };
$('gcal').onchange = async e => {
  const on = e.target.checked, id = await Google.calendarOn(on); draw();
  if (!on && id) toast('The link is off. The calendar is still in Google.', async () => toast(await Google.removeCalendar(id) ? 'The Everyday stars calendar is deleted.' : 'Couldn’t delete it. You can do it in Google Calendar.'), 'Delete it');
};
$('eveningAt').onchange = e => { if (e.target.value) { setting({ eveningAt: e.target.value }); draw(); } };
for (const [i, k] of [['cbg', 'bg'], ['cac', 'acc']]) $(i).oninput = e => { setting({ own: { ...st.set.own, [k]: e.target.value } }); paint(); };
$('try').onclick = async () => { $('try').disabled = true; const ok = await Reminders.test(st); $('try').disabled = false; toast(ok ? 'Sent. It should arrive in a few seconds.' : 'That didn’t work. Check your internet, wait a moment and try again.'); };

/* ---------- a copy to keep ---------- */
$('out').onclick = async () => {
  const name = 'everyday-stars-' + Y(new Date()) + '.json', f = new File([JSON.stringify(st, null, 1)], name, { type: 'application/json' });
  if (Reminders.apple && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Saved as ' + name + '.');
};
$('in').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let o = null; try { o = tidy(JSON.parse(await f.text())); } catch {}
  if (!o) return toast('That file isn’t a copy from this app. Nothing changed.');
  const was = st, join = Google.state() === 'in'; st = join ? Merge.combine(st, o) : { ...o, cal: NOCAL, set: { ...o.set, remind: st.set.remind } }; tab = 'all'; save(); paint(); draw();
  toast(join ? 'Your copy is joined with what was here.' : 'Your copy is back. It replaced what was here.', join ? null : () => { st = was; save(); paint(); draw(); });
};

/* ---------- keeping up with the rest of the world ---------- */
/* Stars lit from a notification wait in a small box until the app sees them */
async function collect() { const L = await Reminders.lit(); let n = 0; for (const k of L) if (!st.done[k] && st.habits.some(h => k.startsWith(h.id + '|'))) { light1(k); n++; } if (n) { save(); draw(); } }
addEventListener('storage', e => { if (e.key === LSK && e.newValue) { st = load(); paint(); draw(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { collect(); if (today() !== last) { last = today(); draw(); } } });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); asked = e; if (view === 'settings') draw(); });
addEventListener('appinstalled', () => { asked = null; draw(); });
$('insb').onclick = async () => { const p = asked; asked = null; await p.prompt(); draw(); };
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data === 'lit') collect();
    if (e.data === 'new') { if (had) toast('A new version is ready.', () => location.reload(), 'Open it'); had = true; }
  });
}
paint(); draw();
let last = today(), nw = narrow();
setInterval(() => { if (today() !== last) { last = today(); draw(); } }, 30000);
addEventListener('resize', () => { if (nw !== narrow()) { nw = narrow(); draw(); } });
collect();
const quiet = () => { if (view === 'settings' && !(document.activeElement && /^(cbg|cac|eveningAt)$/.test(document.activeElement.id))) draw(); };
Google.start({ get: () => st, tidy, say: toast, draw: quiet, status: quiet, put: s => { const look = JSON.stringify([st.set.theme, st.set.own]); st = s; save(true); if (look !== JSON.stringify([st.set.theme, st.set.own])) paint(); draw(); } });
Reminders.start(st).then(on => { if (!on && st.set.remind) { st.set.remind = false; st.set.asked = false; save(); draw(); toast('Reminders have stopped on this device. You can turn them on again in Settings.'); } });
}
