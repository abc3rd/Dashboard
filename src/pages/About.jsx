import { Link } from 'react-router-dom';
import AccountCard from '@/components/AccountCard';
import DeleteAccountDialog from '@/components/ucp/DeleteAccountDialog';
import { useAuth } from '@/lib/AuthContext';
import { FREE_DAILY_LIMIT } from '@/hooks/useSubscription';

export default function About() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 md:py-12">
      {isAuthenticated && <AccountCard />}
      <h1 className="text-2xl md:text-4xl font-bold text-foreground mb-4">About AI Router</h1>
      <div className="space-y-4 text-base text-muted-foreground leading-relaxed">
        <p>
          Ask a question in plain words and AI Router answers it. A short question gets a quick, short answer.
          A longer one gets a fuller answer, with the steps or background you asked for.
        </p>
        <p>
          The choice follows fixed rules, so the same question is handled the same way every time. That is the idea
          behind the <strong className="text-foreground">Universal Command Protocol (UCP)</strong> from Omega UI:
          interpret once, execute infinitely.
        </p>
        <p>
          You can ask {FREE_DAILY_LIMIT} questions a day for free without an account. If you sign in, your questions
          and answers are saved so you can find them again.
        </p>
        <p>
          Answers come from AI and can be wrong. Check anything important, like health, money or legal questions.
        </p>
        <p>
          AI Router is made and supported by{' '}
          <a href="https://omegaui.com" className="font-semibold text-brand hover:underline">Omega UI, LLC</a>. If
          something doesn't work, press the magenta Support button at the top of any screen.
        </p>
      </div>
      <Link
        to="/"
        className="mt-6 inline-flex items-center justify-center w-full sm:w-auto px-6 min-h-[48px] rounded-lg bg-brand text-white font-medium hover:bg-brand-dark transition-colors"
      >
        Ask a question
      </Link>
      {isAuthenticated && <DeleteAccountDialog />}
    </div>
  );
}
