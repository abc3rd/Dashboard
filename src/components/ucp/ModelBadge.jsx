import { Zap, AlignLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { answerStyleLabel } from '@/lib/answerStyle';

const SIZES = {
  small: { box: 'px-2 py-1 text-xs gap-1', icon: 'w-3 h-3' },
  default: { box: 'px-3 py-1.5 text-sm gap-1.5', icon: 'w-4 h-4' },
};

export default function ModelBadge({ modelId, size = 'default' }) {
  const quick = modelId === 'fast_model';
  const Icon = quick ? Zap : AlignLeft;
  const { box, icon } = SIZES[size] || SIZES.default;

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full border whitespace-nowrap',
        box,
        quick ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-brand/10 text-brand border-brand/20'
      )}
    >
      <Icon className={icon} aria-hidden="true" />
      {answerStyleLabel(modelId)}
    </span>
  );
}
