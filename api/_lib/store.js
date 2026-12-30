// Server-side access to AI Router's own tables. The secret key lives ONLY in
// Vercel env vars (SUPABASE_SERVICE_ROLE_KEY), never in the browser or the repo.
import { createHash, randomBytes } from 'node:crypto';

const url = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://nrvxfjnpfiuutuuepjxj.supabase.co';
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
export const storeReady = () => !!secret();

async function call(path, { method = 'GET', body, headers = {}, token } = {}) {
  const res = await fetch(url() + path, {
    method,
    headers: { apikey: secret(), Authorization: `Bearer ${token || secret()}`, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`store ${method} ${path.split('?')[0]} ${res.status}`);
  return res;
}

const eq = (value) => `eq.${encodeURIComponent(value)}`;
const rows = async (path) => (await call(`/rest/v1/${path}`)).json();
const remove = (path) => call(`/rest/v1/${path}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });

/** The signed-in person behind this request, or null for a visitor. */
export async function personFrom(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer /i, '');
  if (!token) return null;
  try {
    const user = await (await call('/auth/v1/user', { token })).json();
    return user?.id && user?.email ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}

// Visitors are counted by the address Vercel itself saw, never by anything the
// browser sends, and only a one-way hash of it is stored.
export function visitorKey(req) {
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim();
  return `ip:${createHash('sha256').update(`${secret()}|${ip}`).digest('hex').slice(0, 32)}`;
}

const today = () => `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
const count = async (filter) => {
  const res = await call(`/rest/v1/detdash_query_logs?select=legacy_id&created_date=gte.${today()}${filter}`, {
    method: 'HEAD', headers: { Prefer: 'count=exact' },
  });
  const total = Number((res.headers.get('content-range') || '').split('/')[1]);
  if (!Number.isFinite(total)) throw new Error('store count missing');
  return total;
};

export const subscriptionsOf = (email) => rows(`detdash_subscriptions?select=legacy_id,status&user_email=${eq(email)}`);

/**
 * Takes one question from today's allowance. The row is written first and then
 * counted, so questions sent at the same moment can't slip past the limit.
 * Returns { id } or { refused, used }.
 */
export async function takeQuestion({ person, visitor, prompt, limit, totalLimit }) {
  const paid = person ? (await subscriptionsOf(person.email)).some((s) => s.status === 'active') : false;
  const id = randomBytes(12).toString('hex');
  const now = new Date().toISOString();
  await call('/rest/v1/detdash_query_logs', {
    method: 'POST', headers: { Prefer: 'return=minimal' },
    body: { legacy_id: id, created_date: now, updated_date: now, is_sample: 'false', prompt, session_id: person ? '' : visitor, created_by_id: person?.id ?? null, created_by: person?.email ?? null, tags: '[]' },
  });
  try {
    const mine = person ? `&created_by_id=${eq(person.id)}` : `&session_id=${eq(visitor)}`;
    const [used, total] = await Promise.all([paid ? 0 : count(mine), count('')]);
    if (used <= limit && total <= totalLimit) return { id };
    await giveBack(id);
    return { refused: used > limit ? 'person' : 'total', used: used - 1 };
  } catch (error) {
    await giveBack(id).catch(() => {});
    throw error;
  }
}

export const giveBack = (id) => remove(`detdash_query_logs?legacy_id=${eq(id)}`);
export const saveAnswer = (id, answer) => call(`/rest/v1/detdash_query_logs?legacy_id=${eq(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: answer });

/** Removes everything AI Router holds about one person. */
export async function deletePerson({ id, email }) {
  await remove(`detdash_subscriptions?user_email=${eq(email)}`);
  await remove(`detdash_query_logs?created_by_id=${eq(id)}`);
  const files = await (await call('/storage/v1/object/list/detdash-vault', { method: 'POST', body: { prefix: `${id}/`, limit: 1000 } })).json();
  if (files.length) await call('/storage/v1/object/detdash-vault', { method: 'DELETE', body: { prefixes: files.map((f) => `${id}/${f.name}`) } });
  await remove(`detdash_users?email=${eq(email)}`);
}
