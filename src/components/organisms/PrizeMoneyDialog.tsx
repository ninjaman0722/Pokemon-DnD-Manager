import React, { useEffect, useMemo, useState } from 'react';
import { Coins } from 'lucide-react';
import { commitBagChange, type BagActor } from '../../firebase/bagLog';
import { DEFAULT_BASE_PAYOUT, prizeMoney, splitPrize, type BattlePrize, type BagSettings } from '../../utils/bagMoney';
import { showAlert } from '../../store/zustand/useDialogStore';
import { Modal } from '../atoms/Modal';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { NumberInput } from '../atoms/NumberInput';
import { Card } from '../atoms/Card';

interface Props {
  isOpen: boolean;
  campaignId: string;
  prize: BattlePrize;
  players: { id: string; name: string }[];
  settings: BagSettings;
  actor: BagActor;
  onClose: (paid: boolean) => void;
}

/**
 * After a won trainer battle: the payout, prefilled in formula mode (base payout × the level of each opponent's last
 * Pokémon, summed; Bulbapedia "Prize money"), editable, then split among the players. Manual mode: just an amount.
 * Paying is one logged 'prize' change for every player.
 */
export const PrizeMoneyDialog: React.FC<Props> = ({ isOpen, campaignId, prize, players, settings, actor, onClose }) => {
  const formula = settings.prize_money === 'formula';
  const [bases, setBases] = useState<Record<string, number>>({});
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [shares, setShares] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const computed = useMemo(() => prize.opponents.reduce((sum, o) =>
    sum + prizeMoney(bases[o.trainerId] ?? DEFAULT_BASE_PAYOUT, levels[o.trainerId] ?? o.lastLevel), 0), [prize, bases, levels]);

  useEffect(() => { if (formula) setTotal(computed); }, [computed, formula]);
  useEffect(() => { setShares(splitPrize(total, players.length)); }, [total, players.length]);

  const sum = shares.reduce((a, b) => a + b, 0);
  const pay = async () => {
    setBusy(true);
    try {
      const changes = players.map((p, i) => ({ trainerId: p.id, delta: { money: shares[i] || 0 } })).filter(c => c.delta.money > 0);
      if (changes.length) {
        await commitBagChange({
          campaignId, actor, kind: 'prize', changes,
          summary: `Prize money ₽${sum.toLocaleString()} for beating ${prize.opponents.map(o => o.name).join(' & ')}`,
        });
      }
      onClose(true);
    } catch (e) {
      await showAlert(e instanceof Error ? e.message : 'The prize money was not paid.', 'Not paid');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => onClose(false)} title="Prize money" maxWidth="sm">
      <div className="flex flex-col gap-4" data-testid="prize-money-dialog">
        {formula ? (
          <>
            <Typography component="p" className="text-meta text-[var(--text-subtle)]">
              Base payout × the level of the opponent's last Pokémon (the games' formula). Trainer classes set the base; the default ₽100 is a Gym Leader's.
            </Typography>
            {prize.opponents.map(o => (
              <Card key={o.trainerId} variant="well" padding="sm" className="flex flex-wrap items-center gap-2">
                <Typography component="span" className="basis-full text-body text-[var(--text-core)]">{o.name}</Typography>
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">Base ₽</Typography>
                <div className="w-20">
                  <NumberInput aria-label={`${o.name} base payout`} min={0} max={99999} value={bases[o.trainerId] ?? DEFAULT_BASE_PAYOUT}
                    onChange={(v) => setBases(b => ({ ...b, [o.trainerId]: v }))} className="tabular-nums" />
                </div>
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">× last Pokémon's Lv</Typography>
                <div className="w-16">
                  <NumberInput aria-label={`${o.name} last Pokémon level`} min={1} max={100} value={levels[o.trainerId] ?? o.lastLevel}
                    onChange={(v) => setLevels(l => ({ ...l, [o.trainerId]: v }))} className="tabular-nums" />
                </div>
              </Card>
            ))}
          </>
        ) : (
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">Enter the prize for this battle.</Typography>
        )}

        <div className="flex items-center gap-2">
          <Coins size={18} className="text-[var(--text-subtle)]" aria-hidden="true" />
          <Typography component="span" className="flex-1 text-body text-[var(--text-core)]">Total</Typography>
          <div className="w-32">
            <NumberInput aria-label="Total prize" min={0} max={99999999} value={total} onChange={setTotal} className="tabular-nums" />
          </div>
        </div>

        {players.length > 0 ? (
          <div className="flex flex-col gap-2">
            <Typography component="span" className="text-meta text-[var(--text-subtle)]">Split</Typography>
            {players.map((p, i) => (
              <div key={p.id} className="flex items-center gap-2">
                <Typography component="span" className="flex-1 text-body text-[var(--text-core)]">{p.name}</Typography>
                <div className="w-32">
                  <NumberInput aria-label={`${p.name} share`} min={0} max={99999999} value={shares[i] ?? 0}
                    onChange={(v) => setShares(s => s.map((x, j) => (j === i ? v : x)))} className="tabular-nums" />
                </div>
              </div>
            ))}
            {sum !== total && (
              <Typography component="p" className="text-meta text-[var(--text-subtle)]">The shares add up to ₽{sum.toLocaleString()}; that is what gets paid.</Typography>
            )}
          </div>
        ) : (
          <Typography component="p" className="text-body text-[var(--text-subtle)]">No player trainers were in this battle.</Typography>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="action" onClick={() => onClose(false)} disabled={busy}>Skip</Button>
          <Button variant="primary" onClick={pay} disabled={busy || sum <= 0 || players.length === 0}>Pay ₽{sum.toLocaleString()}</Button>
        </div>
      </div>
    </Modal>
  );
};
