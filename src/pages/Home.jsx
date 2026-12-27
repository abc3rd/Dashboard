import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import PromptInput from '@/components/ucp/PromptInput';
import ExampleQuestions from '@/components/ucp/ExampleQuestions';
import RecentAnswers from '@/components/ucp/RecentAnswers';
import PullToRefresh from '@/components/ucp/PullToRefresh';
import PageLoadingSpinner from '@/components/PageLoadingSpinner';
import { UcpRouterService } from '@/components/ucp/UcpService';
import { useSubscription, useDailyQueryCount, freeLimitResetTime, FREE_DAILY_LIMIT } from '@/hooks/useSubscription';
import { useQueryHistory } from '@/hooks/useQueryHistory';
import { useSessionId } from '@/hooks/useSessionId';
import { useAuth } from '@/lib/AuthContext';
import { isAndroidTWA } from '@/lib/platform';
import { forgetRecentAnswers, readRecentAnswers, rememberAnswer } from '@/lib/recentAnswers';

// The answer card carries the markdown renderer and the history belongs to an
// account, so neither is part of a visitor's first load.
const loadAnswerCard = () => import('@/components/ucp/AnswerCard');
const AnswerCard = lazy(loadAnswerCard);
const QueryHistoryTable = lazy(() => import('@/components/ucp/QueryHistoryTable'));

// Kept outside the component so a question and its answer are still there when
// someone opens another tab of the app and comes back.
const kept = { prompt: '', result: null };

// Shown instead of raw server text, so people never see an internal error.
function friendlyError(error) {
  if (error?.code === 'free_limit_reached') {
    return `You've used today's ${FREE_DAILY_LIMIT} free questions. You can ask more after ${freeLimitResetTime()}.`;
  }
  return "That question didn't go through. Check your connection, then press Ask again.";
}

export default function Home() {
  const [prompt, setPromptState] = useState(kept.prompt);
  const [result, setResultState] = useState(kept.result);
  const [recent, setRecent] = useState(readRecentAnswers);
  const queryClient = useQueryClient();
  const { tier } = useSubscription();
  const todayCount = useDailyQueryCount();
  const sessionId = useSessionId();
  const { isAuthenticated, navigateToLogin } = useAuth();
  const [androidApp] = useState(() => isAndroidTWA());
  const inputRef = useRef(null);
  const answerRef = useRef(null);
  // An answer that was already open when the page loads doesn't need scrolling to.
  const firstShown = useRef(kept.result);
  const isPro = tier === 'pro';
  // Someone with saved questions doesn't need examples above them.
  const { data: history, isLoading: loadingHistory } = useQueryHistory({ enabled: isAuthenticated });
  const isNew = !loadingHistory && !history?.length;
  const remaining = Math.max(0, FREE_DAILY_LIMIT - todayCount);

  // Fetch the answer card ahead of time, so an answer never waits on it.
  useEffect(() => {
    loadAnswerCard().catch(() => {});
  }, []);

  const setPrompt = (value) => {
    kept.prompt = value;
    setPromptState(value);
  };
  const setResult = (value) => {
    kept.result = value;
    setResultState(value);
  };

  const askMutation = useMutation({
    mutationFn: async (question) => {
      // UcpRouterService.ask normalizes backend errors (message + code) on failure.
      const response = await UcpRouterService.ask(question, sessionId);
      if (!response.success) {
        const err = new Error(response.message || response.error || 'Failed to get response');
        err.code = response.error;
        throw err;
      }
      return response;
    },
    onSuccess: (data) => {
      setResult(data);
      setPrompt('');
      // An account keeps its own history, so only a visitor's answers stay here.
      if (!isAuthenticated) setRecent(rememberAnswer(data));
      queryClient.invalidateQueries({ queryKey: ['recentQueries'] });
      queryClient.invalidateQueries({ queryKey: ['performanceLogs'] });
      queryClient.invalidateQueries({ queryKey: ['dailyQueryCount'] });
    },
  });

  const ask = (text) => {
    const question = text.trim();
    if (!question || askMutation.isPending) return;
    setPrompt(text);
    setResult(null);
    askMutation.mutate(question);
  };

  // Bring the waiting line, then the answer or the error, into view on a phone.
  const { isPending, isError } = askMutation;
  useEffect(() => {
    if (isPending || isError) answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [isPending, isError]);
  const shown = isPending ? null : result;
  useEffect(() => {
    if (shown && shown !== firstShown.current) {
      answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    firstShown.current = null;
  }, [shown]);

  const askAnother = () => {
    setResult(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="bg-gradient-to-b from-background to-muted/30">
      <div className="max-w-2xl mx-auto px-4 py-6 md:py-12">
        <h1 className="text-2xl md:text-4xl font-bold text-foreground mb-4 md:mb-6 md:text-center">
          What do you want to know?
        </h1>

        <PromptInput
          ref={inputRef}
          value={prompt}
          onChange={setPrompt}
          onSubmit={() => ask(prompt)}
          isLoading={isPending}
        />

        <div ref={answerRef} aria-live="polite" className="scroll-mt-20">
          {isPending && (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-brand" aria-hidden="true" />
              Working on your answer. This takes a few seconds.
            </p>
          )}

          {isError && (
            <Card className="mt-5 border-red-200 bg-red-50">
              <CardContent className="p-4">
                <p className="text-red-800">{friendlyError(askMutation.error)}</p>
                {askMutation.error?.code === 'free_limit_reached' && !androidApp && (
                  <Link
                    to="/Pricing"
                    className="inline-flex items-center gap-1.5 mt-3 px-4 min-h-[44px] rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-dark transition-colors"
                  >
                    <Crown className="w-4 h-4" /> See Omega Access
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

          {result && !isPending && (
            <div className="mt-6 space-y-3">
              <Suspense fallback={<PageLoadingSpinner />}>
                <AnswerCard result={result} />
              </Suspense>
              <Button variant="outline" onClick={askAnother} className="w-full min-h-[48px]">
                Ask another question
              </Button>
              {!isAuthenticated && (
                <p className="text-center text-sm text-muted-foreground">
                  <button onClick={navigateToLogin} className="py-3 font-medium text-brand hover:underline">
                    Sign in
                  </button>{' '}
                  and your next answers are saved to your account, so you can open them on any device.
                </p>
              )}
            </div>
          )}
        </div>

        {!result && !isPending && (
          recent.length > 0 ? (
            <RecentAnswers
              answers={recent}
              onOpen={(answer) => {
                askMutation.reset();
                setResult(answer);
              }}
              onClear={() => {
                forgetRecentAnswers();
                setRecent([]);
              }}
            />
          ) : (
            isNew && <ExampleQuestions onPick={ask} />
          )
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isPro
            ? 'Omega Access: no daily limit.'
            : isAuthenticated
              ? `${remaining} of ${FREE_DAILY_LIMIT} free questions left today.`
              : `Free: ${FREE_DAILY_LIMIT} questions a day, no sign-in needed.`}
        </p>

        {isAuthenticated && (
          <div className="mt-8">
            <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: ['recentQueries'] })}>
              <Suspense fallback={<PageLoadingSpinner />}>
                <QueryHistoryTable limit={10} />
              </Suspense>
            </PullToRefresh>
          </div>
        )}
      </div>
    </div>
  );
}
