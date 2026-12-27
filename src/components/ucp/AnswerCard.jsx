import { Card, CardContent } from '@/components/ui/card';
import AnswerText from './AnswerText';
import ModelBadge from './ModelBadge';
import ShareAnswer from './ShareAnswer';
import { secondsLabel } from '@/lib/answerStyle';

export default function AnswerCard({ result }) {
  return (
    <Card className="border-0 shadow-lg bg-card/80">
      <CardContent className="p-5 md:p-6 space-y-4">
        <h2 className="text-base font-semibold text-foreground break-words">{result.prompt}</h2>
        <AnswerText>{result.final_answer}</AnswerText>
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border text-sm text-muted-foreground">
          <ModelBadge modelId={result.chosen_model} size="small" />
          <span>{secondsLabel(result.latency_ms)}</span>
        </div>
        <ShareAnswer question={result.prompt} answer={result.final_answer} />
        <p className="text-xs text-muted-foreground">AI can be wrong. Check anything important.</p>
      </CardContent>
    </Card>
  );
}
