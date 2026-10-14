import { AlertCircle } from 'lucide-react';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';

interface MoveLoadErrorProps {
  /** Move name -> why it failed to load (from useMoveDetails). */
  failed: Record<string, string>;
  onRetry: () => void;
}

/**
 * The battle pages' notice for moves whose data failed to load. Those moves can't be used until they load: the app
 * never swaps in a stand-in move (CLEANUP_PLAN answer 4). Renders nothing when every move loaded.
 */
export function MoveLoadError({ failed, onRetry }: MoveLoadErrorProps) {
  const names = Object.keys(failed);
  if (names.length === 0) return null;
  return (
    <div role="alert" className="mb-4 p-3 max-w-7xl mx-auto w-full flex flex-wrap items-center gap-3 rounded-xl border-2 border-[var(--color-danger)]/50 bg-[var(--color-danger)]/10 text-[var(--text-core)]">
      <AlertCircle size={20} className="text-[var(--color-danger)] shrink-0" aria-hidden="true" />
      <Typography variant="body" className="flex-1 min-w-[12rem] text-sm">
        <strong className="text-[var(--color-danger)]">Couldn't load move data:</strong>{' '}
        <span className="capitalize">{names.map(n => n.replace(/-/g, ' ')).join(', ')}</span>. These moves can't be used until they load.
        <span className="block text-xs font-mono opacity-70 break-all">{[...new Set(Object.values(failed))].join(' · ')}</span>
      </Typography>
      <Button variant="danger" onClick={onRetry}>Retry</Button>
    </div>
  );
}
