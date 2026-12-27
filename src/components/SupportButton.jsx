import { LifeBuoy } from 'lucide-react';
import { cn } from '@/lib/utils';

const SUPPORT_URL = 'https://omegaui.com/support';

// Omega UI support button: always magenta, on every screen. Opens the Omega
// support desk, where a message becomes a ticket.
export default function SupportButton({ compact = false, className }) {
  return (
    <a
      href={SUPPORT_URL}
      aria-label="Get support from Omega UI"
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-full bg-[#ea00ea] font-semibold text-white hover:bg-[#c800c8] transition-colors',
        compact ? 'px-3 h-9 text-xs' : 'px-4 min-h-[40px] text-sm',
        className
      )}
    >
      <LifeBuoy className="w-4 h-4" aria-hidden="true" />
      Support
    </a>
  );
}
