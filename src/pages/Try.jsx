import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Share2, Receipt, ArrowRight, Check } from 'lucide-react';
import { stripPasted, looksLikeMarkup } from '@/lib/glasses/strip';
import { chooseRoute, buildPrompt } from '@/lib/glasses/route';
import { STRIP_API, countsFromStripApi, countsFromText, buildTryReceipt, formatUsd, receiptText } from '@/lib/tryit/receipt';
import { SAMPLE_HTML, SAMPLE_URL, SAMPLE_QUESTION } from '@/lib/tryit/sample';
import { askFreeOnDevice } from '@/lib/freeai';
import { serverHeaders } from '@/api/sovereignClient';

// First-open flow: one tap strips a sample page, routes the question and shows
// a receipt that can be shared. Then the same thing with the visitor's own
// link or text. Strip first, route second, the receipt shows what happened.

const TEXT = {
  en: {
    title: 'Try it in 30 seconds',
    lead: 'AI charges by how much it has to read. Web pages are mostly menus, ads and code. We strip that out first, then send what is left to the right AI.',
    sample: 'Try it with a sample page',
    sampleNote: 'Uses a made-up shop page. Nothing of yours is sent.',
    working: 'Stripping the page…',
    asking: 'Routing your question…',
    stepStrip: '1. Strip',
    stepRoute: '2. Route',
    stepReceipt: '3. Receipt',
    raw: 'Page as sent by the website',
    stripped: 'After stripping',
    tokens: 'tokens',
    fewer: 'fewer',
    counted: 'Counted with a standard tokenizer. Your AI may count a little differently.',
    estimated: 'Estimated (characters divided by four). The Strip service could not be reached.',
    onDevice: 'Counted on this device as an estimate (characters divided by four).',
    alreadyClean: 'This was already plain text, so there was nothing to strip. Stripping pays off on web pages: try the sample or paste a link.',
    before: 'Before stripping',
    kept: 'What was kept',
    question: 'Question',
    route: 'Sent to',
    fast: 'Fast model',
    smart: 'Smart model',
    routeWhy: (n, limit) => `The stripped text is ${n.toLocaleString()} characters. Under ${limit} goes to the fast model, anything longer to the smart model.`,
    answer: 'Answer',
    notOn: 'No answer came back within the time limit: no answer service is switched on and free on-device AI could not answer in time on this browser. The strip, the route and the receipt above are real.',
    limit: "Today's free questions are used up. They start again tomorrow.",
    failed: 'No answer came back. Check your connection and try again.',
    modeled: 'Modeled cost',
    modeledNote: (rate, label, asOf) => `Modeled at $${rate} per million input tokens${label ? ` (${label}` : ''}${asOf ? `, rate as of ${asOf})` : label ? ')' : ''}. This is arithmetic, not a bill.`,
    proven: 'Proven savings',
    provenNote: '$0 until there is real per-token billing.',
    share: 'Share this receipt',
    copied: 'Copied. Paste it anywhere.',
    yours: 'Now try your own',
    link: 'Paste a link',
    or: 'or paste text',
    ask: 'What do you want to know about it?',
    go: 'Strip, route, show receipt',
    need: 'Paste a link or some text first.',
    badLink: 'That link could not be read. Paste the page text instead.',
    privacy: 'Links and pasted web pages are cleaned by the Omega Strip service. Plain text is cleaned on this device.',
    home: 'Ask a question the normal way',
  },
  es: {
    title: 'Pruébalo en 30 segundos',
    lead: 'La IA cobra por lo que tiene que leer. Las páginas web son casi todo menús, anuncios y código. Primero quitamos eso y luego mandamos lo que queda a la IA correcta.',
    sample: 'Pruébalo con una página de muestra',
    sampleNote: 'Usa una página de tienda inventada. No se envía nada tuyo.',
    working: 'Limpiando la página…',
    asking: 'Enrutando tu pregunta…',
    stepStrip: '1. Limpiar',
    stepRoute: '2. Enrutar',
    stepReceipt: '3. Recibo',
    raw: 'La página como la manda el sitio',
    stripped: 'Después de limpiar',
    tokens: 'tokens',
    fewer: 'menos',
    counted: 'Contados con un tokenizador estándar. Tu IA puede contar un poco distinto.',
    estimated: 'Estimado (caracteres entre cuatro). No se pudo alcanzar el servicio de limpieza.',
    onDevice: 'Contado en este dispositivo como estimado (caracteres entre cuatro).',
    alreadyClean: 'Esto ya era texto simple, así que no había nada que limpiar. Limpiar rinde en páginas web: prueba la muestra o pega un enlace.',
    before: 'Antes de limpiar',
    kept: 'Lo que se conservó',
    question: 'Pregunta',
    route: 'Enviado a',
    fast: 'Modelo rápido',
    smart: 'Modelo experto',
    routeWhy: (n, limit) => `El texto limpio tiene ${n.toLocaleString()} caracteres. Menos de ${limit} va al modelo rápido; lo demás, al modelo experto.`,
    answer: 'Respuesta',
    notOn: 'No llegó respuesta dentro del límite de tiempo: no hay servicio de respuestas encendido y la IA gratis en el dispositivo no pudo responder a tiempo en este navegador. La limpieza, la ruta y el recibo de arriba son reales.',
    limit: 'Ya se usaron las preguntas gratis de hoy. Vuelven mañana.',
    failed: 'No llegó respuesta. Revisa tu conexión e inténtalo otra vez.',
    modeled: 'Costo modelado',
    modeledNote: (rate, label, asOf) => `Modelado a $${rate} por millón de tokens de entrada${label ? ` (${label}` : ''}${asOf ? `, tarifa al ${asOf})` : label ? ')' : ''}. Es aritmética, no una factura.`,
    proven: 'Ahorro comprobado',
    provenNote: '$0 hasta que haya facturación real por token.',
    share: 'Compartir este recibo',
    copied: 'Copiado. Pégalo donde quieras.',
    yours: 'Ahora prueba con lo tuyo',
    link: 'Pega un enlace',
    or: 'o pega texto',
    ask: '¿Qué quieres saber?',
    go: 'Limpiar, enrutar, ver recibo',
    need: 'Primero pega un enlace o un texto.',
    badLink: 'No se pudo leer ese enlace. Pega el texto de la página.',
    privacy: 'Los enlaces y las páginas web pegadas se limpian en el servicio Omega Strip. El texto simple se limpia en este dispositivo.',
    home: 'Preguntar de la forma normal',
  },
};

async function stripWithService(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const r = await fetch(`${STRIP_API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!r.ok) return null;
    const data = await r.json();
    const counts = countsFromStripApi(data.account);
    if (!counts || !data.markdown) return null;
    return { markdown: String(data.markdown), counts };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const isLink = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim());

export default function Try() {
  const [lang, setLang] = useState(() => (typeof navigator !== 'undefined' && /^es/i.test(navigator.language || '') ? 'es' : 'en'));
  const t = TEXT[lang];
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');
  const [pasted, setPasted] = useState('');
  const [question, setQuestion] = useState('');

  const run = async ({ url = '', raw = '', ask = '', sample = false }) => {
    const startedAt = Date.now();
    setNotice(''); setCopied(false); setResult(null); setBusy('strip');
    const isPage = !!url || looksLikeMarkup(raw);
    let cleaned = null;
    let source = 'service';
    if (url) cleaned = await stripWithService('/v1/clean-url', { url });
    else if (isPage) cleaned = await stripWithService('/v1/clean-raw', sample ? { html: raw, url: SAMPLE_URL } : { html: raw });
    if (!cleaned) {
      if (url) { setBusy(''); setNotice(t.badLink); return; }
      const local = stripPasted(raw);
      cleaned = { markdown: local, counts: countsFromText(raw, local) };
      source = isPage ? 'fallback' : 'device';
    }
    const routed = chooseRoute(`${ask}\n${cleaned.markdown}`.trim());
    setBusy('ask');
    let answer = ''; let answeredBy = ''; let answerNotice = '';
    // Ask first whether answers are switched on, so nothing is sent when they are not.
    let answersOn = true;
    try {
      const s = await fetch('/api/invoke-llm', { signal: AbortSignal.timeout(5000) });
      if (s.ok) answersOn = (await s.json()).configured !== false;
    } catch { /* status unknown: try the question anyway */ }
    if (!answersOn) {
      // No server key: free on-device AI, nothing leaves the device.
      const free = await askFreeOnDevice(buildPrompt({ question: ask, material: cleaned.markdown, lang }));
      if (free) { answer = free.output; answeredBy = `${free.provider} ${free.model}`; }
      else answerNotice = 'notOn';
    }
    else try {
      const r = await fetch('/api/invoke-llm', {
        method: 'POST',
        headers: await serverHeaders(),
        body: JSON.stringify({ prompt: buildPrompt({ question: ask, material: cleaned.markdown, lang }) }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.output) { answer = String(data.output).trim(); answeredBy = [data.provider, data.model].filter(Boolean).join(' '); }
      else answerNotice = r.status === 503 ? 'notOn' : [402, 429].includes(r.status) ? 'limit' : 'failed';
    } catch {
      answerNotice = 'failed';
    }
    const receipt = buildTryReceipt({ counts: cleaned.counts, route: routed, answeredBy, tookMs: Date.now() - startedAt, sample });
    setResult({ receipt, kept: cleaned.markdown, ask, answer, answerNotice, source });
    setBusy('');
  };

  const share = async () => {
    if (!result) return;
    const text = receiptText(result.receipt, lang, `${window.location.origin}/Try`);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch { /* closed the share sheet, or sharing is not allowed here */ }
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setNotice(text); }
  };

  const runOwn = () => {
    const url = isLink(link) ? link.trim() : '';
    if (!url && !pasted.trim()) { setNotice(t.need); return; }
    run({ url, raw: url ? '' : pasted, ask: question.trim() });
  };

  const r = result?.receipt;
  const box = 'w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60';

  return (
    <div className="mx-auto my-4 flex max-w-xl flex-col gap-5 rounded-2xl bg-slate-950 px-4 py-6 text-slate-100 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <button type="button" onClick={() => { setLang(lang === 'en' ? 'es' : 'en'); setCopied(false); setNotice(''); }} className="rounded-full border border-slate-600 px-3 py-1 text-sm text-slate-200">
          {lang === 'en' ? 'Español' : 'English'}
        </button>
      </div>
      <p className="text-slate-300">{t.lead}</p>

      <button
        type="button"
        disabled={!!busy}
        onClick={() => run({ raw: SAMPLE_HTML, ask: SAMPLE_QUESTION[lang], sample: true })}
        className="flex items-center justify-center gap-2 rounded-2xl bg-fuchsia-500 px-5 py-4 text-lg font-semibold text-white disabled:opacity-60"
      >
        <Play className="h-5 w-5" /> {busy === 'strip' ? t.working : busy === 'ask' ? t.asking : t.sample}
      </button>
      <p className="-mt-3 text-center text-sm text-slate-400">{t.sampleNote}</p>

      {notice && <p role="alert" className="whitespace-pre-wrap rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">{notice}</p>}

      {r && (
        <div className="flex flex-col gap-4" aria-live="polite">
          <section className="rounded-xl border border-slate-700 p-4">
            <h2 className="mb-3 font-semibold text-fuchsia-300">{t.stepStrip}</h2>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-slate-900 p-3">
                <div className="text-2xl font-bold">{r.raw.toLocaleString()}</div>
                <div className="text-xs text-slate-400">{t.tokens} · {result.source === 'device' ? t.before : t.raw}</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-3">
                <div className="text-2xl font-bold text-emerald-300">{r.stripped.toLocaleString()}</div>
                <div className="text-xs text-slate-400">{t.tokens} · {t.stripped}</div>
              </div>
            </div>
            <p className="mt-3 text-center text-3xl font-extrabold text-emerald-300">{r.fewerPct}% {t.fewer}</p>
            <p className="mt-1 text-center text-xs text-slate-400">{r.basis === 'counted' ? t.counted : result.source === 'device' ? t.onDevice : t.estimated}</p>
            {result.source === 'device' && r.fewer === 0 && <p className="mt-2 rounded-lg bg-slate-900 p-3 text-sm text-slate-200">{t.alreadyClean}</p>}
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-slate-300">{t.kept}</summary>
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 text-xs text-slate-200">{result.kept}</pre>
            </details>
          </section>

          <section className="rounded-xl border border-slate-700 p-4">
            <h2 className="mb-2 font-semibold text-fuchsia-300">{t.stepRoute}</h2>
            {result.ask && <p className="text-sm text-slate-300"><span className="text-slate-400">{t.question}:</span> {result.ask}</p>}
            <p className="mt-1 flex items-center gap-2 text-lg font-semibold"><ArrowRight className="h-4 w-4" /> {t.route}: {r.route === 'fast_model' ? t.fast : t.smart}</p>
            <p className="mt-1 text-xs text-slate-400">{t.routeWhy(r.routeLength, r.routeLimit)}</p>
            {result.answer && (
              <div className="mt-3 rounded-lg bg-slate-900 p-3">
                <div className="text-xs text-slate-400">{t.answer}{r.answeredBy ? ` · ${r.answeredBy}` : ''}</div>
                <p className="mt-1 whitespace-pre-wrap">{result.answer}</p>
              </div>
            )}
            {result.answerNotice && <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">{t[result.answerNotice]}</p>}
          </section>

          <section className="rounded-xl border border-slate-700 p-4">
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-fuchsia-300"><Receipt className="h-4 w-4" /> {t.stepReceipt}</h2>
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-400">{result.source === 'device' ? t.before : t.raw}</dt><dd className="text-right">{r.raw.toLocaleString()} {t.tokens}</dd>
              <dt className="text-slate-400">{t.stripped}</dt><dd className="text-right">{r.stripped.toLocaleString()} {t.tokens} ({r.fewerPct}% {t.fewer})</dd>
              {r.modeledSavedUsd != null && (<><dt className="text-slate-400">{t.modeled}</dt><dd className="text-right">{formatUsd(r.modeledRawUsd)} → {formatUsd(r.modeledStrippedUsd)}</dd></>)}
              <dt className="text-slate-400">{t.proven}</dt><dd className="text-right">$0</dd>
            </dl>
            {r.modeledSavedUsd != null && <p className="mt-2 text-xs text-slate-400">{t.modeledNote(r.ratePerM, r.rateLabel, r.rateAsOf)}</p>}
            <p className="text-xs text-slate-400">{t.proven}: {t.provenNote}</p>
            <button type="button" onClick={share} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-fuchsia-400 px-4 py-3 font-semibold text-fuchsia-200">
              {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />} {copied ? t.copied : t.share}
            </button>
          </section>
        </div>
      )}

      <section className="rounded-xl border border-slate-700 p-4">
        <h2 className="mb-3 font-semibold">{t.yours}</h2>
        <label className="block text-sm text-slate-300">{t.link}
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className={`${box} mt-1`} />
        </label>
        <label className="mt-3 block text-sm text-slate-300">{t.or}
          <textarea rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} className={`${box} mt-1`} />
        </label>
        <label className="mt-3 block text-sm text-slate-300">{t.ask}
          <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} className={`${box} mt-1`} />
        </label>
        <button type="button" disabled={!!busy} onClick={runOwn} className="mt-3 w-full rounded-xl bg-slate-100 px-4 py-3 font-semibold text-slate-900 disabled:opacity-60">{t.go}</button>
        <p className="mt-2 text-xs text-slate-400">{t.privacy}</p>
      </section>

      <Link to="/Home" className="text-center text-sm text-slate-300 underline">{t.home}</Link>
    </div>
  );
}
