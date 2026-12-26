import React from 'react';
import ReactMarkdown from 'react-markdown';

const whitepaperContent = `# AI Router: White Paper

**Version:** 1.2
**Prepared by:** Omega UI, LLC

---

## Summary

AI Router lets a person ask a question once and get an answer that is the right size for it. The choice is made by the **Universal Command Protocol (UCP)**, patent pending, which applies clear, fixed rules instead of guesswork.

---

## The problem

1. **Too many choices.** Most AI tools ask people to pick settings before they can ask anything.
2. **Answers that are the wrong size.** A simple question gets a page of text, or a big one gets a single line.
3. **No clear reason for the choice.** Many services decide how to answer without showing it.

---

## What AI Router does

- **Reads the question once.** The request is understood one time, then acted on.
- **Chooses by rule.** The same question is handled the same way every time.
- **Answers from one place.** One question box and one button.
- **Shows its work.** Each answer says whether it is a quick or a full answer and how long it took.

---

## Who it is for

- People who want a straight answer without learning about AI.
- Small businesses that want help with everyday questions.
- Teams that need the same question handled the same way each time.

---

## Free use and accounts

Anyone can ask 10 questions a day without an account. Signing in saves your questions and answers so you can find them again.

---

## Privacy

Your saved questions are visible to you when you sign in. Administrators can see records only as needed to run, secure and support the service. The Privacy Policy has the details.

---

*© Omega UI, LLC. UCP and the Universal Command Protocol are product concepts of Omega UI, LLC.*
`;

const markdownComponents = {
  h1: ({ node, ...props }) => (
    <h1 className="text-3xl font-bold text-foreground mb-4 tracking-tight" {...props} />
  ),
  h2: ({ node, ...props }) => (
    <h2 className="text-2xl font-semibold text-foreground mt-10 mb-3" {...props} />
  ),
  h3: ({ node, ...props }) => (
    <h3 className="text-xl font-semibold text-foreground mt-6 mb-2" {...props} />
  ),
  p: ({ node, ...props }) => (
    <p className="text-foreground/90 leading-relaxed mb-4" {...props} />
  ),
  ul: ({ node, ...props }) => (
    <ul className="list-disc pl-6 mb-4 space-y-1.5 text-foreground/90" {...props} />
  ),
  ol: ({ node, ...props }) => (
    <ol className="list-decimal pl-6 mb-4 space-y-1.5 text-foreground/90" {...props} />
  ),
  li: ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
  strong: ({ node, ...props }) => (
    <strong className="font-semibold text-foreground" {...props} />
  ),
  em: ({ node, ...props }) => <em className="italic" {...props} />,
  a: ({ node, ...props }) => (
    <a className="text-brand hover:underline" target="_blank" rel="noreferrer" {...props} />
  ),
  hr: ({ node, ...props }) => <hr className="my-8 border-border" {...props} />,
  blockquote: ({ node, ...props }) => (
    <blockquote className="border-l-4 border-brand pl-4 italic text-muted-foreground my-4" {...props} />
  ),
  pre: ({ node, ...props }) => (
    <pre className="mb-4 overflow-x-auto rounded-lg bg-muted p-4 border border-border" {...props} />
  ),
  code: ({ node, className, children, ...props }) => {
    const isBlock = /language-/.test(className || '');
    return isBlock ? (
      <code className={`${className || ''} text-sm font-mono text-foreground`} {...props}>
        {children}
      </code>
    ) : (
      <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-sm font-mono" {...props}>
        {children}
      </code>
    );
  },
  table: ({ node, ...props }) => (
    <table className="w-full mb-4 border-collapse text-sm" {...props} />
  ),
  th: ({ node, ...props }) => (
    <th className="border border-border p-2 text-left font-semibold bg-muted text-foreground" {...props} />
  ),
  td: ({ node, ...props }) => (
    <td className="border border-border p-2 text-foreground/90" {...props} />
  )
};

export default function WhitePaper() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-12">
        <article>
          <ReactMarkdown components={markdownComponents}>{whitepaperContent}</ReactMarkdown>
        </article>
      </div>
    </div>
  );
}