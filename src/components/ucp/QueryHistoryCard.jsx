import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import AnswerText from './AnswerText';
import ModelBadge from './ModelBadge';
import ShareAnswer from './ShareAnswer';
import TagEditor from './TagEditor';

// One saved question. Tapping it shows the answer and its tags.
export default function QueryHistoryCard({ query, selected, onToggleSelect }) {
  const [expanded, setExpanded] = useState(false);
  const askedAt = format(new Date(query.created_date), 'MMM d, h:mm a');
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <div className="border-t border-border">
      <div className="flex items-start">
        <label className="flex items-center justify-center w-12 min-h-[56px] shrink-0">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggleSelect(query.id)}
            className="exclude-min-tap h-5 w-5"
            aria-label={`Select the question from ${askedAt}`}
          />
        </label>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="flex-1 min-w-0 flex items-start gap-3 py-3 pr-4 text-left"
        >
          <span className="flex-1 min-w-0">
            <span className={`block text-sm text-foreground break-words ${expanded ? '' : 'line-clamp-2'}`}>
              {query.prompt}
            </span>
            <span className="block mt-1 text-xs text-muted-foreground">
              {[askedAt, ...(query.tags || [])].join(' · ')}
            </span>
          </span>
          <Chevron className="w-4 h-4 mt-1 text-muted-foreground shrink-0" aria-hidden="true" />
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-4 space-y-4">
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <AnswerText>{query.answer}</AnswerText>
          </div>
          <ShareAnswer question={query.prompt} answer={query.answer} />
          <ModelBadge modelId={query.chosen_model} size="small" />
          <TagEditor query={query} />
        </div>
      )}
    </div>
  );
}
