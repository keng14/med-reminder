// Self-check: node line-bot/test.mjs (Node 20+). Runs the worker with a fake KV and fake LINE API.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import W, { cleanDays, statusText, newlyMissed, cleanSet, cleanStreaks, allDone, celebrateCard } from './worker.js';

const store = new Map(), sent = [];
const KV = {
  get: async (k, t) => store.has(k) ? (t === 'json' ? JSON.parse(store.get(k)) : store.get(k)) : null,
  put: async (k, v) => void store.set(k, v), delete: async k => void store.delete(k),
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) }),
};
globalThis.fetch = async (url, o) => { sent.push({ url, body: JSON.parse(o.body) }); return new Response('{}') };
const env = { KV, LINE_TOKEN: 't', LINE_SECRET: 'sec', APP_URL: 'https://keng14.github.io/med-reminder/', MAX_ALERTS: '2' };
const sign = async b => { const k = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('sec'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return Buffer.from(await webcrypto.subtle.sign('HMAC', k, new TextEncoder().encode(b))).toString('base64') };
const post = async (path, body, h = {}) => W.fetch(new Request('https://bot.example' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: h }), env);
const hook = async text => { const b = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'group', groupId: 'G1' }, message: { type: 'text', text } }] }); return post('/webhook', b, { 'x-line-signature': await sign(b) }) };

// validation
assert.equal(cleanDays({ '2026-12-05': [{ p: 'แม่', m: 'A', t: '8:00', ok: '' }] }), null);
assert.equal(cleanDays({ a: 1, b: 1, c: 1, d: 1 }), null);
assert.equal(cleanDays([]), null);
assert.deepEqual(cleanDays({ '2026-12-05': [{ p: 'x'.repeat(50), m: 'A', t: '08:00', ok: '', extra: 'dropped' }] })['2026-12-05'][0], { p: 'x'.repeat(20), m: 'A', t: '08:00', ok: '' });

// bad signature rejected
assert.equal((await post('/webhook', '{"events":[]}', { 'x-line-signature': 'nope' })).status, 401);

// pair: group asks, phone pairs with the code from the link
await hook('ผูกแอป');
const link = sent.at(-1).body.messages[0].text.match(/#pair=([A-Z0-9]{6})@bot\.example/);
assert.ok(link, 'reply has pairing link');
assert.equal((await post('/pair', { code: 'ZZZZZZ' })).status, 404);
const { token } = await (await post('/pair', { code: link[1] })).json();
assert.match(token, /^[a-z0-9]{40}$/);
assert.equal((await post('/pair', { code: link[1] })).status, 404, 'code is single use');

// sync needs the token and valid data
const auth = { authorization: 'Bearer ' + token };
assert.equal((await post('/sync', { days: {} }, { authorization: 'Bearer ' + 'a'.repeat(40) })).status, 401);
assert.equal((await post('/sync', { days: { bad: [] } }, auth)).status, 400);
const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
assert.equal((await post('/sync', { days: { [day]: [{ p: 'แม่', m: 'Metformin', t: '00:00', ok: '00:05' }, { p: 'แม่', m: 'Amlodipine', t: '00:00', ok: '' }] } }, auth)).status, 200);

// status reply (free reply API)
await hook('กินยายัง');
const st = sent.at(-1);
assert.match(st.url, /reply$/);
assert.match(st.body.messages[0].text, /แม่: กินแล้ว 1\/2/);

// cron: one missed alert, not repeated
const before = sent.length;
const late = new Date(Date.now() + 7 * 3600e3).getUTCHours() * 60 >= 60; // dose at 00:00 counts missed after 01:00 Thai time
await W.scheduled({}, env, { waitUntil: p => p }); await new Promise(r => setTimeout(r, 50));
await W.scheduled({}, env, { waitUntil: p => p }); await new Promise(r => setTimeout(r, 50));
const pushes = sent.slice(before).filter(x => x.url.endsWith('push'));
assert.ok(pushes.length <= 1, 'no duplicate pushes');
if (late) assert.equal(pushes.length, 1);

// pure helpers
const now = new Date(Date.UTC(2026, 11, 5, 9, 0)); // 09:00 "Thai" clock in the shifted date
const dev = { at: '5/12 08:00', days: { '2026-12-05': [{ p: 'พ่อ', m: 'A', t: '08:00', ok: '' }, { p: 'พ่อ', m: 'B', t: '12:00', ok: '' }] } };
assert.match(statusText([dev], '2026-12-05', now), /❌ 08:00 A.*\n⏳ 12:00 B/s);
assert.equal(newlyMissed(dev, '2026-12-05', 9 * 60, []).length, 1);
assert.equal(newlyMissed(dev, '2026-12-05', 9 * 60, ['พ่อ|A|08:00']).length, 0);
assert.match(statusText([{ at: '1/12 08:00', days: {} }], '2026-12-05', now), /ไม่มีข้อมูลวันนี้/);

// settings + streak validation
assert.deepEqual(cleanSet(undefined, 20), { miss: 1, sum: 1, cel: 1, h: 20 });
assert.deepEqual(cleanSet({ miss: false, sum: 1, cel: 0, h: 21 }, 20), { miss: 0, sum: 1, cel: 0, h: 21 });
assert.equal(cleanSet({ h: 24 }, 20).h, 20);
assert.equal(cleanSet({ h: '8' }).h, undefined, 'stored without h so SUMMARY_HOUR fills it later');
assert.deepEqual(cleanStreaks({ แม่: 5, พ่อ: -1, x: 1.5, y: 'a' }), { แม่: 5 });
assert.deepEqual(cleanStreaks([1]), {});

// celebration card: only people with every dose ticked; no medicine names in the message
const two = { days: { '2026-12-05': [{ p: 'แม่', m: 'Metformin', t: '12:00', ok: '12:01' }, { p: 'แม่', m: 'Aspirin', t: '08:00', ok: '08:02' }, { p: 'พ่อ', m: 'B', t: '08:00', ok: '' }] } };
assert.deepEqual(allDone(two, '2026-12-05'), [{ p: 'แม่', times: ['08:00', '12:00'] }]);
const card = celebrateCard('แม่', ['08:00', '12:00'], 5, '2026-12-07'), cj = JSON.stringify(card);
assert.equal(card.type, 'flex');
assert.match(cj, /สวัสดีวันจันทร์/); assert.match(cj, /#f5b301/); assert.match(cj, /ติดต่อกัน 5 วัน/);
assert.doesNotMatch(cj, /Metformin|Aspirin/);
assert.doesNotMatch(JSON.stringify(celebrateCard('แม่', ['08:00'], 1, '2026-12-07')), /ติดต่อกัน/);

// cron with settings: a fresh pairing, then celebration once a day, and missed alerts off
store.clear(); sent.length = 0;
await hook('ผูกแอป');
const tok2 = (await (await post('/pair', { code: sent.at(-1).body.messages[0].text.match(/#pair=([A-Z0-9]{6})/)[1] })).json()).token, auth2 = { authorization: 'Bearer ' + tok2 };
const tick = async () => { await W.scheduled({}, env, { waitUntil: p => p }); await new Promise(r => setTimeout(r, 50)) };
const pushesSince = n => sent.slice(n).filter(x => x.url.endsWith('push'));
// all ticked, summary hour already passed (h:0): celebration goes, summary is skipped as it would repeat the card
assert.equal((await post('/sync', { days: { [day]: [{ p: 'แม่', m: 'Metformin', t: '00:00', ok: '00:05' }] }, set: { miss: 1, sum: 1, cel: 1, h: 0 }, st: { แม่: 3 } }, auth2)).status, 200);
let n0 = sent.length; await tick(); await tick();
let ps = pushesSince(n0);
assert.equal(ps.length, 1, 'one celebration push, no repeat, no summary');
assert.equal(ps[0].body.messages[0].type, 'flex');
assert.match(JSON.stringify(ps[0].body), /ติดต่อกัน 3 วัน/);
assert.doesNotMatch(JSON.stringify(ps[0].body), /Metformin/);
// celebration off, missed alerts off, summary on at 00: only the summary goes
store.delete(`sent:G1:${day}`);
await post('/sync', { days: { [day]: [{ p: 'แม่', m: 'Metformin', t: '00:00', ok: '' }] }, set: { miss: 0, sum: 1, cel: 0, h: 0 } }, auth2);
n0 = sent.length; await tick(); await tick();
ps = pushesSince(n0);
assert.equal(ps.length, 1); assert.match(ps[0].body.messages[0].text, /สรุปประจำวัน/);
// everything off: nothing pushed
store.delete(`sent:G1:${day}`);
await post('/sync', { days: { [day]: [{ p: 'แม่', m: 'Metformin', t: '00:00', ok: '' }] }, set: { miss: 0, sum: 0, cel: 0, h: 0 } }, auth2);
n0 = sent.length; await tick();
assert.equal(pushesSince(n0).length, 0);

// unpair from the group
await hook('เลิกผูก');
assert.equal((await post('/sync', { days: {} }, auth2)).status, 401);
console.log('line-bot: all checks passed');
