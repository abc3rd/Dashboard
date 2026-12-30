// Vercel serverless AI endpoint for Cloud Code / DevToolkit.
// Keys live ONLY in Vercel env vars (Brad's): GEMINI_API_KEY (preferred) or
// ANTHROPIC_API_KEY. Never commit keys. Optional model overrides:
// GEMINI_MODEL, ANTHROPIC_MODEL.
// Every question is counted on the server first: FREE_DAILY_LIMIT a day for each
// person or visitor without a paid plan, and ROUTER_TOTAL_DAILY (default 300) for
// everyone together. Without SUPABASE_SERVICE_ROLE_KEY nothing can be counted, so
// answers stay off rather than run up the owner's AI bill.
import { giveBack, personFrom, saveAnswer, storeReady, takeQuestion, visitorKey } from './_lib/store.js';

const FREE_DAILY_LIMIT = 10; // must match src/hooks/useSubscription.js
const MAX_PROMPT = 40000;

export default async function handler(req, res) {
  // GET answers one thing only: is an answer service switched on? No key, no model call.
  if (req.method === 'GET') {
    const provider = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) ? 'gemini' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : null;
    return res.status(200).json({ configured: !!provider && storeReady(), provider });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { prompt, response_json_schema, question, chosen_model } = req.body || {};
  if (!prompt || typeof prompt !== 'string') return res.status(400).json({ error: 'prompt required' });
  if (prompt.length > MAX_PROMPT) return res.status(413).json({ error: 'That is too long. Please shorten it.' });
  const fullPrompt = response_json_schema
    ? `${prompt}\n\nRespond with ONLY valid JSON matching this schema, no markdown fences:\n${JSON.stringify(response_json_schema)}`
    : prompt;

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if ((!geminiKey && !anthropicKey) || !storeReady()) {
    return res.status(503).json({ error: 'Answers are not switched on yet.' });
  }

  let taken;
  try {
    const person = await personFrom(req);
    taken = await takeQuestion({
      person, visitor: visitorKey(req), limit: FREE_DAILY_LIMIT,
      totalLimit: Number(process.env.ROUTER_TOTAL_DAILY) || 300,
      prompt: typeof question === 'string' ? question.slice(0, MAX_PROMPT) : '',
    });
  } catch (error) {
    console.error('invoke-llm limit', error.message);
    return res.status(503).json({ error: 'quota_check_failed', message: 'Could not verify your daily usage. Please try again in a moment.' });
  }
  if (taken.refused === 'person') {
    return res.status(402).json({ error: 'free_limit_reached', message: `You've reached the free limit of ${FREE_DAILY_LIMIT} queries per day. Upgrade to Omega Access for unlimited routing.`, limit: FREE_DAILY_LIMIT, used: taken.used });
  }
  if (taken.refused) return res.status(429).json({ error: 'busy_today', message: 'AI Router has reached its limit for today. Please try again tomorrow.' });

  const started = Date.now();
  const answered = await askModel({ geminiKey, anthropicKey, fullPrompt });
  if (answered.error) {
    await giveBack(taken.id).catch(() => {}); // a failed answer doesn't use up a question
    return res.status(502).json(answered);
  }
  await saveAnswer(taken.id, {
    answer: question ? answered.output : '', chosen_model: String(chosen_model || ''), latency_ms: String(Date.now() - started),
    confidence: chosen_model === 'fast_model' ? '0.75' : '0.9', updated_date: new Date().toISOString(),
  }).catch((error) => console.error('invoke-llm save', error.message));
  return res.status(200).json(answered);
}

async function askModel({ geminiKey, anthropicKey, fullPrompt }) {
  try {
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: fullPrompt }] }] }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return { error: `Gemini error ${r.status}` };
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      if (!text) return { error: 'Gemini returned no text' };
      return { output: text, provider: 'gemini', model };
    }
    const model = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 8192, messages: [{ role: 'user', content: fullPrompt }] }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return { error: `Anthropic error ${r.status}` };
    const text = (data?.content || []).map(c => c.text || '').join('');
    if (!text) return { error: 'Anthropic returned no text' };
    return { output: text, provider: 'anthropic', model };
  } catch {
    return { error: 'AI service unreachable. Please try again later.' };
  }
}
