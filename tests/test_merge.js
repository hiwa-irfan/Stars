// Several devices make random changes and sync in a random order, sometimes late. In the end all must be the same, and nothing may be lost.
globalThis.self = globalThis; require('../src/merge.js'); const a = require('assert');
let r = 7; const n = m => (r = r * 16807 % 2147483647) % m;
for (let round = 0; round < 400; round++) {
  let clock = 1000, cloud = null; const truth = {}, dev = Array.from({ length: 3 }, () => ({ v: 1, habits: [], bin: [], gone: {}, done: {}, off: {}, set: { theme: 'tile', u: 0, remind: false }, cal: { on: false, id: '', from: '', u: 0 } })), made = new Set(), deleted = {};
  const sync = i => { if (cloud) dev[i] = Merge.combine(dev[i], JSON.parse(cloud)); cloud = Merge.pack(dev[i]); };
  for (let step = 0; step < 60; step++) {
    clock++; const i = n(3), s = dev[i], h = s.habits.length && s.habits[n(s.habits.length)];
    switch (n(8)) {
      case 0: { const id = 'h' + clock; s.habits.push({ id, name: 'x', u: clock }); made.add(id); break; }
      case 1: case 2: case 3: if (h) { const k = h.id + '|2027-01-0' + (1 + n(5)); if (s.done[k]) { delete s.done[k]; s.off[k] = clock; truth[k] = 0; } else { s.done[k] = clock; delete s.off[k]; truth[k] = 1; } } break;
      case 4: if (h && !n(3)) { s.habits = s.habits.filter(x => x !== h); s.bin.push({ h, at: clock * 1000 }); deleted[h.id] = clock; } break;
      case 5: if (h) { s.habits[s.habits.indexOf(h)] = { ...h, name: 'n' + clock, u: clock }; if (deleted[h.id]) delete deleted[h.id]; } break;
      case 6: s.set = { ...s.set, theme: 't' + clock, u: clock }; break;
      default: sync(i);
    }
  }
  for (const i of [0, 1, 2, 0, 1, 2]) sync(i);
  a.equal(Merge.pack(dev[0]), Merge.pack(dev[1])); a.equal(Merge.pack(dev[1]), Merge.pack(dev[2]));
  const ids = new Set([...dev[0].habits.map(h => h.id), ...dev[0].bin.map(b => b.h.id)]); for (const id of made) a(ids.has(id), 'lost ' + id);
  for (const h of dev[0].habits) a(!deleted[h.id], 'came back ' + h.id);
  for (const k in truth) a.equal(!!dev[0].done[k], !!truth[k], k);
  const c = Merge.combine(dev[0], dev[0]); a.equal(Merge.pack(c), Merge.pack(dev[0]));
}
// A habit removed for good doesn't return from a device that was away
const base = { v: 1, habits: [], bin: [], gone: {}, done: {}, off: {}, set: { u: 0 }, cal: { on: false, id: '', from: '', u: 0 } };
const old = { ...base, habits: [{ id: 'a', u: 5 }], done: { 'a|2027-01-01': true } }, m = Merge.combine({ ...base, gone: { a: 9 } }, old); a.equal(m.habits.length, 0); a.deepEqual(m.done, {});
console.log('merge ok');
