// Receipt maths for the "Try it" page. Pure functions, no network, so the
// numbers can be checked on their own (see receipt.test.js).
//
// Two honest sources for token counts:
//  - "counted": the Strip service counted them with a standard tokenizer.
//  - "estimated": no service; characters divided by four.
// Dollar figures are always MODELED (tokens x a published input rate). Nothing
// here is a bill. Proven savings stay $0 until real per-token billing exists.

export const STRIP_API = 'https://glytch-stripper-api.vercel.app';

export const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

export function countsFromStripApi(account) {
  if (!account || !Number.isFinite(account.rawTokens) || !Number.isFinite(account.strippedTokens)) return null;
  const rate = account.rateCard && Number.isFinite(account.rateCard.inputPerM) ? account.rateCard : null;
  return {
    raw: account.rawTokens,
    stripped: account.strippedTokens,
    basis: 'counted',
    tokenizer: account.encoding || '',
    ratePerM: rate ? rate.inputPerM : null,
    rateLabel: rate ? rate.label || '' : '',
    rateAsOf: rate ? rate.asOf || '' : '',
  };
}

export function countsFromText(rawText, strippedText) {
  return {
    raw: estimateTokens(rawText),
    stripped: estimateTokens(strippedText),
    basis: 'estimated',
    tokenizer: '',
    ratePerM: null,
    rateLabel: '',
    rateAsOf: '',
  };
}

const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;

export function buildTryReceipt({ counts, route, answeredBy = '', tookMs = 0, sample = false }) {
  const raw = Math.max(0, counts.raw);
  const stripped = Math.max(0, Math.min(counts.stripped, raw));
  const fewer = raw - stripped;
  const fewerPct = raw > 0 ? round((fewer / raw) * 100, 1) : 0;
  const cost = (tokens) => (counts.ratePerM == null ? null : round((tokens / 1e6) * counts.ratePerM, 8));
  return {
    sample,
    raw,
    stripped,
    fewer,
    fewerPct,
    basis: counts.basis,
    tokenizer: counts.tokenizer,
    ratePerM: counts.ratePerM,
    rateLabel: counts.rateLabel,
    rateAsOf: counts.rateAsOf,
    modeledRawUsd: cost(raw),
    modeledStrippedUsd: cost(stripped),
    modeledSavedUsd: cost(fewer),
    provenSavedUsd: 0,
    route: route.model,
    routeLength: route.length,
    routeLimit: route.threshold,
    answeredBy,
    tookMs: Math.max(0, tookMs),
  };
}

// Small amounts need more digits than a normal price, or they all read "$0.00".
export function formatUsd(amount) {
  if (amount == null) return '';
  if (amount === 0) return '$0';
  if (amount >= 1) return `$${amount.toFixed(2)}`;
  const digits = Math.min(8, Math.max(2, 2 - Math.floor(Math.log10(amount))));
  return `$${amount.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '')}`;
}

export function receiptText(r, lang = 'en', link = '') {
  const es = lang === 'es';
  const n = (x) => x.toLocaleString(es ? 'es-US' : 'en-US');
  const basis = r.basis === 'counted' ? (es ? 'contados' : 'counted') : (es ? 'estimados' : 'estimated');
  const routeName = r.route === 'fast_model' ? (es ? 'modelo rápido' : 'fast model') : (es ? 'modelo experto' : 'smart model');
  const lines = [
    es ? 'Recibo de AI Router' : 'AI Router receipt',
    es
      ? `Limpiar primero: ${n(r.raw)} → ${n(r.stripped)} tokens (${r.fewerPct}% menos, ${basis}).`
      : `Strip first: ${n(r.raw)} → ${n(r.stripped)} tokens (${r.fewerPct}% fewer, ${basis}).`,
    es ? `Ruta: ${routeName}.` : `Route: ${routeName}.`,
  ];
  if (r.modeledSavedUsd != null) {
    lines.push(es
      ? `Costo modelado a $${r.ratePerM} por millón de tokens de entrada: ${formatUsd(r.modeledRawUsd)} → ${formatUsd(r.modeledStrippedUsd)}.`
      : `Modeled cost at $${r.ratePerM} per million input tokens: ${formatUsd(r.modeledRawUsd)} → ${formatUsd(r.modeledStrippedUsd)}.`);
  }
  lines.push(es
    ? 'Ahorro comprobado: $0. Los dólares son modelados hasta que haya facturación real por token.'
    : 'Proven savings: $0. Dollars are modeled until there is real per-token billing.');
  if (r.sample) lines.push(es ? 'Hecho con la página de muestra.' : 'Made with the sample page.');
  if (link) lines.push(link);
  return lines.join('\n');
}
