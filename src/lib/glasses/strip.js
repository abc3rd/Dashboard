// Strip before route: clean what was heard or pasted, and count what was saved.
// Token counts are estimates (about 4 characters per token), labelled as such.

const WAKE = /^\s*(?:hey|ok|okay|oye|hola)\s+(?:glytch|glitch|router)[\s,.:!]*/i;
const FILLERS = /(?<![\p{L}\p{N}])(?:um+|uh+|er+m*|ah+|hmm+|you know|i mean|este+|eh+|o sea)(?![\p{L}\p{N}])[,]?/giu;
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

export function estimateTokens(text) {
  const t = String(text || '');
  return t ? Math.ceil(t.length / 4) : 0;
}

export function looksLikeMarkup(text) {
  return /<\/?[a-z][^>]*>/i.test(String(text || ''));
}

// Spoken words: drop the wake phrase, filler sounds and stutters ("the the").
export function stripSpoken(text) {
  let t = String(text || '').replace(WAKE, '').replace(FILLERS, ' ');
  t = t.replace(/(?<![\p{L}\p{N}])([\p{L}\p{N}']+)(?:\s+\1)+(?![\p{L}\p{N}])/giu, '$1');
  t = t.replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim();
  return t.replace(/^[,.\s]+/, '');
}

// Pasted page or text: drop scripts, styles, tags, repeated lines and extra space.
export function stripPasted(text) {
  let t = String(text || '');
  if (looksLikeMarkup(t)) {
    t = t.replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
  }
  t = t.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m]);
  const seen = new Set();
  const lines = [];
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.replace(/[ \t\u00a0]+/g, ' ').trim();
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
  }
  return lines.join('\n');
}

// One call for the app: returns the cleaned text and the saving.
export function strip({ spoken = '', pasted = '' } = {}) {
  const question = stripSpoken(spoken);
  const material = pasted ? stripPasted(pasted) : '';
  const before = estimateTokens(spoken) + estimateTokens(pasted);
  const text = material ? `${question}\n\n${material}`.trim() : question;
  const after = estimateTokens(text);
  const saved = Math.max(0, before - after);
  return { text, question, material, before, after, saved, savedPct: before ? Math.round((saved / before) * 100) : 0 };
}
