import { useQuery } from '@tanstack/react-query';
import { CheckCircle, XCircle, Loader2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UcpRouterService } from './UcpService';

export default function UcpStatusBadge({ showDetails = false }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['ucpRouterInfo'],
    queryFn: () => UcpRouterService.getInfo(),
    refetchInterval: 30000, // Check every 30 seconds
  });

  // Is an answer service switched on? Asked separately so "Online" is never shown
  // while questions cannot be answered.
  const { data: answers } = useQuery({
    queryKey: ['answerService'],
    queryFn: async () => {
      const r = await fetch('/api/invoke-llm');
      return r.ok ? r.json() : null;
    },
    staleTime: 60000,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-100 text-slate-500 text-xs">
        <Loader2 className="w-3 h-3 animate-spin" />
        <span>Checking...</span>
      </div>
    );
  }

  if (isError || !data?.success) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-red-100 text-red-700 text-xs">
        <XCircle className="w-3 h-3" />
        <span>Offline</span>
      </div>
    );
  }

  if (answers && answers.configured === false) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 text-xs">
        <AlertCircle className="w-3 h-3" />
        <span>Answers are not switched on yet. Strip, route and receipt still work.</span>
      </div>
    );
  }

  const modelCount = data.models?.length || 0;

  return (
    <div className={cn(
      "inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs",
      showDetails && "px-3 py-1.5"
    )}>
      <CheckCircle className="w-3 h-3" />
      <span>Online</span>
      {showDetails && (
        <>
          <span className="text-emerald-400 mx-1">•</span>
          <span>v{data.version}</span>
          {modelCount > 0 && (
            <>
              <span className="text-emerald-400 mx-1">•</span>
              <span>{modelCount} models</span>
            </>
          )}
        </>
      )}
    </div>
  );
}