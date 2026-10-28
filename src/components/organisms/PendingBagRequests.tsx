import React, { useMemo } from 'react';
import { Inbox } from 'lucide-react';
import { useFirebaseCollection } from '../../hooks/useFirebaseCollection';
import type { BagLogEntry } from '../../utils/bagMoney';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';

/** DM: bag and money requests waiting for approval (approval oversight), one Review button per trainer. */
export const PendingBagRequests: React.FC<{ campaignId: string; trainerNames: Record<string, string>; onReview: (trainerId: string) => void }> = ({ campaignId, trainerNames, onReview }) => {
  const { data } = useFirebaseCollection<BagLogEntry>(
    campaignId ? `campaigns/${campaignId}/bag_log` : 'campaigns/_none_/bag_log', undefined,
    { field: 'status', operator: '==', value: 'pending' },
  );
  const byTrainer = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of data) { const t = e.trainer_ids?.[0]; if (t) m.set(t, (m.get(t) || 0) + 1); }
    return [...m.entries()];
  }, [data]);
  if (!data.length) return null;
  return (
    <Card variant="well" padding="sm" role="status" className="mb-4 flex flex-wrap items-center gap-2" data-testid="pending-bag-requests">
      <Inbox size={18} className="text-[var(--text-subtle)]" aria-hidden="true" />
      <Typography component="span" className="text-body text-[var(--text-core)]">
        {data.length} bag {data.length === 1 ? 'request' : 'requests'} waiting for you
      </Typography>
      {byTrainer.map(([t, n]) => (
        <Button key={t} variant="action" size="sm" onClick={() => onReview(t)}>
          Review {trainerNames[t] || 'trainer'} ({n})
        </Button>
      ))}
    </Card>
  );
};
