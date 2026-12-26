import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowDownUp, Download, Loader2, Search, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { answerStyleLabel } from '@/lib/answerStyle';
import QueryHistoryCard from './QueryHistoryCard';

// The list call is RLS-scoped, so only the current user's own questions load
// (admins see everyone's).
const FETCH_LIMIT = 200;

const questions = (n) => `${n} ${n === 1 ? 'question' : 'questions'}`;

function toCsv(rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return rows.map((row) => row.map(cell).join(',')).join('\n');
}

function downloadCsv(csv, name) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function QueryHistoryTable({ limit = 10 }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newestFirst, setNewestFirst] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const { data: queries = [], isLoading, isError } = useQuery({
    queryKey: ['recentQueries', newestFirst],
    queryFn: () => base44.entities.QueryLog.list(newestFirst ? '-created_date' : 'created_date', FETCH_LIMIT),
  });

  const allTags = useMemo(
    () => Array.from(new Set(queries.flatMap((q) => q.tags || []))).sort(),
    [queries]
  );

  const search = searchQuery.trim().toLowerCase();
  const isFiltering = search !== '' || activeTag !== null;
  const matches = queries.filter((q) => {
    if (activeTag && !(q.tags || []).includes(activeTag)) return false;
    if (!search) return true;
    return [q.prompt, q.answer, ...(q.tags || [])].join(' ').toLowerCase().includes(search);
  });
  const displayed = isFiltering || showAll ? matches : matches.slice(0, limit);

  const toggleOne = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const clearSelection = () => setSelected(new Set());

  const handleDelete = async () => {
    const ids = Array.from(selected);
    setConfirmOpen(false);
    setDeleting(true);
    try {
      await base44.entities.QueryLog.deleteMany({ id: { $in: ids } });
      toast.success(`Deleted ${questions(ids.length)}.`);
      clearSelection();
      queryClient.invalidateQueries({ queryKey: ['recentQueries'] });
      queryClient.invalidateQueries({ queryKey: ['performanceLogs'] });
    } catch {
      toast.error("Those didn't delete. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    try {
      const items = await base44.entities.QueryLog.list('-created_date', 500);
      const csv = toCsv([
        ['Asked', 'Answer type', 'Time (ms)', 'Tags', 'Question', 'Answer'],
        ...items.map((q) => [
          format(new Date(q.created_date), 'yyyy-MM-dd HH:mm:ss'),
          answerStyleLabel(q.chosen_model),
          q.latency_ms,
          (q.tags || []).join(' '),
          q.prompt,
          q.answer,
        ]),
      ]);
      downloadCsv(csv, `ai-router-questions-${format(new Date(), 'yyyy-MM-dd')}.csv`);
      toast.success(`Saved ${questions(items.length)} to a file.`);
    } catch {
      toast.error("The file didn't save. Please try again.");
    }
  };

  if (isLoading || isError || queries.length === 0) {
    return (
      <Card className="border-0 shadow-lg bg-card">
        <CardContent className="p-8 text-center text-sm text-muted-foreground">
          {isLoading && 'Loading your questions'}
          {isError && "Your questions didn't load. Pull down or reopen the app to try again."}
          {!isLoading && !isError && 'Your questions and answers will show here.'}
        </CardContent>
      </Card>
    );
  }

  const tagClass = (on) => cn(
    'rounded-full px-3 min-h-[36px] text-xs font-medium transition-colors',
    on ? 'bg-brand text-white' : 'bg-brand/10 text-brand hover:bg-brand/20'
  );

  return (
    <Card className="border-0 shadow-lg bg-card overflow-hidden">
      <CardHeader className="p-4 pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-semibold text-foreground">Your questions</CardTitle>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setNewestFirst((v) => !v)} className="min-h-11">
              <ArrowDownUp className="w-4 h-4 mr-2" />
              {newestFirst ? 'Newest first' : 'Oldest first'}
            </Button>
            <Button size="sm" variant="outline" onClick={handleExport} className="min-h-11" aria-label="Save your questions as a file">
              <Download className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your questions and answers"
            aria-label="Search your questions and answers"
            className="w-full min-h-[44px] rounded-md border border-input bg-background pl-9 pr-3 text-base outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setActiveTag(null)} className={tagClass(activeTag === null)}>
              All
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTag((cur) => (cur === t ? null : t))}
                className={tagClass(activeTag === t)}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={() => setSelected(new Set(displayed.map((q) => q.id)))} disabled={deleting} className="min-h-11">
              Select all shown
            </Button>
            <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)} disabled={deleting} className="min-h-11">
              {deleting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Delete
            </Button>
            <Button size="sm" variant="outline" onClick={clearSelection} disabled={deleting} className="min-h-11">
              Clear
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {displayed.length === 0 && (
          <p className="p-8 text-center text-sm text-muted-foreground">Nothing matches that search.</p>
        )}
        {displayed.map((query) => (
          <QueryHistoryCard
            key={query.id}
            query={query}
            selected={selected.has(query.id)}
            onToggleSelect={toggleOne}
          />
        ))}
        {displayed.length < matches.length && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="w-full min-h-[48px] border-t border-border text-sm font-medium text-brand"
          >
            Show all {questions(matches.length)}
          </button>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {questions(selected.size)}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the selected questions and their answers for good. It can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
