import type React from 'react';
import ErrorBoundary from '../../common/ErrorBoundary';
import { Typography } from '../../atoms/Typography';
import { Tag } from '../../atoms/Tag';
import { PokemonCombatCard, type Combatant } from '../PokemonCombatCard';

type CardProps = React.ComponentProps<typeof PokemonCombatCard>;

// The side colour shows as a small swatch by the title; the cards carry it as their 1px border (SYSTEM.md §1).
const SIDES = {
  player: { title: 'Player party', swatch: 'bg-[var(--color-primary)]' },
  opponent: { title: 'Opponents', swatch: 'bg-[var(--color-danger)]' }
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
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3 min-h-11">
          <div className="flex items-center gap-2">
            <Typography component="span" aria-hidden="true" className={`size-2.5 rounded-full ${look.swatch}`} />
            <Typography component="h2" className="text-section text-[var(--text-core)]">{look.title}</Typography>
          </div>
          <Tag>{fieldText}</Tag>
        </div>

        <div className="space-y-3">
          {active.map(c => <PokemonCombatCard key={c.id} combatant={c} isBenched={false} {...activeCardProps(c)} />)}
        </div>

        {bench.length > 0 && (
          <div className="mt-6 space-y-2">
            <Typography component="h3" className="text-label uppercase text-[var(--text-subtle)]">Bench</Typography>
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
