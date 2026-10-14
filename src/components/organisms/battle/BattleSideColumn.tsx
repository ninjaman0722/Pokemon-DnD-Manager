import type React from 'react';
import ErrorBoundary from '../../common/ErrorBoundary';
import { Typography } from '../../atoms/Typography';
import { PokemonCombatCard, type Combatant } from '../PokemonCombatCard';

type CardProps = React.ComponentProps<typeof PokemonCombatCard>;

const SIDES = {
  player: { title: 'Player Party', text: 'text-[var(--color-primary)]', border: 'border-[var(--color-primary)]/50' },
  opponent: { title: 'Enemies', text: 'text-[var(--color-hp-low)]', border: 'border-[var(--color-hp-low)]/50' }
};

interface BattleSideColumnProps {
  side: 'player' | 'opponent';
  /** The side's hazards and side conditions, e.g. "Hazards: Spikes ×2 · Tailwind (3 turns)" */
  fieldText: string;
  active: Combatant[];
  bench: Combatant[];
  /** Every combatant (the bench cards' targets) */
  allCombatants: Combatant[];
  /** The props of an on-field card (actions, targeting, transformations...) */
  activeCardProps: (c: Combatant) => Omit<CardProps, 'combatant' | 'isBenched'>;
  onUpdate: CardProps['onUpdate'];
  onDeploy: (id: string) => Promise<void>;
}

/** One side of the DM battle page: its header, its Pokémon on the field and its bench. */
export function BattleSideColumn({ side, fieldText, active, bench, allCombatants, activeCardProps, onUpdate, onDeploy }: BattleSideColumnProps) {
  const look = SIDES[side];
  return (
    <ErrorBoundary>
      <div className="flex flex-col">
        <div className={`flex justify-between items-end mb-4 border-b ${look.border} pb-2`}>
          <Typography variant="h2" className={`${look.text} tracking-wider uppercase`}>{look.title}</Typography>
          <Typography variant="label" className="bg-[var(--bg-panel)] px-2 py-1 rounded shadow-inner">{fieldText}</Typography>
        </div>

        <div className="space-y-4">
          {active.map(c => <PokemonCombatCard key={c.id} combatant={c} isBenched={false} {...activeCardProps(c)} />)}
        </div>

        {bench.length > 0 && (
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-2">
            <Typography variant="label" className="text-[var(--text-core)] uppercase tracking-widest text-[9px] font-black block mb-2">Teammates on Bench</Typography>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {bench.map(c => (
                <PokemonCombatCard
                  key={c.id}
                  combatant={c}
                  allTargets={allCombatants}
                  onUpdate={onUpdate}
                  onActionTriggered={async () => {}}
                  isBenched={true}
                  onDeploy={onDeploy}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
