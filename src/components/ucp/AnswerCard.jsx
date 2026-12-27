import { Card, CardContent } from '@/components/ui/card';
import ReactMarkdown from 'react-markdown';
import ModelBadge from './ModelBadge';
import ShareAnswer from './ShareAnswer';
import { secondsLabel } from '@/lib/answerStyle';

const MARKDOWN = {
  p: ({ children }) => <p className="text-card-foreground leading-relaxed mb-3">{children}</p>,
  strong: ({ children }) => <strong className="text-foreground font-semibold">{children}</strong>,
  ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-card-foreground">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-card-foreground">{children}</ol>,
  li: ({ children }) => <li className="text-card-foreground">{children}</li>,
  h1: ({ children }) => <h3 className="text-xl font-bold text-foreground mt-4 mb-2">{children}</h3>,
  h2: ({ children }) => <h3 className="text-lg font-bold text-foreground mt-3 mb-2">{children}</h3>,
  h3: ({ children }) => <h3 className="text-base font-semibold text-foreground mt-2 mb-1">{children}</h3>,
};

export default function AnswerCard({ result }) {
  return (
    <Card className="border-0 shadow-lg bg-card/80">
      <CardContent className="p-5 md:p-6 space-y-4">
        <h2 className="text-base font-semibold text-foreground break-words">{result.prompt}</h2>
        <div className="prose dark:prose-invert max-w-none break-words">
          <ReactMarkdown components={MARKDOWN}>{result.final_answer}</ReactMarkdown>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border text-sm text-muted-foreground">
          <ModelBadge modelId={result.chosen_model} size="small" />
          <span>{secondsLabel(result.latency_ms)}</span>
        </div>
        <ShareAnswer result={result} />
        <p className="text-xs text-muted-foreground">AI can be wrong. Check anything important.</p>
      </CardContent>
    </Card>
  );
}
