// The same fixed rule the AI Router shows on its Ask screen: text under 100
// characters goes to the fast model, anything longer to the smart model.
// The rule is applied to the stripped text, never the raw words.
export const ROUTE_THRESHOLD = 100;

export function chooseRoute(strippedText, threshold = ROUTE_THRESHOLD) {
  const length = String(strippedText || '').length;
  const model = length < threshold ? 'fast_model' : 'smart_model';
  return { model, length, threshold, reason: length < threshold ? 'short' : 'long' };
}

// Spoken answers need to be short and free of symbols a voice would read out.
export function buildPrompt({ question, material, lang = 'en' }) {
  const rule = lang === 'es'
    ? 'Responde en español, en dos o tres oraciones cortas para leer en voz alta. Sin listas, sin símbolos, sin enlaces.'
    : 'Answer in two or three short sentences meant to be read aloud. No lists, no symbols, no links.';
  const body = material ? `${question || (lang === 'es' ? 'Resume esto.' : 'Summarize this.')}\n\nText:\n${material}` : question;
  return `${rule}\n\n${body}`;
}

export function buildReceipt({ heard, stripped, route, answer, model, provider, startedAt, finishedAt, error }) {
  return {
    at: new Date(finishedAt || Date.now()).toISOString(),
    heard_chars: String(heard || '').length,
    tokens_before_est: stripped.before,
    tokens_after_est: stripped.after,
    tokens_saved_est: stripped.saved,
    saved_pct: stripped.savedPct,
    route: route.model,
    route_reason: `${route.length} characters, limit ${route.threshold}`,
    answered_by: model ? `${provider ? provider + ' ' : ''}${model}` : '',
    answer_chars: String(answer || '').length,
    took_ms: Math.max(0, (finishedAt || Date.now()) - startedAt),
    ok: !error,
    error: error || '',
  };
}
