// Reminder service for the Everyday stars app.
// A web app can't wake itself up at 8 PM, so this sends the notification.
//
// For each device that turns reminders on, it keeps: the address the browser gave for notifications,
// the time zone, the habits that have a plan (name, days, time, and what it comes after), the reminder settings, and which stars
// are already lit in the last few days. Nothing else, and no name or email.
// All of it is deleted when reminders are turned off, when the browser ends the subscription,
// or when the app hasn't been opened for 90 days.
//
// The key that signs the notifications is made here on first use and never leaves this service.
import { DurableObject } from 'cloudflare:workers';
import './model.js';
import { encrypt, sign, makeKeys } from './push.js';
import { wall, real, check, due } from './parts.js';

const S = globalThis.Stars, QUIET = 90 * 864e5;

export class Device extends DurableObject {
  async plan(d, after) {
    const next = S.reminders(d, new Date(after), 9)[0];
    const end = d.seen + QUIET;
    d.at = next ? +next.when : 0;
    await this.ctx.storage.put('d', d);
    await this.ctx.storage.setAlarm(next ? Math.min(real(d.at, d.tz), end) : end);
  }
  async save(d) {
    d.seen = Date.now();
    await this.plan(d, wall(Date.now(), d.tz));
    return true;
  }
  async light(k) {
    const d = await this.ctx.storage.get('d');
    if (!d) return false;
    d.done[k] = true;
    await this.plan(d, wall(Date.now(), d.tz));
    return true;
  }
  async off() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    return true;
  }
  async test() {
    const d = await this.ctx.storage.get('d');
    if (!d) return 0;
    // One every 10 seconds at most
    if (Date.now() - (d.tried || 0) < 10000) return 429;
    d.tried = Date.now();
    await this.ctx.storage.put('d', d);
    return this.send(d, { title: 'Reminders work', body: 'This is what one looks like.', keys: [], tag: 'test' });
  }
  async alarm() {
    const d = await this.ctx.storage.get('d');
    if (!d) return;
    if (Date.now() >= d.seen + QUIET) return this.off();
    const now = wall(Date.now(), d.tz), at = d.at;
    if (!at) return this.plan(d, now);
    if (at > now + 1000) return this.plan(d, now);
    // The next one is set first, so a failed notification never stops the ones after it
    await this.plan(d, at);
    if (now - at > 2 * 36e5) return;
    const n = due(d, at);
    if (n) for (let i = 0; i < 3; i++) {
      const r = await this.send(d, n);
      if (r && r < 500 && r !== 429) break;
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
  }
  async send(d, n) {
    try {
      const keys = await this.env.KEYS.get(this.env.KEYS.idFromName('vapid')).keys();
      const body = await encrypt(new TextEncoder().encode(JSON.stringify(n)), d.sub.p256dh, d.sub.auth);
      const r = await fetch(d.sub.endpoint, { method: 'POST', body, redirect: 'manual', headers: { Authorization: await sign(d.sub.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '7200', Urgency: 'high' } });
      if (r.status === 404 || r.status === 410) await this.off();
      return r.status;
    } catch { return 0; }
  }
}

export class Keys extends DurableObject {
  async keys() {
    return this.ctx.blockConcurrencyWhile(async () => {
      let k = await this.ctx.storage.get('k');
      if (!k) { k = await makeKeys(); await this.ctx.storage.put('k', k); }
      return k;
    });
  }
  async open() { return (await this.keys()).pub; }
}

export default {
  async fetch(request, env) {
    const head = { 'Access-Control-Allow-Origin': env.ORIGIN, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' };
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers: head });
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' && path === '/') return say(200, { service: 'stars-reminders' });
    if (request.headers.get('Origin') !== env.ORIGIN) return say(403, { error: 'not_this_app' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (request.method === 'GET' && path === '/key') return say(200, { key: await env.KEYS.get(env.KEYS.idFromName('vapid')).open() });
    const id = (env.CLIENT_ID || '').trim(), secret = (env.CLIENT_SECRET || '').trim();
    if (request.method === 'GET' && path === '/client') return say(200, { client: id && secret ? id : '' });
    if (request.method !== 'POST') return say(405, { error: 'method' });
    const text = await request.text();
    if (text.length > 40000) return say(413, { error: 'too_big' });
    let q;
    try { q = JSON.parse(text); } catch { return say(400, { error: 'request' }); }
    // Google sign-in. This adds the client secret, so it's never on a phone or in the public code. Nothing is kept or logged.
    if (path === '/token') {
      if (!id || !secret) return say(500, { error: 'setup' });
      const send = new URLSearchParams({ client_id: id, client_secret: secret });
      if (q && q.kind === 'code' && typeof q.code === 'string' && typeof q.verifier === 'string') { send.set('grant_type', 'authorization_code'); send.set('code', q.code); send.set('code_verifier', q.verifier); send.set('redirect_uri', env.APP); }
      else if (q && q.kind === 'refresh' && typeof q.token === 'string') { send.set('grant_type', 'refresh_token'); send.set('refresh_token', q.token); }
      else return say(400, { error: 'request' });
      try { const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: send }); return new Response(await r.text(), { status: r.status, headers: head }); } catch { return say(502, { error: 'google_unreachable' }); }
    }
    // The id is a long random one made on the device. Whoever has it can change that device's reminders and no other.
    if (!q || !/^[0-9a-f-]{36}$/.test(q.id || '')) return say(400, { error: 'request' });
    const dev = env.DEVICES.get(env.DEVICES.idFromName(q.id));
    if (path === '/save') { const d = check(q); return d ? say(200, { ok: await dev.save(d) }) : say(400, { error: 'request' }); }
    if (path === '/done') return typeof q.key === 'string' && q.key.length < 61 ? say(200, { ok: await dev.light(q.key) }) : say(400, { error: 'request' });
    if (path === '/test') { const r = await dev.test(); return say(r >= 200 && r < 300 ? 200 : 502, { sent: r }); }
    if (path === '/off') return say(200, { ok: await dev.off() });
    return say(404, { error: 'path' });
  },
};
