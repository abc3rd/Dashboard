import { ChevronRight } from 'lucide-react';

// Shown to a returning visitor in place of the examples.
export default function RecentAnswers({ answers, onOpen, onClear }) {
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-foreground">Your last questions</h2>
        <button type="button" onClick={onClear} className="px-2 -mr-2 min-h-[44px] text-sm text-muted-foreground hover:text-foreground">
          Clear
        </button>
      </div>
      <ul className="space-y-2">
        {answers.map((answer) => (
          <li key={answer.prompt}>
            <button
              type="button"
              onClick={() => onOpen(answer)}
              className="w-full min-h-[44px] flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-left text-sm text-foreground hover:border-brand transition-colors"
            >
              <span className="flex-1 min-w-0 line-clamp-2 break-words">{answer.prompt}</span>
              <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Kept on this device. Tap one to read the answer again.</p>
    </div>
  );
}
