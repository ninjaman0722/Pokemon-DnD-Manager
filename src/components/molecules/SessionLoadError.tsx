import { AlertCircle } from 'lucide-react';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';

interface SessionLoadErrorProps {
  error: any;
  /** What failed to sync, e.g. 'VTT session' or 'live campaign'. */
  source: string;
  onLeave: () => void;
}

/** Full-screen "Connection Failed" for a battle page whose Firestore sync errored. */
export function SessionLoadError({ error, source, onLeave }: SessionLoadErrorProps) {
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-surface)] text-[var(--text-core)]">
      <div className="w-16 h-16 bg-[var(--color-danger)]/20 text-[var(--color-danger)] border border-[var(--color-danger)]/30 rounded-full flex items-center justify-center mb-6 animate-pulse">
        <AlertCircle size={32} />
      </div>
      <Typography variant="h2" className="mb-2 text-[var(--color-danger)] font-extrabold uppercase tracking-wide">
        Connection Failed
      </Typography>
      <Typography variant="body" color="subtle" className="mb-6 max-w-sm">
        Failed to synchronize with the {source} database. If you use an ad blocker (e.g., uBlock Origin, Brave Shield), it might be blocking Firestore connection channels. Please try disabling it for this page and refresh.
      </Typography>
      <div className="text-xs font-mono bg-[var(--bg-surface)]/60 p-3 rounded-lg border border-[var(--border-subtle)] text-[var(--text-core)] mb-6 max-w-sm break-all">
        {error?.message || String(error)}
      </div>
      <div className="flex gap-4">
        <Button variant="primary" onClick={() => window.location.reload()}>
          Refresh Page
        </Button>
        <Button variant="ghost" onClick={onLeave}>
          Return to Lobby
        </Button>
      </div>
    </div>
  );
}
