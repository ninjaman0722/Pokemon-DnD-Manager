import React, { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { NumberInput } from '../atoms/NumberInput';

interface Props {
  money: number;
  /** null = view only, with the reason shown */
  onChange: ((nextMoney: number) => void | Promise<unknown>) | null;
  lockedNote?: string;
  /** "Changes need DM approval" etc. */
  note?: string;
}

/** The trainer's ₽ with add / spend controls (Bag view, DM and player). Each change is one log entry. */
export const MoneyControl: React.FC<Props> = ({ money, onChange, lockedNote, note }) => {
  const [amount, setAmount] = useState(100);
  const safe = Number.isFinite(Number(money)) ? Number(money) : 0;
  return (
    <Card variant="well" padding="sm" className="flex flex-wrap items-center gap-2 mb-3" data-testid="money-control">
      <Typography component="span" className="text-meta text-[var(--text-subtle)]">Money</Typography>
      <Typography component="span" className="text-section tabular-nums text-[var(--text-core)]" aria-label="Money">₽ {safe.toLocaleString()}</Typography>
      {onChange ? (
        <div className="ml-auto flex items-center gap-2">
          <div className="w-28">
            <NumberInput aria-label="Amount" min={1} max={99999999} value={amount} onChange={(v) => setAmount(v || 1)} className="tabular-nums text-center" />
          </div>
          <Button variant="action" aria-label={`Add ₽${amount}`} onClick={() => onChange(safe + amount)} className="w-11 min-w-11 p-0">
            <Plus size={16} />
          </Button>
          <Button variant="action" aria-label={`Spend ₽${amount}`} disabled={amount > safe} onClick={() => onChange(Math.max(0, safe - amount))} className="w-11 min-w-11 p-0">
            <Minus size={16} />
          </Button>
        </div>
      ) : lockedNote ? (
        <Typography component="span" className="ml-auto text-meta text-[var(--text-subtle)]">{lockedNote}</Typography>
      ) : null}
      {note && <Typography component="p" className="basis-full text-meta text-[var(--text-subtle)]">{note}</Typography>}
    </Card>
  );
};
