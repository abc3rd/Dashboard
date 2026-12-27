import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { eachDayOfInterval, format, startOfDay, subDays } from 'date-fns';
import PullToRefresh from '@/components/ucp/PullToRefresh';
import PageLoadingSpinner from '@/components/PageLoadingSpinner';
import SignInRequired from '@/components/SignInRequired';
import { useAuth } from '@/lib/AuthContext';
import { answerStyleLabel, secondsLabel } from '@/lib/answerStyle';

const RANGES = [7, 30];

function summarize(logs, days) {
  const today = startOfDay(new Date());
  const start = subDays(today, days - 1);
  const recent = logs.filter((log) => new Date(log.created_date) >= start);

  const perDay = new Map();
  recent.forEach((log) => {
    const key = format(new Date(log.created_date), 'yyyy-MM-dd');
    perDay.set(key, (perDay.get(key) || 0) + 1);
  });

  const byStyle = ['fast_model', 'smart_model'].map((id) => {
    const answers = recent.filter((log) => log.chosen_model === id);
    const totalMs = answers.reduce((sum, log) => sum + (log.latency_ms || 0), 0);
    return {
      id,
      count: answers.length,
      averageMs: answers.length ? totalMs / answers.length : null,
    };
  });

  return {
    total: recent.length,
    byStyle,
    chart: eachDayOfInterval({ start, end: today }).map((day) => ({
      day: format(day, 'MMM d'),
      questions: perDay.get(format(day, 'yyyy-MM-dd')) || 0,
    })),
  };
}

function Activity() {
  const [days, setDays] = useState(RANGES[0]);
  const { data: logs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['performanceLogs'],
    queryFn: () => base44.entities.QueryLog.list('-created_date', 500),
  });
  const { total, byStyle, chart } = useMemo(() => summarize(logs, days), [logs, days]);

  if (isLoading) return <PageLoadingSpinner />;

  return (
    <PullToRefresh onRefresh={refetch}>
      <div className="max-w-2xl mx-auto px-4 py-6 md:py-12 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-foreground">Your activity</h1>
          <div className="flex gap-2">
            {RANGES.map((range) => (
              <Button
                key={range}
                size="sm"
                variant={range === days ? 'default' : 'outline'}
                aria-pressed={range === days}
                onClick={() => setDays(range)}
                className="min-h-[44px]"
              >
                {range} days
              </Button>
            ))}
          </div>
        </div>

        {isError && <p className="text-sm text-red-700">Your activity didn't load. Pull down to try again.</p>}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {total} {total === 1 ? 'question' : 'questions'} in the last {days} days
            </CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{ left: -24, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} minTickGap={24} />
                <YAxis stroke="#64748b" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="questions" name="Questions" stroke="#31509c" fill="#31509c" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-4">
          {byStyle.map(({ id, count, averageMs }) => (
            <Card key={id}>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">{answerStyleLabel(id)}</p>
                <p className="text-2xl font-bold text-foreground">{count}</p>
                <p className="text-xs text-muted-foreground">
                  {averageMs === null ? 'None yet' : `${secondsLabel(averageMs)} on average`}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PullToRefresh>
  );
}

export default function PerformanceMonitoring() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <SignInRequired title="Sign in to see your activity" description="How many questions you asked and how fast the answers came show here." />;
  }
  return <Activity />;
}
