import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

// The list call is RLS-scoped, so only the current user's own questions load
// (admins see everyone's).
const FETCH_LIMIT = 200;

export function useQueryHistory({ newestFirst = true, enabled = true } = {}) {
  return useQuery({
    queryKey: ['recentQueries', newestFirst],
    queryFn: () => base44.entities.QueryLog.list(newestFirst ? '-created_date' : 'created_date', FETCH_LIMIT),
    enabled,
  });
}
