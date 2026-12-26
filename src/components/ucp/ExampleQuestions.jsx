// Real questions a new person can tap to see an answer without typing.
const EXAMPLES = [
  { label: 'What is a good dinner with chicken and rice?' },
  { label: 'How do I get a coffee stain out of a shirt?' },
  {
    label: 'Help me start a lawn care business',
    question: 'I want to start a small lawn care business by myself. What are the first five things I should do, and in what order?',
  },
];

export default function ExampleQuestions({ onPick, disabled }) {
  return (
    <div className="mt-5">
      <h2 className="text-sm font-medium text-foreground mb-2">Or tap one to try it</h2>
      <ul className="space-y-2">
        {EXAMPLES.map(({ label, question }) => (
          <li key={label}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(question || label)}
              className="w-full min-h-[44px] rounded-lg border border-border bg-card px-4 py-2 text-left text-sm text-foreground hover:border-brand transition-colors disabled:opacity-50"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
