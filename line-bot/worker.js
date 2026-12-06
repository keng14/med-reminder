// LINE family bot for เตือนกินยา. Cloudflare Worker + one KV namespace (binding KV).
// Secrets (set in Cloudflare, never in this repo): LINE_TOKEN, LINE_SECRET.
// Vars: APP_URL (where the app lives), SUMMARY_HOUR (default 20, the app's own setting wins), MAX_ALERTS (missed-dose pushes per group per day, default 2).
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

// family notification settings from the app: miss/sum/cel on-off, h = summary hour (Thai). Missing = all on (older app versions).
export function cleanSet(o, h) {
  const b = v => v === undefined ? 1 : v ? 1 : 0;
  o = o && typeof o === 'object' ? o : {};
  return { miss: b(o.miss), sum: b(o.sum), cel: b(o.cel), h: Number.isInteger(o.h) && o.h >= 0 && o.h <= 23 ? o.h : h };
}
// streak (days in a row all taken) per person name, computed on the phone
export function cleanStreaks(o) {
  const out = {};
  if (o && typeof o === 'object' && !Array.isArray(o))
    for (const [k, v] of Object.entries(o).slice(0, 10)) if (Number.isInteger(v) && v >= 0 && v <= 999) out[k.slice(0, 20)] = v;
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

// people whose every dose today is ticked (only people with at least one dose)
export function allDone(dev, day) {
  const by = {};
  for (const x of (dev.days || {})[day] || []) (by[x.p] ||= []).push(x);
  return Object.entries(by).filter(([, xs]) => xs.every(x => x.ok)).map(([p, xs]) => ({ p, times: [...new Set(xs.map(x => x.t))].sort() }));
}

// ---------- celebration card (LINE Flex). Name, meal times, streak, blessing: no medicine names or doses ----------
const DAYC = ['#e8414b', '#f5b301', '#ec5f9b', '#2fae63', '#f07f1d', '#2f8de4', '#8a4fd8']; // Thai weekday colours, Sunday first
const DAYN = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const BLESS = ['ขอให้สุขภาพแข็งแรง อิ่มบุญ อิ่มใจ ตลอดวันอาทิตย์', 'ขอให้วันนี้สดใส สุขภาพแข็งแรง ยิ้มได้ทั้งวัน', 'ขอให้มีความสุข ร่างกายแข็งแรง ใจเบิกบาน', 'ขอให้สุขภาพดี มีแต่เรื่องดีๆ เข้ามา', 'ขอให้แข็งแรงสดชื่น คิดสิ่งใดสมปรารถนา', 'ขอให้สุขกายสบายใจ รับวันศุกร์อย่างสดใส', 'ขอให้พักผ่อนเต็มที่ สุขภาพแข็งแรงทั้งครอบครัว'];
export function celebrateCard(p, times, streak, day) {
  const wd = new Date(day + 'T00:00:00Z').getUTCDay(), col = DAYC[wd], [y, m, d] = day.split('-');
  const txt = (text, o = {}) => ({ type: 'text', text, wrap: true, align: 'center', ...o });
  const body = [
    txt(p, { weight: 'bold', size: 'xl', color: '#1b1d29' }),
    txt('กินยาครบทุกมื้อแล้ว 🎉', { weight: 'bold', size: 'lg', color: '#1f7a55', margin: 'md' }),
    txt('ไม่ต้องห่วงนะ แข็งแรงดี', { size: 'sm', color: '#646878' }),
    { type: 'box', layout: 'horizontal', margin: 'lg', spacing: 'sm', contents: times.slice(0, 6).map(t => ({ type: 'box', layout: 'vertical', contents: [txt('✅', { size: 'xl' }), txt(t, { size: 'sm', color: '#1b1d29' })] })) },
  ];
  if (streak >= 2) body.push(txt(`🏅 กินครบติดต่อกัน ${streak} วัน`, { weight: 'bold', color: '#b7791f', margin: 'lg' }));
  return {
    type: 'flex', altText: `🎉 ${p} กินยาครบทุกมื้อแล้ววันนี้`,
    contents: {
      type: 'bubble',
      header: { type: 'box', layout: 'vertical', backgroundColor: col, paddingAll: 'xl', contents: [txt(`สวัสดีวัน${DAYN[wd]}`, { weight: 'bold', size: 'xxl', color: '#ffffff' }), txt(`${+d}/${+m}/${y}`, { size: 'sm', color: '#ffffff' })] },
      body: { type: 'box', layout: 'vertical', contents: body },
      footer: { type: 'box', layout: 'vertical', backgroundColor: col, contents: [txt(BLESS[wd], { weight: 'bold', color: '#ffffff' }), txt('ส่งด้วยความห่วงใย จากแอปเตือนกินยา', { size: 'xxs', color: '#ffffff', margin: 'sm' })] },
    },
  };
}

// ---------- LINE API ----------
async function line(env, path, body) {
  const r = await fetch('https://api.line.me/v2/bot/message/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LINE_TOKEN }, body: JSON.stringify(body) });
  if (!r.ok) console.log('LINE', path, r.status, await r.text());
  return r.ok;
}
const reply = (env, token, text) => line(env, 'reply', { replyToken: token, messages: [{ type: 'text', text: text.slice(0, 4900) }] });
const push = (env, to, text) => line(env, 'push', { to, messages: [{ type: 'text', text: text.slice(0, 4900) }] });
const pushMsgs = (env, to, messages) => line(env, 'push', { to, messages });

async function verify(env, body, sig) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.LINE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const want = btoa(String.fromCharCode(...mac));
  return !!sig && sig.length === want.length && [...sig].reduce((a, c, i) => a | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0;
}

// ---------- KV: dev:<token> = {g, at, days, set, st}; pair:<code> = groupId; sent:<group>:<day> = {sum, n, k[], c[]} ----------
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
  const max = env.MAX_ALERTS === undefined ? 2 : +env.MAX_ALERTS;
  const groups = {};
  for (const d of await devices(env)) (groups[d.g] ||= []).push({ ...d, set: cleanSet(d.set, +env.SUMMARY_HOUR || 20) });
  for (const [g, devs] of Object.entries(groups)) {
    const sk = `sent:${g}:${day}`, sent = { sum: 0, n: 0, k: [], c: [], ...(await env.KV.get(sk, 'json')) };
    let changed = false;
    // celebration: one card per person per day, all cards of this tick in one push (max 5 messages per push)
    const cel = devs.filter(d => d.set.cel).flatMap(d => allDone(d, day).filter(x => !sent.c.includes(x.p)).map(x => ({ ...x, st: (d.st || {})[x.p] || 0 }))).slice(0, 5);
    if (cel.length && await pushMsgs(env, g, cel.map(x => celebrateCard(x.p, x.times, x.st, day)))) { sent.c.push(...cel.map(x => x.p)); changed = true }
    const sumDevs = devs.filter(d => d.set.sum), sumAt = Math.min(...sumDevs.map(d => d.set.h)) * 60;
    // everyone already got a card today: the summary would only repeat it, save the quota
    const allCel = sumDevs.every(d => { const ps = new Set(((d.days || {})[day] || []).map(x => x.p)); return ps.size && [...ps].every(p => sent.c.includes(p)) });
    if (!sent.sum && sumDevs.length && nm >= sumAt) {
      if (allCel) { sent.sum = 1; changed = true }
      else if (await push(env, g, '🌙 สรุปประจำวัน\n' + statusText(sumDevs, day, now))) { sent.sum = 1; changed = true }
    } else if (sent.n < max) {
      const miss = devs.filter(d => d.set.miss).flatMap(d => newlyMissed(d, day, nm, sent.k));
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
      await env.KV.put('dev:' + token, JSON.stringify({ g: dev.g, at: `${+dayKey(n).slice(8)}/${+dayKey(n).slice(5, 7)} ${n.toISOString().slice(11, 16)}`, days, set: cleanSet(o.set), st: cleanStreaks(o.st) }));
      return json(env, { ok: 1 });
    }
    if (url.pathname === '/unpair') { await env.KV.delete('dev:' + token); return json(env, { ok: 1 }) }
    return json(env, { error: 'not found' }, 404);
  },
  scheduled: (_, env, ctx) => ctx.waitUntil(cron(env)),
};
