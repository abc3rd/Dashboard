import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie } from 'lucide-react';
import { Button } from '@/components/ui/button';

const STORAGE_KEY = 'dd_cookie_consent';
const CATEGORIES = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];

// Push a Consent Mode v2 command. Uses the real gtag if a tag loaded, otherwise
// pushes to dataLayer so a later-loaded tag still picks up the consent signal.
function consent(command, values) {
  window.dataLayer = window.dataLayer || [];
  (window.gtag || function () { window.dataLayer.push(arguments); })('consent', command, values);
}

const ALL_DENIED = Object.fromEntries(CATEGORIES.map((k) => [k, 'denied']));

function readChoice() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

function writeChoice(value) {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* ignore */ }
}

// Reopen the banner from the footer "Cookie Settings" link.
export function openCookieSettings() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event('dd-open-cookie-settings'));
}

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    consent('default', { ...ALL_DENIED, wait_for_update: 500 });
    const saved = readChoice();
    if (saved === 'granted') {
      consent('update', Object.fromEntries(CATEGORIES.map((k) => [k, 'granted'])));
    } else if (saved === 'denied') {
      consent('update', ALL_DENIED);
    }
    // With no choice saved, everything optional stays off and nobody is asked on
    // the way to their first question. "Cookie Settings" in the footer opens this.
    const handler = () => {
      setVisible(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('dd-open-cookie-settings', handler);
    return () => window.removeEventListener('dd-open-cookie-settings', handler);
  }, []);

  const decide = (value) => {
    writeChoice(value);
    setVisible(false);
    consent('update', Object.fromEntries(CATEGORIES.map((k) => [k, value === 'granted' ? 'granted' : 'denied'])));
  };

  if (!visible) return null;

  // Sits at the top of the page instead of floating over it, so it never hides
  // the question box or the bottom tabs on a phone.
  return (
    <div
      className="border-b border-border bg-card"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      role="region"
      aria-label="Cookie choices"
    >
      <div className="mx-auto max-w-5xl px-4 py-2 flex items-center gap-3">
        <Cookie className="hidden sm:block w-5 h-5 text-brand shrink-0" aria-hidden="true" />
        <p className="flex-1 text-xs sm:text-sm text-muted-foreground">
          We store what keeps you signed in. OK to also measure how the app is used?{' '}
          <Link to="/PrivacyPolicy" className="text-brand hover:underline">Privacy Policy</Link>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" className="min-h-[40px]" onClick={() => decide('denied')}>
            Decline
          </Button>
          <Button size="sm" className="min-h-[40px] bg-brand hover:bg-brand-dark" onClick={() => decide('granted')}>
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}
