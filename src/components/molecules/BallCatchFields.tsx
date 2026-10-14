import React from 'react';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { Checkbox } from '../atoms/Checkbox';

type Rule = { event: { id: string; parameters?: Record<string, any> }; conditions?: any[]; actions: { id: string; parameters?: Record<string, any> }[] };

// The plain rule: no conditions, and only a numeric multiplier or auto_catch (a formula or a rate modifier, as on the
// Timer and Heavy Balls, stays in the rule builder)
const isBase = (r: Rule) => r.event?.id === 'on_catch_attempt' && !(r.conditions || []).length && r.actions.length > 0 &&
  r.actions.every(a => a.id === 'auto_catch' || (a.id === 'catch_multiplier' && String(a.parameters?.multiplier ?? '').trim() !== '' && Number.isFinite(Number(a.parameters?.multiplier))));

/**
 * A Poké Ball's plain catch data: the unconditional on_catch_attempt rule (catch_multiplier, auto_catch) in its
 * triggers. Conditional multipliers (x5 on an Ultra Beast...) are further on_catch_attempt rules in the rule builder.
 */
export const BallCatchFields: React.FC<{ triggers: Rule[]; onChange: (triggers: Rule[]) => void }> = ({ triggers, onChange }) => {
  const base = triggers.find(isBase);
  const multiplier = Number(base?.actions.find(a => a.id === 'catch_multiplier')?.parameters?.multiplier ?? 1);
  const autoCatch = !!base?.actions.some(a => a.id === 'auto_catch');

  const write = (m: number, auto: boolean) => {
    const rule: Rule = {
      event: { id: 'on_catch_attempt', parameters: {} },
      conditions: [],
      actions: auto ? [{ id: 'auto_catch', parameters: {} }] : [{ id: 'catch_multiplier', parameters: { multiplier: m } }]
    };
    // The plain rule goes first so conditional ones after it win (the last matching multiplier counts)
    onChange([rule, ...triggers.filter(r => !isBase(r))]);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <Typography variant="label">Catch Rate Multiplier</Typography>
          <NumberInput value={multiplier} min={0} max={255} step={0.1} disabled={autoCatch}
            onChange={(m) => write(m, autoCatch)} aria-label="Catch rate multiplier" className="w-28" />
        </label>
        <label className="flex items-center gap-1 min-h-[44px]">
          <Checkbox checked={autoCatch} onChange={(e) => write(multiplier, e.target.checked)} inputProps={{ 'aria-label': 'Always catches' }} />
          <Typography component="span">Always catches (Master Ball)</Typography>
        </label>
      </div>
      <Typography variant="caption" color="subtle" className="block">
        Poké Ball x1, Great Ball x1.5, Ultra Ball x2. Catching stays the d20 roll: the multiplier lowers the DC. For a bonus
        only in some cases (Beast Ball: x5 on Ultra Beasts), add an Event Trigger "Poké Ball: When It Is Thrown" with
        conditions (self is the Pokémon being caught) and a "Catch Rate Multiplier" action.
      </Typography>
    </div>
  );
};
