// Runs the server code against a small made-up store. No network, no real records.
import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';

process.env.SUPABASE_URL = 'https://store.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret';
process.env.GEMINI_API_KEY = 'test-ai';
const { default: ask } = await import('../api/invoke-llm.js');
const { default: remove } = await import('../api/delete-account.js');

const people = { tokA: { id: 'a', email: 'a@example.com' }, tokB: { id: 'b', email: 'b@example.com' } };
let db; let aiCalls; let aiOk; let storeDown;
beforeEach(() => {
  db = { detdash_query_logs: [], detdash_subscriptions: [], detdash_users: [{ email: 'a@example.com' }, { email: 'b@example.com' }], files: ['a/one.txt', 'b/two.txt'] };
  aiCalls = 0; aiOk = true; storeDown = false;
});
const json = (body, status = 200, headers) => new Response(body === null ? null : JSON.stringify(body), { status, headers });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input); const method = init.method || 'GET';
  if (url.host.includes('googleapis')) { aiCalls += 1; return aiOk ? json({ candidates: [{ content: { parts: [{ text: 'an answer' }] } }] }) : json({}, 500); }
  assert.equal(url.host, 'store.test'); assert.equal(init.headers.apikey, 'test-secret');
  if (storeDown) return json({}, 500);
  if (url.pathname === '/auth/v1/user') { const p = people[init.headers.Authorization.slice(7)]; return p ? json(p) : json({}, 401); }
  if (url.pathname.startsWith('/storage/')) {
    const body = JSON.parse(init.body);
    if (method === 'DELETE') { db.files = db.files.filter((f) => !body.prefixes.includes(f)); return json([]); }
    return json(db.files.filter((f) => f.startsWith(body.prefix)).map((f) => ({ name: f.slice(body.prefix.length) })));
  }
  const table = url.pathname.split('/').pop();
  const match = (row) => [...url.searchParams].every(([k, v]) => k === 'select' || (v.startsWith('eq.') ? row[k] === v.slice(3) : v.startsWith('gte.') ? row[k] >= v.slice(4) : true));
  if (method === 'POST') { db[table].push(JSON.parse(init.body)); return json(null, 201); }
  if (method === 'DELETE') { db[table] = db[table].filter((r) => !match(r)); return new Response(null, { status: 204 }); }
  if (method === 'PATCH') { db[table].filter(match).forEach((r) => Object.assign(r, JSON.parse(init.body))); return new Response(null, { status: 204 }); }
  const found = db[table].filter(match);
  return method === 'HEAD' ? json(null, 200, { 'content-range': `*/${found.length}` }) : json(found);
};
const run = async (handler, { token, ip = '1.1.1.1', body = { prompt: 'full', question: 'hello', chosen_model: 'fast_model' }, method = 'POST', headers = {} } = {}) => {
  const out = {}; const res = { status(c) { out.code = c; return res; }, json(b) { out.body = b; return res; } };
  await handler({ method, body, headers: { 'x-vercel-forwarded-for': ip, ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }, res);
  return out;
};

test('a question is answered and saved under its owner', async () => {
  const r = await run(ask, { token: 'tokA' });
  assert.equal(r.code, 200); assert.equal(r.body.output, 'an answer');
  const [row] = db.detdash_query_logs;
  assert.deepEqual([row.created_by_id, row.prompt, row.answer, row.chosen_model], ['a', 'hello', 'an answer', 'fast_model']);
});
test('the eleventh question of the day is refused, for that person only', async () => {
  for (let i = 0; i < 10; i += 1) assert.equal((await run(ask, { token: 'tokA' })).code, 200);
  const r = await run(ask, { token: 'tokA' });
  assert.deepEqual([r.code, r.body.error, r.body.used, aiCalls], [402, 'free_limit_reached', 10, 10]);
  assert.equal((await run(ask, { token: 'tokB' })).code, 200);
});
test('twenty questions at once still stop at the limit', async () => {
  const all = await Promise.all(Array.from({ length: 20 }, () => run(ask, { token: 'tokA' })));
  assert.ok(all.filter((r) => r.code === 200).length <= 10); assert.ok(aiCalls <= 10);
});
test('visitors are counted by address, cannot reset it, and no address is stored', async () => {
  for (let i = 0; i < 10; i += 1) await run(ask, { headers: { 'x-forwarded-for': `9.9.9.${i}` }, body: { prompt: 'p', session_id: `s${i}` } });
  assert.equal((await run(ask)).code, 402);
  assert.equal((await run(ask, { ip: '2.2.2.2' })).code, 200);
  assert.ok(!JSON.stringify(db.detdash_query_logs).includes('1.1.1.1'));
});
test('a paid plan has no personal limit', async () => {
  db.detdash_subscriptions.push({ legacy_id: 's', user_email: 'a@example.com', status: 'active' });
  for (let i = 0; i < 12; i += 1) assert.equal((await run(ask, { token: 'tokA' })).code, 200);
});
test('everyone together stops at the daily total', async () => {
  process.env.ROUTER_TOTAL_DAILY = '3';
  for (let i = 0; i < 3; i += 1) assert.equal((await run(ask, { ip: `3.3.3.${i}` })).code, 200);
  assert.equal((await run(ask, { ip: '3.3.3.9' })).code, 429);
  delete process.env.ROUTER_TOTAL_DAILY;
});
test('a failed answer does not use up a question', async () => {
  aiOk = false; assert.equal((await run(ask, { token: 'tokA' })).code, 502); assert.equal(db.detdash_query_logs.length, 0);
});
test('if usage cannot be checked, the AI is not called', async () => {
  storeDown = true; const r = await run(ask, { token: 'tokA' });
  assert.deepEqual([r.code, r.body.error, aiCalls], [503, 'quota_check_failed', 0]);
});
test('answers stay off until both keys are set', async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal((await run(ask, { method: 'GET' })).body.configured, false); assert.equal((await run(ask)).code, 503); assert.equal(aiCalls, 0);
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret';
  assert.equal((await run(ask, { method: 'GET' })).body.configured, true);
});
test('delete account removes that person and nobody else', async () => {
  await run(ask, { token: 'tokA' }); await run(ask, { token: 'tokB' });
  db.detdash_subscriptions.push({ legacy_id: 'x', user_email: 'a@example.com', status: 'pending' });
  assert.equal((await run(remove)).code, 401);
  assert.equal((await run(remove, { token: 'tokA' })).code, 200);
  assert.deepEqual(db.detdash_query_logs.map((r) => r.created_by_id), ['b']);
  assert.deepEqual([db.detdash_users.length, db.detdash_subscriptions.length, db.files], [1, 0, ['b/two.txt']]);
});
test('a running paid plan blocks deletion', async () => {
  db.detdash_subscriptions.push({ legacy_id: 's', user_email: 'a@example.com', status: 'active' });
  assert.equal((await run(remove, { token: 'tokA' })).code, 409); assert.equal(db.detdash_users.length, 2);
});
