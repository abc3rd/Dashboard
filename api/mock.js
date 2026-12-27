// TEST BRANCH ONLY. Stands in for the server so the signed-in screens can be
// checked with made-up data. No real account, no real question, no real answer.
const now = Date.now();
const H = 3600e3;
const store = globalThis.__air ??= {
  logs: [
    [1, 'What is a good dinner with chicken and rice?', 'Try a one-pan chicken and rice bake with peas.', 'fast_model', 1100, ['dinner']],
    [5, 'How do I get a coffee stain out of a shirt?', 'Blot it, then soak in cool water with dish soap.', 'fast_model', 900, []],
    [27, 'I want to start a small lawn care business by myself. What are the first five things I should do, and in what order?', '## First five steps\n\n1. **Register** the business.\n2. Get insurance.\n3. Buy a mower.\n4. Set prices.\n5. Find your first ten customers.', 'smart_model', 4200, ['work']],
    ...Array.from({ length: 10 }, (_, i) => [50 + i * 20, `Sample question number ${i + 1}`, `Sample answer number ${i + 1}.`, i % 3 ? 'fast_model' : 'smart_model', 1000 + i * 100, []]),
  ].map(([h, prompt, answer, chosen_model, latency_ms, tags], i) => ({
    id: `q${i}`, prompt, answer, chosen_model, latency_ms, tags, created_by_id: 'u1', created_date: new Date(now - h * H).toISOString(),
  })),
};

export default function handler(req, res) {
  const path = String(req.query.path || '');
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const user = token.startsWith('test') ? { id: 'u1', email: 'test.person@example.com', full_name: 'Test Person', role: token === 'test-admin' ? 'admin' : 'user' } : null;
  if (path !== 'debug') (store.seen ??= []).push([req.method, path, token.slice(0, 12), Object.keys(req.headers).filter((h) => /auth|app/i.test(h))]);
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const send = (code, data) => res.status(code).json(data);

  if (path.includes('public-settings')) return send(200, { id: 'x', public_settings: 'public_without_login' });
  if (path.endsWith('auth/logout')) return res.redirect(302, req.query.from_url || '/');
  if (path.endsWith('entities/User/me')) return user ? send(200, user) : send(401, { message: 'no' });
  if (path.includes('entities/Subscription')) return send(200, []);
  if (path.includes('entities/RouterPacket')) return send(200, []);
  if (path.includes('entities/QueryLog')) {
    if (!user) return send(401, { message: 'no' });
    const id = path.split('entities/QueryLog/')[1];
    if (req.method === 'PUT') {
      Object.assign(store.logs.find((l) => l.id === id) || {}, body);
      return send(200, store.logs.find((l) => l.id === id));
    }
    if (req.method === 'DELETE') {
      const ids = id ? [id] : body?.id?.$in || body?.q?.id?.$in || [];
      store.last = { path, method: req.method, body, q: req.query };
      store.logs = store.logs.filter((l) => !ids.includes(l.id));
      return send(200, { success: true, deleted: ids.length });
    }
    let list = [...store.logs].sort((a, b) => b.created_date.localeCompare(a.created_date));
    if (req.query.sort === 'created_date') list.reverse();
    const q = req.query.q ? JSON.parse(req.query.q) : {};
    if (q.created_date?.$gte) list = list.filter((l) => l.created_date >= q.created_date.$gte);
    return send(200, list.slice(0, Number(req.query.limit) || 50));
  }
  if (path.includes('functions/ucpRouter')) {
    if (body.action === 'ask') {
      const smart = body.prompt.length >= 100;
      const log = { id: `q${Date.now()}`, prompt: body.prompt, answer: `Sample answer to: ${body.prompt}`, chosen_model: smart ? 'smart_model' : 'fast_model', latency_ms: 1200, tags: [], created_by_id: 'u1', created_date: new Date().toISOString() };
      if (user) store.logs.push(log);
      return send(200, { success: true, prompt: log.prompt, final_answer: log.answer, chosen_model: log.chosen_model, latency_ms: log.latency_ms });
    }
    return send(200, { success: true, packet: null });
  }
  if (path.includes('functions/deleteAccount')) {
    store.logs = [];
    return send(200, { success: true, userDeleted: true });
  }
  if (path === 'debug') return send(200, { last: store.last, seen: (store.seen || []).slice(-25) });
  return send(200, {});
}
