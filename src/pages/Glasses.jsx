import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Volume2, Keyboard, Receipt } from 'lucide-react';
import { strip } from '@/lib/glasses/strip';
import { chooseRoute, buildPrompt, buildReceipt } from '@/lib/glasses/route';
import { askFreeOnDevice } from '@/lib/freeai';
import { serverHeaders } from '@/api/sovereignClient';

// Phase 1, phone only: talk, the words are stripped, the stripped text is
// routed, the answer is spoken, and a receipt shows what happened.

const TEXT = {
  en: {
    title: 'Ask out loud',
    idle: 'Tap and talk',
    listening: 'Listening… tap to finish',
    thinking: 'Getting your answer…',
    speaking: 'Speaking… tap to stop',
    again: 'Say it again',
    type: 'Type or paste instead',
    question: 'Your question',
    paste: 'Paste a page or long text to strip first (optional)',
    send: 'Ask',
    heard: 'You said',
    cleaned: 'Sent after stripping',
    answer: 'Answer',
    receipt: 'Receipt',
    tokens: 'Tokens (estimated)',
    saved: 'saved',
    route: 'Route',
    fast: 'Fast model',
    smart: 'Smart model',
    chars: 'characters, limit',
    by: 'Answered by',
    took: 'Took',
    noVoice: 'This browser cannot listen. Type your question below.',
    noHear: 'I did not catch that. Tap and try again.',
    micBlocked: 'The microphone is blocked. Allow it for this page, or type your question.',
    notOn: 'No answer came back within the time limit. No answer service is switched on and free on-device AI could not answer in time on this browser. Your question was stripped and routed; receipt below.',
    limit: "Today's free questions are used up. They start again tomorrow.",
    failed: 'No answer came back. Check your connection and try again.',
    past: 'Earlier receipts on this phone',
    clear: 'Clear',
  },
  es: {
    title: 'Pregunta en voz alta',
    idle: 'Toca y habla',
    listening: 'Escuchando… toca para terminar',
    thinking: 'Buscando tu respuesta…',
    speaking: 'Hablando… toca para parar',
    again: 'Repetir',
    type: 'Mejor escribir o pegar',
    question: 'Tu pregunta',
    paste: 'Pega una página o un texto largo para limpiarlo primero (opcional)',
    send: 'Preguntar',
    heard: 'Dijiste',
    cleaned: 'Enviado después de limpiar',
    answer: 'Respuesta',
    receipt: 'Recibo',
    tokens: 'Tokens (estimado)',
    saved: 'ahorrado',
    route: 'Ruta',
    fast: 'Modelo rápido',
    smart: 'Modelo experto',
    chars: 'caracteres, límite',
    by: 'Respondió',
    took: 'Tardó',
    noVoice: 'Este navegador no puede escuchar. Escribe tu pregunta abajo.',
    noHear: 'No te escuché. Toca e inténtalo otra vez.',
    micBlocked: 'El micrófono está bloqueado. Permítelo para esta página o escribe tu pregunta.',
    notOn: 'No llegó respuesta dentro del límite de tiempo. No hay servicio de respuestas encendido y la IA gratis en el dispositivo no pudo responder a tiempo en este navegador. Tu pregunta se limpió y se enrutó; recibo abajo.',
    limit: 'Ya se usaron las preguntas gratis de hoy. Vuelven mañana.',
    failed: 'No llegó respuesta. Revisa tu conexión e inténtalo otra vez.',
    past: 'Recibos anteriores en este teléfono',
    clear: 'Borrar',
  },
};

const STORE = 'glasses.receipts';
const loadReceipts = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } };
const saveReceipts = (rows) => { try { localStorage.setItem(STORE, JSON.stringify(rows.slice(0, 20))); } catch { /* storage unavailable */ } };

export default function Glasses() {
  const [lang, setLang] = useState(() => (typeof navigator !== 'undefined' && /^es/i.test(navigator.language || '') ? 'es' : 'en'));
  const t = TEXT[lang];
  const [phase, setPhase] = useState('idle');
  const [heard, setHeard] = useState('');
  const [cleaned, setCleaned] = useState('');
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [receipts, setReceipts] = useState(loadReceipts);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [pasted, setPasted] = useState('');
  const recognition = useRef(null);
  const finalText = useRef('');
  const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => () => {
    try { recognition.current?.abort(); } catch { /* not running */ }
    if (canSpeak) window.speechSynthesis.cancel();
  }, [canSpeak]);

  const speak = (text) => {
    if (!canSpeak || !text) { setPhase('idle'); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'es' ? 'es-US' : 'en-US';
    u.onend = () => setPhase('idle');
    u.onerror = () => setPhase('idle');
    setPhase('speaking');
    window.speechSynthesis.speak(u);
  };

  const ask = async (spoken, material = '') => {
    const startedAt = Date.now();
    const stripped = strip({ spoken, pasted: material });
    if (!stripped.text) { setNotice(t.noHear); setPhase('idle'); return; }
    const route = chooseRoute(stripped.text);
    setHeard(spoken);
    setCleaned(stripped.text);
    setAnswer('');
    setNotice('');
    setPhase('thinking');
    let out = ''; let model = ''; let provider = ''; let error = '';
    try {
      const r = await fetch('/api/invoke-llm', {
        method: 'POST',
        headers: await serverHeaders(),
        body: JSON.stringify({ prompt: buildPrompt({ question: stripped.question, material: stripped.material, lang }) }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.output) { out = String(data.output).trim(); model = data.model || ''; provider = data.provider || ''; }
      else if (r.status === 503) {
        // No server key: free on-device AI, nothing leaves the phone.
        const free = await askFreeOnDevice(buildPrompt({ question: stripped.question, material: stripped.material, lang }));
        if (free) { out = free.output; model = free.model; provider = free.provider; }
        else error = t.notOn;
      }
      else error = [402, 429].includes(r.status) ? t.limit : t.failed;
    } catch {
      error = t.failed;
    }
    const row = buildReceipt({ heard: spoken + material, stripped, route, answer: out, model, provider, startedAt, finishedAt: Date.now(), error });
    setReceipt(row);
    setReceipts((prev) => { const next = [row, ...prev].slice(0, 20); saveReceipts(next); return next; });
    if (error) { setNotice(error); setPhase('idle'); return; }
    setAnswer(out);
    speak(out);
  };

  const listen = () => {
    if (!SR) { setTyping(true); setNotice(t.noVoice); return; }
    if (canSpeak) window.speechSynthesis.cancel();
    finalText.current = '';
    setNotice('');
    const rec = new SR();
    rec.lang = lang === 'es' ? 'es-US' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i += 1) text += e.results[i][0].transcript;
      finalText.current = text;
      setHeard(text);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { setTyping(true); setNotice(t.micBlocked); }
    };
    rec.onend = () => {
      recognition.current = null;
      const text = finalText.current.trim();
      if (text) ask(text);
      else { setPhase('idle'); setNotice((n) => n || t.noHear); }
    };
    recognition.current = rec;
    setHeard('');
    setPhase('listening');
    try { rec.start(); } catch { setPhase('idle'); }
  };

  const onMainButton = () => {
    if (phase === 'listening') { try { recognition.current?.stop(); } catch { /* already stopped */ } return; }
    if (phase === 'speaking') { if (canSpeak) window.speechSynthesis.cancel(); setPhase('idle'); return; }
    if (phase === 'thinking') return;
    listen();
  };

  const submitTyped = (e) => {
    e.preventDefault();
    if (!typed.trim() && !pasted.trim()) return;
    ask(typed, pasted);
  };

  const routeLabel = (m) => (m === 'fast_model' ? t.fast : t.smart);
  const busy = phase === 'thinking';

  return (
    <div className="mx-auto my-4 flex min-h-[70vh] max-w-md flex-col items-center gap-5 rounded-2xl bg-slate-950 px-4 py-6 text-slate-100 shadow-lg">
      <div className="flex w-full items-center justify-between">
        <h1 className="text-xl font-semibold">{t.title}</h1>
        <div className="flex overflow-hidden rounded-full border border-slate-600 text-sm">
          {['en', 'es'].map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
              className={`px-3 py-1 ${lang === l ? 'bg-[#ea00ea] text-white' : 'text-slate-300'}`}>
              {l === 'en' ? 'English' : 'Español'}
            </button>
          ))}
        </div>
      </div>

      <button type="button" onClick={onMainButton} disabled={busy} aria-label={t[phase] || t.idle}
        className={`flex h-44 w-44 items-center justify-center rounded-full border-4 transition ${
          phase === 'listening' ? 'animate-pulse border-[#ea00ea] bg-[#ea00ea]/30'
            : phase === 'speaking' ? 'border-[#c3c3c3] bg-slate-700'
              : busy ? 'border-slate-600 bg-slate-800 opacity-70' : 'border-[#ea00ea] bg-slate-900'}`}>
        {phase === 'listening' ? <Square className="h-16 w-16" /> : phase === 'speaking' ? <Volume2 className="h-16 w-16" /> : <Mic className="h-16 w-16" />}
      </button>
      <p className="text-center text-lg" aria-live="polite">{t[phase] || t.idle}</p>

      {notice && <p role="alert" className="w-full rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">{notice}</p>}

      {heard && (
        <div className="w-full rounded-lg bg-slate-800/70 p-3 text-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">{t.heard}</p>
          <p>{heard}</p>
          {cleaned && cleaned !== heard && (<>
            <p className="mt-2 text-xs uppercase tracking-wide text-slate-400">{t.cleaned}</p>
            <p className="whitespace-pre-wrap text-slate-200">{cleaned.length > 400 ? `${cleaned.slice(0, 400)}…` : cleaned}</p>
          </>)}
        </div>
      )}

      {answer && (
        <div className="w-full rounded-lg border border-[#ea00ea]/50 bg-slate-900 p-3">
          <p className="text-xs uppercase tracking-wide text-slate-400">{t.answer}</p>
          <p className="text-lg leading-snug">{answer}</p>
          {canSpeak && phase !== 'speaking' && (
            <button type="button" onClick={() => speak(answer)} className="mt-2 inline-flex items-center gap-1 text-sm text-[#ea00ea] underline">
              <Volume2 className="h-4 w-4" /> {t.again}
            </button>
          )}
        </div>
      )}

      {receipt && (
        <div className="w-full rounded-lg bg-slate-800/70 p-3 text-sm">
          <p className="mb-1 flex items-center gap-1 text-xs uppercase tracking-wide text-slate-400"><Receipt className="h-3.5 w-3.5" /> {t.receipt}</p>
          <p>{t.tokens}: {receipt.tokens_before_est} → {receipt.tokens_after_est} ({receipt.saved_pct}% {t.saved})</p>
          <p>{t.route}: {routeLabel(receipt.route)} ({receipt.route_reason.replace('characters, limit', t.chars)})</p>
          {receipt.answered_by && <p>{t.by}: {receipt.answered_by}</p>}
          <p>{t.took}: {(receipt.took_ms / 1000).toFixed(1)} s</p>
        </div>
      )}

      <button type="button" onClick={() => setTyping((v) => !v)} className="inline-flex items-center gap-1 text-sm text-slate-300 underline">
        <Keyboard className="h-4 w-4" /> {t.type}
      </button>
      {typing && (
        <form onSubmit={submitTyped} className="flex w-full flex-col gap-2">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.question}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-base" />
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={t.paste} rows={4}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="rounded-lg bg-[#ea00ea] px-4 py-2 font-semibold text-white disabled:opacity-60">{t.send}</button>
        </form>
      )}

      {receipts.length > 1 && (
        <details className="w-full text-sm text-slate-300">
          <summary className="cursor-pointer">{t.past} ({receipts.length})</summary>
          <ul className="mt-2 space-y-1">
            {receipts.map((r) => (
              <li key={r.at} className="rounded bg-slate-800/60 px-2 py-1">
                {new Date(r.at).toLocaleString()} · {routeLabel(r.route)} · {r.tokens_before_est} → {r.tokens_after_est} · {(r.took_ms / 1000).toFixed(1)} s{r.ok ? '' : ' · ✕'}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => { setReceipts([]); saveReceipts([]); setReceipt(null); }} className="mt-2 underline">{t.clear}</button>
        </details>
      )}
    </div>
  );
}
