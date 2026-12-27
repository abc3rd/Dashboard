// A visitor's last answers, kept on this device only, so the app has something
// useful to come back to without an account.
const STORAGE_KEY = 'air_recent_answers';
const KEEP = 5;

export function readRecentAnswers() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter((a) => a?.prompt && a?.final_answer).slice(0, KEEP) : [];
  } catch {
    return [];
  }
}

// Newest first. Asking the same thing again moves it up instead of repeating it.
export function rememberAnswer({ prompt, final_answer, chosen_model, latency_ms }) {
  const others = readRecentAnswers().filter((a) => a.prompt !== prompt);
  const next = [{ prompt, final_answer, chosen_model, latency_ms }, ...others].slice(0, KEEP);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or turned off: the answer still shows, it just isn't kept.
  }
  return next;
}

export function forgetRecentAnswers() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}
