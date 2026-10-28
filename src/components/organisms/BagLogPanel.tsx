import React, { useMemo, useState } from 'react';
import { Undo2, Check, X } from 'lucide-react';
import { useFirebaseCollection } from '../../hooks/useFirebaseCollection';
import { approveBagEntry, rejectBagEntry, revertBagEntry, type BagActor } from '../../firebase/bagLog';
import { dmCanUndo, describeDelta, entryMillis, beforeAfter, type BagLogEntry, type BagSettings } from '../../utils/bagMoney';
import { showAlert, showConfirm } from '../../store/zustand/useDialogStore';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Tag } from '../atoms/Tag';
import { SectionHeader } from '../molecules/PageHeader';

const KIND_LABEL: Record<string, string> = { edit: 'Edit', use: 'Used', buy: 'Bought', sell: 'Sold', trade: 'Trade', prize: 'Prize money', undo: 'Undo' };
const STATUS_LABEL: Record<string, string> = { pending: 'Waiting for the DM', rejected: 'Rejected', reverted: 'Undone' };

const when = (e: BagLogEntry) => new Date(entryMillis(e)).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

interface Props {
  campaignId: string;
  trainerId: string;
  trainerNames: Record<string, string>;
  settings: BagSettings;
  actor: BagActor;
  isDM: boolean;
}

/**
 * A trainer's money and bag history (campaigns/{id}/bag_log). The DM undoes applied entries (unless the campaign logs
 * only) and approves or rejects pending requests; a player sees the same list read-only.
 */
export const BagLogPanel: React.FC<Props> = ({ campaignId, trainerId, trainerNames, settings, actor, isDM }) => {
  const { data, loading } = useFirebaseCollection<BagLogEntry>(
    campaignId ? `campaigns/${campaignId}/bag_log` : 'campaigns/_none_/bag_log',
    undefined,
    { field: 'trainer_ids', operator: 'array-contains', value: trainerId || '_none_' },
  );
  const [busy, setBusy] = useState<string | null>(null);
  const entries = useMemo(() => [...data].sort((a, b) => entryMillis(b) - entryMillis(a)), [data]);
  const canUndo = isDM && dmCanUndo(settings);

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    try { await fn(); } catch (e) { await showAlert(e instanceof Error ? e.message : 'Failed.', 'Not saved'); }
    finally { setBusy(null); }
  };

  const undo = async (e: BagLogEntry) => {
    if (!await showConfirm(`Undo "${e.summary}"? The opposite change is applied to the bag as it is now.`, { title: 'Undo change', confirmText: 'Undo' })) return;
    await run(e.id, () => revertBagEntry(campaignId, e, actor));
  };

  return (
    <section aria-label="Bag activity" className="mt-5">
      <SectionHeader as="h3" title="Activity" count={loading ? undefined : entries.length} />
      {entries.length === 0 ? (
        <Typography component="p" className="text-body text-[var(--text-subtle)]">No money or bag changes yet.</Typography>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map(e => {
            const names = Object.fromEntries(Object.values(e.deltas || {}).flatMap(d => Object.entries(d.items || {}).map(([id, x]) => [id, String(x.item?.name || id)])));
            const others = e.trainer_ids.filter(t => t !== trainerId);
            return (
              <li key={e.id}>
                <Card variant="well" padding="sm" className={`flex flex-col gap-1 ${e.status === 'reverted' || e.status === 'rejected' ? 'opacity-70' : ''}`} data-testid="bag-log-entry">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag>{KIND_LABEL[e.kind] || e.kind}</Tag>
                    {STATUS_LABEL[e.status] && <Tag>{STATUS_LABEL[e.status]}</Tag>}
                    <Typography component="span" className="text-body text-[var(--text-core)] min-w-0 break-words">
                      {describeDelta(e.deltas?.[trainerId] || {})}
                    </Typography>
                    <Typography component="span" className="ml-auto text-meta tabular-nums text-[var(--text-subtle)]">{when(e)}</Typography>
                  </div>
                  <Typography component="p" className="text-meta text-[var(--text-subtle)]">
                    {e.actor_name} ({e.actor_role === 'dm' ? 'DM' : 'player'})
                    {others.length > 0 && ` · with ${others.map(t => trainerNames[t] || 'another trainer').join(', ')}`}
                    {e.kind === 'undo' || e.kind === 'trade' || e.kind === 'prize' ? ` · ${e.summary}` : ''}
                  </Typography>
                  {e.before?.[trainerId] && (
                    <Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)]" data-testid="bag-log-before-after">
                      {e.status === 'pending' ? 'Now: ' : ''}{beforeAfter(e.before[trainerId], e.status === 'pending' ? undefined : e.after?.[trainerId], names)}
                    </Typography>
                  )}
                  {isDM && e.status === 'pending' && (
                    <div className="flex gap-2 mt-1">
                      <Button variant="primary" size="sm" disabled={busy === e.id} onClick={() => run(e.id, () => approveBagEntry(campaignId, e, actor))}>
                        <Check size={16} /> Approve
                      </Button>
                      <Button variant="action" size="sm" disabled={busy === e.id} onClick={() => run(e.id, () => rejectBagEntry(campaignId, e, actor))}>
                        <X size={16} /> Reject
                      </Button>
                    </div>
                  )}
                  {canUndo && e.status === 'applied' && e.kind !== 'undo' && (
                    <div className="flex gap-2 mt-1">
                      <Button variant="ghost" size="sm" disabled={busy === e.id} onClick={() => undo(e)}>
                        <Undo2 size={16} /> Undo
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
