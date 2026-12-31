// Run with: TZ=UTC node tests/test_helper.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { encrypt, un64, b64, makeKeys, sign } from '../helper/push.js';
// The example in RFC 8291, section 5
const pub = un64('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
const jwk = { kty: 'EC', crv: 'P-256', x: b64(pub.slice(1, 33)), y: b64(pub.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
const EC = { name: 'ECDH', namedCurve: 'P-256' };
const pair = { privateKey: await crypto.subtle.importKey('jwk', jwk, EC, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', pub, EC, true, []) };
const out = await encrypt(new TextEncoder().encode('When I grow up, I want to be a watermelon'), 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { pair, salt: un64('DGv6ra1nlYgDCS1FRnbzlw') });
assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
const k = await makeKeys(), [, t, key] = (await sign('https://web.push.apple.com/abc', k)).match(/^vapid t=(.+), k=(.+)$/), [h, p, s] = t.split('.');
assert(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', un64(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), un64(s), new TextEncoder().encode(h + '.' + p)));
assert.equal(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))).aud, 'https://web.push.apple.com');

// The worker itself, with stand-ins for Cloudflare's storage and clock
import os from 'node:os';
import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stars-')), at = (f) => new URL('../' + f, import.meta.url);
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['src/model.js', 'helper/parts.js', 'helper/push.js']) fs.copyFileSync(at(f), path.join(dir, path.basename(f)));
fs.writeFileSync(path.join(dir, 'worker.js'), fs.readFileSync(at('helper/worker.js'), 'utf8').replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject{constructor(c,e){this.ctx=c;this.env=e}}'));
const W = { ...(await import('file://' + dir + '/worker.js')), ...(await import('file://' + dir + '/parts.js')) };
const HOUR = 36e5, iso = (x) => new Date(x).toISOString();
// Baghdad is always 3 hours ahead. London changes its clocks on 28 March 2027.
assert.equal(iso(W.wall(Date.UTC(2027, 0, 1, 18), 'Asia/Baghdad')), '2027-01-01T21:00:00.000Z');
assert.equal(iso(W.real(Date.UTC(2027, 2, 27, 20), 'Europe/London')), '2027-03-27T20:00:00.000Z');
assert.equal(iso(W.real(Date.UTC(2027, 2, 28, 20), 'Europe/London')), '2027-03-28T19:00:00.000Z');

let clock = Date.UTC(2027, 0, 1, 9); const RealNow = Date.now; Date.now = () => clock;
const store = () => { const m = new Map(); let al = null; return { m, get: async (k) => structuredClone(m.get(k)), put: async (k, v) => void m.set(k, structuredClone(v)), deleteAll: async () => m.clear(), setAlarm: async (t) => { al = t; }, deleteAlarm: async () => { al = null; }, take: () => { const t = al; al = null; return t; }, peek: () => al }; };
const ns = (C, env) => { const o = {}; return { o, idFromName: (n) => n, get: (n) => (o[n] ??= new C({ storage: store(), blockConcurrencyWhile: (f) => f() }, env)) }; };
const env = { ORIGIN: 'https://hiwa-irfan.github.io' }; env.KEYS = ns(W.Keys, env); env.DEVICES = ns(W.Device, env);
let sent = [], status = 201; globalThis.fetch = async (u, o) => { sent.push([iso(clock), o]); return new Response(null, { status }); };
const ua = await crypto.subtle.generateKey(EC, true, ['deriveBits']), auth = b64(crypto.getRandomValues(new Uint8Array(16)));
const id = '11111111-2222-4333-8444-555555555555', sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: b64(await crypto.subtle.exportKey('raw', ua.publicKey)), auth } };
const habit = (i, name, time, remind = 0, days = [0, 1, 2, 3, 4, 5, 6]) => ({ id: i, name, time, remind, days, from: '2027-01-01' });
const base = { id, sub, tz: 'Asia/Baghdad', habits: [habit('a', 'Read', '20:00'), habit('b', 'Walk', '20:00'), habit('c', 'Late', '01:00', 30)], done: [], set: { dayEnd: 3, weekStart: 0, evening: true, eveningAt: '21:00' } };
const call = async (path, body, origin = env.ORIGIN) => W.default.fetch(new Request('https://x.dev' + path, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) }), env);
const what = async (o) => { const b = o.body, mine = b.slice(21, 86), te = new TextEncoder(), cat = (...a) => Uint8Array.from(a.flatMap((x) => [...x]));
  const hk = async (s, i, n, l) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info: n }, await crypto.subtle.importKey('raw', i, 'HKDF', false, ['deriveBits']), l * 8));
  const sh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', mine, EC, false, []) }, ua.privateKey, 256));
  const ikm = await hk(un64(auth), sh, cat(te.encode('WebPush: info\0'), un64(sub.keys.p256dh), mine), 32), s = b.slice(0, 16);
  const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(s, ikm, te.encode('Content-Encoding: nonce\0'), 12) }, await crypto.subtle.importKey('raw', await hk(s, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']), b.slice(86));
  return JSON.parse(new TextDecoder().decode(d).replace(/\x02$/, '')); };
assert.equal((await call('/save', base, 'https://evil.example')).status, 403);
for (const bad of [{ ...base, sub: { ...sub, endpoint: 'https://evil.example/x' } }, { ...base, sub: { ...sub, endpoint: 'https://fcm.googleapis.com.evil.example/x' } }, { ...base, tz: 'Nowhere/Else' }, { ...base, habits: [{ ...habit('a', 'x', '25:00') }] }, { ...base, id: 'short' }, { ...base, habits: Array(61).fill(habit('a', 'x', '10:00')) }]) assert.equal((await call('/save', bad)).status, 400);
assert.equal((await call('/save', base)).status, 200);
const dev = env.DEVICES.o[id], run = async () => { clock = dev.ctx.storage.take(); await dev.alarm(); };
await run(); assert.equal(sent[0][0], '2027-01-01T17:00:00.000Z'); let m = await what(sent[0][1]); assert.equal(m.body, 'Read, Walk'); assert.deepEqual(m.keys, ['a|2027-01-01', 'b|2027-01-01']);
await call('/done', { id, key: 'a|2027-01-01' });
await run(); m = await what(sent[1][1]); assert.equal(sent[1][0], '2027-01-01T18:00:00.000Z'); assert.equal(m.title, '2 stars left today'); assert.equal(m.body, 'Walk, Late');
await run(); m = await what(sent[2][1]); assert.equal(sent[2][0], '2027-01-01T21:30:00.000Z'); assert.deepEqual(m.keys, ['c|2027-01-01']);
// The next day goes on without the app being opened
await run(); assert.equal(sent[3][0], '2027-01-02T17:00:00.000Z'); assert.equal(sent.length, 4);
// Tests are limited
clock += 1000; assert.equal((await call('/test', { id })).status, 200); assert.equal((await call('/test', { id })).status, 502);
// The browser ended the subscription: everything goes
status = 410; await run(); assert.equal(dev.ctx.storage.m.size, 0); status = 201;
// Not opened for 90 days: it stops and deletes
await call('/save', base); const n0 = sent.length; for (let i = 0; i < 400 && dev.ctx.storage.peek(); i++) await run(); assert.equal(dev.ctx.storage.m.size, 0); assert(sent.length - n0 >= 265 && sent.length - n0 <= 275, String(sent.length - n0));
await call('/save', base); await call('/off', { id }); assert.equal(dev.ctx.storage.m.size, 0); assert.equal(dev.ctx.storage.peek(), null);
// Google sign-in: nothing until it's set up, then the secret is added here and goes only to Google
const get = async (p) => (await W.default.fetch(new Request('https://x.dev' + p, { headers: { Origin: env.ORIGIN } }), env)).json();
assert.equal((await get('/client')).client, ''); assert.equal((await call('/token', { kind: 'refresh', token: 'r' })).status, 500);
Object.assign(env, { CLIENT_ID: 'cid', CLIENT_SECRET: 'shh', APP: 'https://hiwa-irfan.github.io/Stars/' }); assert.deepEqual(await get('/client'), { client: 'cid' });
let asked; globalThis.fetch = async (u, o) => { asked = [u, Object.fromEntries(o.body)]; return Response.json({ access_token: 'x' }); };
assert.equal((await call('/token', { kind: 'code', code: 'c', verifier: 'v', redirect_uri: 'https://evil.example' })).status, 200);
assert.deepEqual(asked, ['https://oauth2.googleapis.com/token', { client_id: 'cid', client_secret: 'shh', grant_type: 'authorization_code', code: 'c', code_verifier: 'v', redirect_uri: env.APP }]);
assert.equal((await call('/token', { kind: 'password' })).status, 400); assert.equal((await call('/token', { kind: 'refresh', token: 'r' }, 'https://evil.example')).status, 403);
Date.now = RealNow; console.log('helper ok');
