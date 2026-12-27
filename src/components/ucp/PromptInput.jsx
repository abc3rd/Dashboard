import { forwardRef } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

// Same cut-off the router uses to choose a quick or a full answer.
const FULL_ANSWER_LENGTH = 100;

const PromptInput = forwardRef(function PromptInput({ value, onChange, onSubmit, isLoading }, ref) {
  const canSend = value.trim() !== '' && !isLoading;

  // Enter sends, Shift+Enter starts a new line. Enter that only confirms a
  // suggestion from the keyboard (isComposing) must not send.
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) onSubmit();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSubmit();
      }}
      className="space-y-3"
    >
      <Textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type your question here"
        aria-label="Your question"
        enterKeyHint="send"
        className="min-h-[88px] md:min-h-[120px] resize-none text-base leading-relaxed placeholder:text-slate-500"
        disabled={isLoading}
      />
      <Button
        type="submit"
        disabled={!canSend}
        className="w-full min-h-[48px] bg-brand hover:bg-brand-dark text-white text-base"
      >
        {isLoading ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Getting your answer</>
        ) : (
          <><Send className="w-4 h-4 mr-2" /> Ask</>
        )}
      </Button>
      <p className="text-xs text-muted-foreground text-center">
        {value.trim() === ''
          ? 'Short questions get a quick answer. Add more detail to get a fuller one.'
          : value.trim().length < FULL_ANSWER_LENGTH
            ? "You'll get a quick, short answer. Add more detail for a fuller one."
            : "You'll get a fuller answer."}
      </p>
    </form>
  );
});

export default PromptInput;
