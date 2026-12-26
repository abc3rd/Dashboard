import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';

// Must match FREE_DAILY_LIMIT in base44/functions/ucpRouter/entry.ts
export const FREE_DAILY_LIMIT = 10;

/**
 * Returns the current user's subscription tier ('pro' | 'free') and plan.
 * Reads the user's own Subscription records (RLS-scoped by owner email).
 */
export function useSubscription() {
  const { isAuthenticated } = useAuth();
  const { data: subscriptions = [], isLoading } = useQuery({
    queryKey: ['mySubscription'],
    queryFn: async () => {
      try {
        return await base44.entities.Subscription.list('-created_date', 20);
      } catch (e) {
        return [];
      }
    },
    enabled: isAuthenticated,
    staleTime: 15000,
  });

  const activeSub = subscriptions.find((s) => s.status === 'active');
  const tier = activeSub ? 'pro' : 'free';
  const plan = activeSub?.plan || null;

  return { tier, plan, subscription: activeSub, isLoading };
}

// The server counts a free day from midnight UTC, so the app does too.
function startOfFreeDay() {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

// When the free questions start over, in the person's own time ("7:00 PM").
export function freeLimitResetTime() {
  const next = startOfFreeDay();
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * Returns the count of queries the current user has made today (UTC day boundary
 * via server-stored created_date). Used to show remaining free-tier quota.
 */
export function useDailyQueryCount() {
  const { user } = useAuth();
  const { data = 0 } = useQuery({
    queryKey: ['dailyQueryCount', user?.id],
    queryFn: async () => {
      try {
        const logs = await base44.entities.QueryLog.filter(
          { created_by_id: user.id, created_date: { $gte: startOfFreeDay().toISOString() } },
          '-created_date',
          200
        );
        return logs.length;
      } catch (e) {
        return 0;
      }
    },
    enabled: !!user,
    staleTime: 10000,
  });
  return data;
}