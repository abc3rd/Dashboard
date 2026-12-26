// When a new version goes live while the app is open, the open copy still asks
// for the old version's files, which are gone. Load the new version instead of
// showing a blank page, at most once a minute so a real outage can't loop.
const KEY = 'ai_router_reloaded_at';
const MINUTE = 60 * 1000;

export function reloadWhenVersionIsStale() {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const last = Number(sessionStorage.getItem(KEY) || 0);
      if (Date.now() - last < MINUTE) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // No storage to count with: let the error page show.
    }
    event.preventDefault();
    window.location.reload();
  });
}
