import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export default function ShareAnswer({ result }) {
  const [copied, setCopied] = useState(false);
  const text = `${result.prompt}\n\n${result.final_answer}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("That didn't copy. Press and hold the answer to copy it.");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ text: `${text}\n\nAnswered by AI Router`, url: window.location.origin });
    } catch (error) {
      // Closing the share sheet is not a problem worth a message.
      if (error?.name !== 'AbortError') copy();
    }
  };

  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={copy} className="flex-1 min-h-[44px]">
        {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
        {copied ? 'Copied' : 'Copy'}
      </Button>
      {canShare && (
        <Button variant="outline" onClick={share} className="flex-1 min-h-[44px]">
          <Share2 className="w-4 h-4 mr-2" /> Share
        </Button>
      )}
    </div>
  );
}
