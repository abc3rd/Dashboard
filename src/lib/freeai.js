// Free on-device AI fallback: no key, no server cost, nothing leaves the phone.
// Order: 1) Chrome built-in AI (Gemini Nano) when the browser offers it.
//        2) WebLLM small open model in the browser (WebGPU), downloaded once
//           and cached by the browser. Honest limits: first use downloads the
//           model (hundreds of MB), answers are small-model quality, and many
//           phones/browsers cannot run it at all. Returns null then, and the
//           caller shows the honest "not switched on" notice.

let enginePromise = null;

async function chromeBuiltIn(prompt) {
  const LM = (typeof window !== 'undefined' && (window.LanguageModel || window.ai?.languageModel)) || null;
  if (!LM) return null;
  try {
    const availability = LM.availability ? await LM.availability() : 'available';
    if (availability === 'unavailable' || availability === 'no') return null;
    const session = await LM.create();
    const out = await session.prompt(prompt);
    try { session.destroy?.(); } catch { /* already closed */ }
    const text = String(out || '').trim();
    return text ? { output: text, provider: 'on-device free', model: 'Chrome built-in AI' } : null;
  } catch {
    return null;
  }
}

async function webLlm(prompt, onProgress) {
  if (typeof navigator === 'undefined' || !navigator.gpu) return null;
  try {
    if (!enginePromise) {
      enginePromise = (async () => {
        const webllm = await import(/* @vite-ignore */ 'https://esm.run/@mlc-ai/web-llm@0.2.79');
        return webllm.CreateMLCEngine('Qwen2.5-0.5B-Instruct-q4f16_1-MLC', {
          initProgressCallback: (p) => { try { onProgress?.(p?.text || ''); } catch { /* ignore */ } },
        });
      })();
    }
    const engine = await enginePromise;
    const reply = await engine.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 512,
    });
    const text = String(reply?.choices?.[0]?.message?.content || '').trim();
    return text ? { output: text, provider: 'on-device free', model: 'Qwen2.5-0.5B (WebLLM)' } : null;
  } catch {
    enginePromise = null;
    return null;
  }
}

export async function askFreeOnDevice(prompt, onProgress) {
  return (await chromeBuiltIn(prompt)) || (await webLlm(prompt, onProgress));
}
