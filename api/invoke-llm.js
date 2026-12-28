// Vercel serverless AI endpoint for Cloud Code / DevToolkit.
// Keys live ONLY in Vercel env vars (Brad's): GEMINI_API_KEY (preferred) or
// ANTHROPIC_API_KEY. Never commit keys. Optional model overrides:
// GEMINI_MODEL, ANTHROPIC_MODEL.
export default async function handler(req, res) {
  // GET answers one thing only: is an answer service switched on? No key, no model call.
  if (req.method === 'GET') {
    const provider = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) ? 'gemini' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : null;
    return res.status(200).json({ configured: !!provider, provider });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { prompt, response_json_schema } = req.body || {};
  if (!prompt || typeof prompt !== 'string') return res.status(400).json({ error: 'prompt required' });
  const fullPrompt = response_json_schema
    ? `${prompt}\n\nRespond with ONLY valid JSON matching this schema, no markdown fences:\n${JSON.stringify(response_json_schema)}`
    : prompt;

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  try {
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: fullPrompt }] }] }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(502).json({ error: `Gemini error ${r.status}`, detail: data?.error?.message || '' });
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      if (!text) return res.status(502).json({ error: 'Gemini returned no text' });
      return res.status(200).json({ output: text, provider: 'gemini', model });
    }
    if (anthropicKey) {
      const model = process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: 8192, messages: [{ role: 'user', content: fullPrompt }] }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(502).json({ error: `Anthropic error ${r.status}`, detail: data?.error?.message || '' });
      const text = (data?.content || []).map(c => c.text || '').join('');
      if (!text) return res.status(502).json({ error: 'Anthropic returned no text' });
      return res.status(200).json({ output: text, provider: 'anthropic', model });
    }
    return res.status(503).json({
      error: 'AI not configured yet: add GEMINI_API_KEY (or ANTHROPIC_API_KEY) to this Vercel project env vars and redeploy.',
    });
  } catch (e) {
    return res.status(502).json({ error: 'AI service unreachable. Please try again later.' });
  }
}
