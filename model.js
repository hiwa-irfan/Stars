/* The rules of the app: dates, plans, extra time, weeks and reminders. No page code here,
   so the same file can run in the page, in tests and in the reminder sender. */
(function (root) {
  const P = (y, m, d) => new Date(y, m, d, 12);
  const D = s => P(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10));
  const Y = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const plus = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return Y(d); };
  const dow = s => D(s).getDay();
  const key = (h, s) => h.id + '|' + s;

  /* A day can end after midnight, so a tick at 12:30 AM still counts for the evening before. */
  const today = (now, dayEnd) => {
    const d = new Date(now);
    const s = Y(d);
    return d.getHours() < (dayEnd || 0) ? plus(s, -1) : s;
  };
  const weekOf = (s, start) => plus(s, -((dow(s) - start + 7) % 7));
  const planned = (h, s) => s >= h.from && h.days.includes(dow(s));

  /* late: 0 = same day only, 1 = the next day, 'week' = to the end of the week, 6 = six more days */
  const until = (h, s, start) => h.late === 'week' ? plus(weekOf(s, start), 6) : plus(s, h.late);

  const has = (st, h, s) => !!st.done[key(h, s)];

  const openLate = (st, t) => {
    const out = [];
    for (let i = 1; i < 8; i++) {
      const s = plus(t, -i);
      for (const h of st.habits) {
        if (!planned(h, s) || has(st, h, s)) continue;
        const u = until(h, s, st.set.weekStart);
        if (u >= t) out.push({ h, s, u });
      }
    }
    return out.sort((a, b) => a.u < b.u ? -1 : a.u > b.u ? 1 : a.s < b.s ? -1 : 1);
  };

  const week = (st, h, w) => {
    let done = 0, plan = 0;
    for (let i = 0; i < 7; i++) { const s = plus(w, i); done += has(st, h, s); plan += planned(h, s); }
    return { done, plan, enough: Math.min(h.enough, plan) };
  };

  /* Good weeks in a row. The current week adds to the count but never breaks it. */
  const goodWeeks = (st, h, t) => {
    let w = weekOf(t, st.set.weekStart), n = 0;
    const cur = week(st, h, w);
    if (cur.plan && cur.done >= cur.enough) n++;
    for (w = plus(w, -7); plus(w, 6) >= h.from; w = plus(w, -7)) {
      const r = week(st, h, w);
      if (!r.plan) continue;
      if (r.done < r.enough) break;
      n++;
    }
    return n;
  };

  /* Share done on each weekday, counting only days that are over. */
  const byWeekday = (st, h, t) => {
    const a = Array.from({ length: 7 }, () => ({ done: 0, plan: 0 }));
    for (let s = h.from; s < t; s = plus(s, 1)) if (planned(h, s)) { a[dow(s)].plan++; a[dow(s)].done += has(st, h, s); }
    return a;
  };

  /* How many days can still be missed this week without it stopping being a good week */
  const spare = (st, h, t) => {
    const w = weekOf(t, st.set.weekStart), { plan, enough } = week(st, h, w);
    let missed = 0;
    for (let s = w; s < t; s = plus(s, 1)) if (planned(h, s) && !has(st, h, s)) missed++;
    return Math.max(0, plan - enough - missed);
  };
  /* A star lit on day s after the planned day before it was missed, for a habit that had been going */
  const back = (st, h, s) => {
    let p = '';
    for (let i = 1; i < 15 && !p; i++) if (planned(h, plus(s, -i))) p = plus(s, -i);
    return !!p && !has(st, h, p) && Object.keys(st.done).some(k => st.done[k] && k.startsWith(h.id + '|') && k.slice(-10) < p);
  };
  const count = (st, h) => Object.keys(st.done).filter(k => st.done[k] && k.startsWith(h.id + '|')).length;

  /* The pattern: eight-pointed stars with crosses between them, as on old tiled walls. One piece for each star lit.
     61 pieces fill it evenly, and that's about how many days a habit takes to settle for a typical person. */
  const Q = [[.5, 0], [.354, .146], [.354, .354], [.146, .354], [0, .5]], turn = ([x, y], n) => { for (; n > 0; n--) [x, y] = [-y, x]; return [x, y]; };
  const starAt = (x, y) => [0, 1, 2, 3].flatMap(n => Q.slice(0, 4).map(p => { const [a, b] = turn(p, n); return [x + a, y + b]; }));
  const crossAt = (x, y) => [0, 1, 2, 3].flatMap(n => { const [cx, cy] = turn([-.5, -.5], n); return Q.slice(0, 4).map(p => { const [a, b] = turn(p, n); return [x + cx + a, y + cy + b]; }).reverse(); });
  const pieces = (() => {
    const L = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) L.push({ x: i, y: j, star: true }, { x: i + .5, y: j + .5, star: false });
    return L.map(p => ({ ...p, r: p.x ** 2 + p.y ** 2, a: (Math.atan2(p.y, p.x) + Math.PI * 2.5) % (Math.PI * 2) })).filter(p => p.r <= 9).sort((a, b) => a.r - b.r || a.a - b.a)
      .map(p => ({ star: p.star, d: 'M' + (p.star ? starAt(p.x, p.y) : crossAt(p.x, p.y)).map(v => v.map(n => +n.toFixed(3)).join(' ')).join('L') + 'Z' }));
  })();

  const at = (s, hm, dayEnd) => {
    const [h, m] = hm.split(':').map(Number);
    const d = D(h < (dayEnd || 0) ? plus(s, 1) : s);
    d.setHours(h, m, 0, 0);
    return d;
  };

  /* Everything that would be sent from now on, for the next `days` days. */
  const reminders = (st, now, days) => {
    const out = [], set = st.set, t = today(now, set.dayEnd);
    if (!set.remind) return out;
    for (let i = 0; i < days; i++) {
      const s = plus(t, i), L = st.habits.filter(h => planned(h, s) && !has(st, h, s));
      for (const h of L) if (h.remind >= 0) {
        const w = new Date(at(s, h.time, set.dayEnd).getTime() - h.remind * 60000);
        if (w > now) out.push({ when: w, title: h.name, body: h.cue && !h.remind ? 'Right after ' + h.cue + '.' : h.remind ? 'Starts in ' + (h.remind === 60 ? 'an hour.' : h.remind + ' minutes.') : 'It’s time.', day: s, id: h.id });
      }
      if (set.evening && L.length) {
        const w = at(s, set.eveningAt, set.dayEnd);
        if (w > now) out.push({ when: w, title: L.length === 1 ? '1 star left today' : L.length + ' stars left today', body: L.map(h => h.name).join(', '), day: s, id: null });
      }
    }
    return out.sort((a, b) => a.when - b.when);
  };

  root.Stars = { P, D, Y, plus, dow, key, today, weekOf, planned, until, has, openLate, week, goodWeeks, byWeekday, at, reminders, spare, back, count, pieces };
})(typeof self !== 'undefined' ? self : globalThis);
