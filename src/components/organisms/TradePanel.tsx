import React, { useState } from 'react';
import { Gift } from 'lucide-react';
import { commitBagChange, type BagActor } from '../../firebase/bagLog';
import { tradeDeltas, type BagItem } from '../../utils/bagMoney';
import { displayName } from '../../utils/slug';
import { showAlert } from '../../store/zustand/useDialogStore';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { NumberInput } from '../atoms/NumberInput';
import { Select } from '../atoms/Select';
import { SectionHeader } from '../molecules/PageHeader';

interface Props {
  campaignId: string;
  me: { id: string; name: string; money?: number; inventory?: Record<string, BagItem> };
  others: { id: string; name: string }[];
  actor: BagActor;
  /** approval oversight: the trade waits for the DM */
  asRequest: boolean;
}

/** Player trading (player_trading on): give money or an item to another player in the campaign, logged as a trade. */
export const TradePanel: React.FC<Props> = ({ campaignId, me, others, actor, asRequest }) => {
  const [to, setTo] = useState(others[0]?.id || '');
  const [money, setMoney] = useState(0);
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const bag = Object.entries(me.inventory || {});
  const target = others.find(o => o.id === to) || others[0];
  if (!others.length) return null;

  const give = async () => {
    if (!target) return;
    const [mine, theirs] = tradeDeltas(money, itemId, qty, me.inventory?.[itemId]);
    if (!mine.money && !mine.items) return;
    setBusy(true);
    try {
      const what = [money > 0 ? `₽${money.toLocaleString()}` : '', itemId && qty > 0 ? `${qty}× ${displayName(String(me.inventory?.[itemId]?.name || itemId))}` : ''].filter(Boolean).join(' and ');
      await commitBagChange({
        campaignId, actor, kind: 'trade', strict: true, status: asRequest ? 'pending' : 'applied',
        summary: `${me.name} gave ${what} to ${target.name}`,
        changes: [{ trainerId: me.id, delta: mine }, { trainerId: target.id, delta: theirs }],
      });
      setMoney(0); setItemId(''); setQty(1);
      await showAlert(asRequest ? 'Sent to your DM. It happens once they approve it.' : `Given to ${target.name}.`, asRequest ? 'Request sent' : 'Done');
    } catch (e) {
      await showAlert(e instanceof Error ? e.message : 'The trade didn’t go through.', 'Not done');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Give to another player" className="mt-5">
      <SectionHeader as="h3" title={<Typography component="span" className="inline-flex items-center gap-2"><Gift size={16} aria-hidden="true" /> Give to a player</Typography>} />
      <Card variant="well" padding="sm" className="flex flex-col gap-2" data-testid="trade-panel">
        <Select aria-label="Give to" value={target?.id || ''} onChange={(e) => setTo(e.target.value)}>
          {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <div className="flex items-center gap-2">
          <Typography component="span" className="w-16 text-meta text-[var(--text-subtle)]">Money ₽</Typography>
          <div className="flex-1">
            <NumberInput aria-label="Money to give" min={0} max={Math.max(0, Number(me.money) || 0)} value={money} onChange={setMoney} className="tabular-nums" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Typography component="span" className="w-16 text-meta text-[var(--text-subtle)]">Item</Typography>
          <div className="flex-1">
            <Select aria-label="Item to give" value={itemId} onChange={(e) => { setItemId(e.target.value); setQty(1); }}>
              <option value="">None</option>
              {bag.map(([id, it]) => <option key={id} value={id}>{displayName(String(it.name || id))} (×{it.quantity})</option>)}
            </Select>
          </div>
          {itemId && (
            <div className="w-20">
              <NumberInput aria-label="Quantity to give" min={1} max={Math.max(1, Number(me.inventory?.[itemId]?.quantity) || 1)} value={qty} onChange={(v) => setQty(v || 1)} className="tabular-nums" />
            </div>
          )}
        </div>
        <Button variant="action" onClick={give} disabled={busy || (money <= 0 && !itemId)}>
          {asRequest ? 'Ask the DM to give it' : 'Give'}
        </Button>
      </Card>
    </section>
  );
};
