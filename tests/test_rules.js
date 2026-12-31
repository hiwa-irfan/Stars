globalThis.self = globalThis; require('../src/model.js'); const S = Stars, a = require('assert');
a.equal(S.today(new Date(2027, 0, 1, 0, 30), 3), '2026-12-31'); a.equal(S.today(new Date(2027, 0, 1, 3, 0), 3), '2027-01-01');
a.equal(S.weekOf('2026-12-31', 0), '2026-12-27'); a.equal(S.weekOf('2026-12-31', 6), '2026-12-26');
const h = { id: 'a', name: 'A', days: [0, 1, 2, 3, 4, 5, 6], time: '20:00', enough: 5, late: 'week', remind: 10, from: '2026-12-01' };
a.equal(S.until(h, '2026-12-28', 0), '2027-01-02');
const st = { habits: [h], done: {}, set: { weekStart: 0, dayEnd: 3, remind: true, evening: true, eveningAt: '21:00' } };
for (let s = '2026-12-06'; s < '2026-12-27'; s = S.plus(s, 1)) if (S.dow(s) < 5) st.done['a|' + s] = true;
a.equal(S.goodWeeks(st, h, '2026-12-31'), 3);
a.deepEqual(S.reminders(st, new Date(2026, 11, 31, 19), 1).map(x => x.when.getHours() + ':' + x.when.getMinutes()), ['19:50', '21:0']);
st.done['a|2026-12-31'] = true; a.equal(S.reminders(st, new Date(2026, 11, 31, 19), 1).length, 0);
a.equal(S.pieces.length, 61); a.equal(new Set(S.pieces.map(p => p.d)).size, 61); a(S.pieces[0].star);
// Sunday to Thursday done in the weeks before, nothing from Sunday 27 to Wednesday 30
a.equal(S.back(st, h, '2026-12-31'), true); a.equal(S.spare(st, h, '2026-12-27'), 2); a.equal(S.spare(st, h, '2026-12-28'), 1); a.equal(S.spare(st, h, '2026-12-31'), 0);
a.equal(S.back({ ...st, done: {} }, h, '2026-12-31'), false); a.equal(S.reminders({ ...st, done: {}, habits: [{ ...h, remind: 0, cue: 'dinner' }] }, new Date(2026, 11, 31, 19), 1)[0].body, 'Right after dinner.');
a.equal(S.at('2026-12-31', '00:30', 3).getDate(), 1); console.log('rules ok');
