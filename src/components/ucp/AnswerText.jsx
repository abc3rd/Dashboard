import ReactMarkdown from 'react-markdown';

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

// An answer with its headings, steps and lists laid out, wherever it's shown.
export default function AnswerText({ children }) {
  return (
    <div className="break-words">
      <ReactMarkdown components={MARKDOWN}>{children || ''}</ReactMarkdown>
    </div>
  );
}
