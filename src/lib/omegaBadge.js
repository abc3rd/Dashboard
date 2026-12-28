import { isAndroidTWA } from '@/lib/platform';

// The Omega UI QR badge is for scanning off a computer screen. On a phone it
// can't be scanned and covers the answer, so it only loads on wide screens.
export function showOmegaBadge() {
  if (isAndroidTWA() || !window.matchMedia('(min-width: 768px)').matches) return;
  const script = document.createElement('script');
  script.src = 'https://omegaui.com/badge/omega-badge.js';
  script.dataset.placement = 'dd';
  script.dataset.bottom = '84';
  script.defer = true;
  document.body.appendChild(script);
}
