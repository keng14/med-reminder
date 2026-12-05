// LINE family bot for เตือนกินยา. Cloudflare Worker + one KV namespace (binding KV).
// Secrets (set in Cloudflare, never in this repo): LINE_TOKEN, LINE_SECRET.
// Vars: APP_URL (where the app lives), SUMMARY_HOUR (default 20), MAX_ALERTS (missed-dose pushes per group per day, default 2).
// shortcut: times are Thailand time (UTC+7, no DST), add a TZ var if family lives elsewhere.

const TZ_MS = 7 * 3600e3, LATE = 60; // minutes after a dose time before it counts as missed (matches the app's GRACE)
const DK = /^\d{4}-\d{2}-\d{2}$/, HM = /^\d{2}:\d{2}$/;
const nowTH = () => new Date(Date.now() + TZ_MS);
const dayKey = d => d.toISOString().slice(0, 10);
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const cors = env => ({ 'Access-Control-Allow-Origin': new URL(env.APP_URL || 'https://keng14.github.io').origin, 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'POST,OPTIONS' });
const json = (env, o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...cors(env) } });
const rand = (n, abc) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => abc[b % abc.length]).join('');

// ---------- validation of what a phone sends (trust boundary) ----------
export function cleanDays(days) {
  if (!days || typeof days !== 'object' || Array.isArray(days)) return null;
  const out = {}, keys = Object.keys(days);
  if (keys.length > 3) return null;
  for (const k of keys) {
    if (!DK.test(k) || !Array.isArray(days[k]) || days[k].length > 60) return null;
    out[k] = [];
    for (const x of days[k]) {
      if (!x || typeof x.p !== 'string' || typeof x.m !== 'string' || !HM.test(x.t) || !(x.ok === '' || HM.test(x.ok))) return null;
      out[k].push({ p: x.p.slice(0, 20), m: x.m.slice(0, 40), t: x.t, ok: x.ok });
    }
  }
  return out;
}

// ---------- text the family sees: names, times, ticks only ----------
export function statusText(devs, day, now = nowTH()) {
  const today = day === dayKey(now), nm = now.getUTCHours() * 60 + now.getUTCMinutes();
  const lines = [], [y, m, d] = day.split('-');
  lines.push(`💊 ยาวันที่ ${+d}/${+m}/${y}`);
  if (!devs.length) return lines.concat('ยังไม่มีมือถือเชื่อมกับกลุ่มนี้ พิมพ์ "ผูกแอป" เพื่อเริ่ม').join('\n');
  for (const dev of devs) {
    const ds = (dev.days || {})[day];
    if (!ds) { lines.push(`⚠️ ไม่มีข้อมูลวันนี้ (แอปไม่ได้เปิดมาหลายวัน อัปเดตล่าสุด ${dev.at || '-'})`); continue }
    const by = {};
    for (const x of ds) (by[x.p] ||= []).push(x);
    if (!ds.length) lines.push('วันนี้ไม่มียาตามเวลา');
    for (const [p, xs] of Object.entries(by)) {
      lines.push(`\n👤 ${p}: กินแล้ว ${xs.filter(x => x.ok).length}/${xs.length}`);
      for (const x of xs.sort((a, b) => mins(a.t) - mins(b.t)))
        lines.push(x.ok ? `✅ ${x.t} ${x.m} (${x.ok})` : !today || nm >= mins(x.t) + LATE ? `❌ ${x.t} ${x.m} ยังไม่ได้ติ๊ก` : `⏳ ${x.t} ${x.m}`);
    }
    lines.push(`(อัปเดตจากมือถือล่าสุด ${dev.at || '-'})`);
  }
  return lines.join('\n');
}

// newly missed doses today that have not been alerted yet
export function newlyMissed(dev, day, nm, sentKeys) {
  return ((dev.days || {})[day] || []).filter(x => !x.ok && nm >= mins(x.t) + LATE && !sentKeys.includes(x.p + '|' + x.m + '|' + x.t));
}

// ---------- LINE API ----------
async function line(env, path, body) {
  const r = await fetch('https://api.line.me/v2/bot/message/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LINE_TOKEN }, body: JSON.stringify(body) });
  if (!r.ok) console.log('LINE', path, r.status, await r.text());
  return r.ok;
}
const reply = (env, token, text) => line(env, 'reply', { replyToken: token, messages: [{ type: 'text', text: text.slice(0, 4900) }] });
const push = (env, to, text) => line(env, 'push', { to, messages: [{ type: 'text', text: text.slice(0, 4900) }] });

async function verify(env, body, sig) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.LINE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const want = btoa(String.fromCharCode(...mac));
  return !!sig && sig.length === want.length && [...sig].reduce((a, c, i) => a | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0;
}

// ---------- KV: dev:<token> = {g, at, days}; pair:<code> = groupId; sent:<token>:<day> = {sum, n, k[]} ----------
async function devices(env, g) {
  const out = [];
  for (const k of (await env.KV.list({ prefix: 'dev:' })).keys) {
    const d = await env.KV.get(k.name, 'json');
    if (d && (!g || d.g === g)) out.push({ ...d, id: k.name.slice(4) });
  }
  return out;
}

async function onEvent(env, ev, host) {
  const src = ev.source || {}, g = src.groupId || src.roomId || src.userId;
  if (ev.type === 'join' || ev.type === 'follow')
    return reply(env, ev.replyToken, 'สวัสดีครับ 💊 บอทเตือนกินยา\nพิมพ์ "ผูกแอป" เพื่อเชื่อมแอปในมือถือกับกลุ่มนี้\nพิมพ์ "กินยายัง" เพื่อดูว่าวันนี้กินยาครบหรือยัง');
  if (ev.type !== 'message' || ev.message.type !== 'text' || !g) return;
  const t = ev.message.text.trim().toLowerCase();
  if (/^(ผูกแอป|pair)$/.test(t)) {
    const code = rand(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    await env.KV.put('pair:' + code, g, { expirationTtl: 600 });
    const link = `${env.APP_URL || 'https://keng14.github.io/med-reminder/'}#pair=${code}@${host}`;
    return reply(env, ev.replyToken, `รหัสผูกแอป: ${code} (ใช้ได้ 10 นาที)\nบนมือถือคนที่กินยา เปิดลิงก์นี้ในแอป หรือคัดลอกไปวางที่ ยาของฉัน > แจ้ง LINE ครอบครัว\n${link}`);
  }
  if (/^(กินยายัง|กินยารึยัง|กินยาหรือยัง|ยา|status)\??$/.test(t))
    return reply(env, ev.replyToken, statusText(await devices(env, g), dayKey(nowTH())));
  if (/^(เลิกผูก|unpair)$/.test(t)) {
    const ds = await devices(env, g);
    for (const d of ds) await env.KV.delete('dev:' + d.id);
    return reply(env, ev.replyToken, `ยกเลิกการเชื่อม ${ds.length} เครื่องแล้ว`);
  }
}

async function cron(env) {
  const now = nowTH(), day = dayKey(now), nm = now.getUTCHours() * 60 + now.getUTCMinutes();
  const sumAt = (+env.SUMMARY_HOUR || 20) * 60, max = env.MAX_ALERTS === undefined ? 2 : +env.MAX_ALERTS;
  const groups = {};
  for (const d of await devices(env)) (groups[d.g] ||= []).push(d);
  for (const [g, devs] of Object.entries(groups)) {
    const sk = `sent:${g}:${day}`, sent = (await env.KV.get(sk, 'json')) || { sum: 0, n: 0, k: [] };
    let changed = false;
    if (!sent.sum && nm >= sumAt) {
      if (await push(env, g, '🌙 สรุปประจำวัน\n' + statusText(devs, day, now))) { sent.sum = 1; changed = true }
    } else if (sent.n < max) {
      const miss = devs.flatMap(d => newlyMissed(d, day, nm, sent.k));
      if (miss.length && await push(env, g, '⏰ ยังไม่ได้ติ๊กกินยา\n' + miss.map(x => `👤 ${x.p}: ${x.t} ${x.m}`).join('\n') + '\nช่วยโทรถามหน่อยนะ หรือพิมพ์ "กินยายัง" เพื่อดูทั้งหมด')) {
        sent.n++; sent.k.push(...miss.map(x => x.p + '|' + x.m + '|' + x.t)); changed = true;
      }
    }
    if (changed) await env.KV.put(sk, JSON.stringify(sent), { expirationTtl: 3 * 86400 });
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (req.method !== 'POST') return new Response('ok');
    const body = await req.text();
    if (body.length > 20000) return json(env, { error: 'too big' }, 413);

    if (url.pathname === '/webhook') {
      if (!(await verify(env, body, req.headers.get('x-line-signature')))) return new Response('bad signature', { status: 401 });
      for (const ev of JSON.parse(body).events || []) await onEvent(env, ev, url.host);
      return new Response('ok');
    }

    let o; try { o = JSON.parse(body) } catch { return json(env, { error: 'bad json' }, 400) }
    if (url.pathname === '/pair') {
      const code = String(o.code || '').toUpperCase();
      const g = /^[A-Z0-9]{6}$/.test(code) && await env.KV.get('pair:' + code);
      if (!g) return json(env, { error: 'code' }, 404);
      await env.KV.delete('pair:' + code);
      const token = rand(40, 'abcdefghijklmnopqrstuvwxyz0123456789');
      await env.KV.put('dev:' + token, JSON.stringify({ g, at: '', days: {} }));
      await push(env, g, '✅ เชื่อมแอปเตือนกินยากับกลุ่มนี้แล้ว');
      return json(env, { token });
    }

    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const dev = /^[a-z0-9]{40}$/.test(token) && await env.KV.get('dev:' + token, 'json');
    if (!dev) return json(env, { error: 'unpaired' }, 401);
    if (url.pathname === '/sync') {
      const days = cleanDays(o.days);
      if (!days) return json(env, { error: 'bad data' }, 400);
      const n = nowTH();
      await env.KV.put('dev:' + token, JSON.stringify({ g: dev.g, at: `${+dayKey(n).slice(8)}/${+dayKey(n).slice(5, 7)} ${n.toISOString().slice(11, 16)}`, days }));
      return json(env, { ok: 1 });
    }
    if (url.pathname === '/unpair') { await env.KV.delete('dev:' + token); return json(env, { ok: 1 }) }
    return json(env, { error: 'not found' }, 404);
  },
  scheduled: (_, env, ctx) => ctx.waitUntil(cron(env)),
};
