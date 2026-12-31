/* Joins the stars of two devices. No page code and no internet, so it can be tested by itself.
   Every tap carries its time in seconds. For each star, habit and setting the latest change wins,
   and nothing disappears just because one side hasn't heard of it. */
(function (root) {
  const when = v => v === true ? 0 : +v || 0;
  const sorted = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  const SHARED = ['theme', 'own', 'weekStart', 'dayEnd', 'evening', 'eveningAt'];
  const text = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? sorted(x) : x);
  const records = s => {
    const m = new Map();
    for (const h of s.habits) m.set(h.id, { h, u: h.u || 0, at: 0 });
    for (const b of s.bin) m.set(b.h.id, { h: b.h, u: Math.max(b.h.u || 0, Math.floor(b.at / 1000)), at: b.at });
    return m;
  };
  function combine(a, b) {
    const gone = { ...a.gone }; for (const k in b.gone) gone[k] = Math.max(gone[k] || 0, b.gone[k]);
    const A = records(a), B = records(b), habits = [], bin = [], live = new Set();
    for (const id of new Set([...A.keys(), ...B.keys()])) {
      const x = A.get(id), y = B.get(id), r = !x ? y : !y ? x : x.u !== y.u ? (x.u > y.u ? x : y) : text(x) >= text(y) ? x : y;
      if (gone[id] >= r.u) continue;
      live.add(id); if (r.at) bin.push({ h: r.h, at: r.at }); else habits.push(r.h);
    }
    const done = {}, off = {};
    for (const k of new Set([...Object.keys(a.done), ...Object.keys(b.done), ...Object.keys(a.off), ...Object.keys(b.off)])) {
      if (!live.has(k.slice(0, k.lastIndexOf('|')))) continue;
      let on = -1, no = -1;
      for (const s of [a, b]) { if (s.done[k]) on = Math.max(on, when(s.done[k])); if (s.off[k]) no = Math.max(no, when(s.off[k])); }
      if (on >= no) done[k] = on || true; else off[k] = no;
    }
    const s = (b.set.u || 0) > (a.set.u || 0) || ((b.set.u || 0) === (a.set.u || 0) && text(pick(b.set)) > text(pick(a.set))) ? b.set : a.set;
    const c = b.cal.u > a.cal.u || (b.cal.u === a.cal.u && b.cal.id > a.cal.id) ? b.cal : a.cal;
    return { ...a, habits, bin, gone, done, off, set: { ...a.set, ...pick(s), u: s.u || 0 }, cal: c };
  }
  const pick = s => Object.fromEntries(SHARED.map(k => [k, s[k]]));
  /* What is kept in Google Drive: everything but what belongs to one device. The same stars always give the same text. */
  const pack = s => text({ v: 1, habits: [...s.habits].sort((x, y) => x.id < y.id ? -1 : 1), bin: [...s.bin].sort((x, y) => x.h.id < y.h.id ? -1 : 1), gone: s.gone, done: s.done, off: s.off, set: { ...pick(s.set), u: s.set.u || 0 }, cal: s.cal });
  root.Merge = { combine, pack };
})(typeof self !== 'undefined' ? self : globalThis);
