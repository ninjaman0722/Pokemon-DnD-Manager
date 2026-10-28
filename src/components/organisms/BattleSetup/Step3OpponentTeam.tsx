import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import AddPokemonModal from '../modals/AddPokemonModal';
import { TeamPicker } from './TeamPicker';
import { Tag } from '../../atoms/Tag';
import { SectionHeader } from '../../molecules/PageHeader';
import { NumberInput } from '../../atoms/NumberInput';
import { useFirebaseSync } from '../../../hooks/useFirebaseSync';
import { levellingOf } from '../../../utils/levelling';

interface Step3OpponentTeamProps {
  battleType: string;
  trainers: Trainer[];
  pokemonInstances: PokemonInstance[];
  opponentTrainerIds: string[];
  opponentTeamIds: string[];
  setOpponentTeamIds: React.Dispatch<React.SetStateAction<string[]>>;
  customOpponents: PokemonInstance[];
  setCustomOpponents: React.Dispatch<React.SetStateAction<PokemonInstance[]>>;
  raidMultiplier?: number;
  campaignId?: string;
}

const Step3OpponentTeam: React.FC<Step3OpponentTeamProps> = ({
  battleType, trainers, pokemonInstances, opponentTrainerIds, opponentTeamIds, setOpponentTeamIds, customOpponents, setCustomOpponents, raidMultiplier = 1, campaignId = ''
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  // Party level mode: wild Pokémon start at the party level plus this encounter's offset (TARGET Decision 20)
  const { data: campaign } = useFirebaseSync<Record<string, unknown>>('campaigns', campaignId);
  const levelling = levellingOf(campaign);
  const [levelOffset, setLevelOffset] = useState(0);

  // Cleanup effect: Remove Pokémon whose trainers were deselected in Step 1
  React.useEffect(() => {
    setOpponentTeamIds(prev => {
      const filtered = prev.filter(pId => {
        const p = pokemonInstances.find(pi => pi.id === pId);
        return p && opponentTrainerIds.includes(p.owner_id);
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [opponentTrainerIds, pokemonInstances, setOpponentTeamIds]);

  const handleAddCustom = (data: PokemonInstance) => {
    setCustomOpponents(prev => [...prev, { ...data, owner_id: 'wild' } as PokemonInstance]);
  };

  const removeCustomOpponent = (id: string) => {
    setCustomOpponents(prev => prev.filter(p => p.id !== id));
  };

  const displayOpponents = customOpponents.map(p => {
    if (battleType === 'BOSS') {
      const mult = Math.max(1, Math.floor(raidMultiplier / customOpponents.length));
      return { ...p, current_hp: p.max_hp * mult, max_hp: p.max_hp * mult };
    }
    return p;
  });

  return (
    <div className="space-y-4">
      {battleType === 'WILD' || battleType === 'BOSS' ? (
        <Card variant="panel" padding="lg">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <Typography component="h2" className="text-section text-[var(--text-core)]">
                {battleType === 'BOSS' ? 'Raid boss opponents' : 'Wild opponents'}
              </Typography>
              <Typography component="p" className="text-body text-[var(--text-subtle)]">
                {battleType === 'BOSS'
                  ? `Select one or more Pokémon to act as the boss. The total HP multiplier (${raidMultiplier}x) will be split evenly.`
                  : 'Add wild Pokémon to the field.'}
              </Typography>
            </div>
            <Button variant="action" onClick={() => setIsAddModalOpen(true)} className="shrink-0 max-sm:w-full">
              <Plus size={16} />
              {battleType === 'BOSS' ? 'Add Boss Opponent' : 'Add Wild Opponent'}
            </Button>
          </div>

          <AddPokemonModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onAdd={handleAddCustom}
            availableSlots={30} // High slot allowance for custom setups
            hidePokeballSelection={true}
            campaignId={campaignId}
            isWild={true}
            levelOffset={levelOffset}
          />

          {levelling.levelling_mode === 'party_level' && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <Typography component="span" className="text-meta text-[var(--text-subtle)]">Party level {levelling.party_level}. Offset</Typography>
              <div className="w-20"><NumberInput aria-label="Level offset" min={-99} max={99} value={levelOffset} onChange={setLevelOffset} className="tabular-nums" /></div>
              <Typography component="span" className="text-meta text-[var(--text-subtle)]">→ new opponents start at level {Math.min(100, Math.max(1, levelling.party_level + levelOffset))}</Typography>
            </div>
          )}

          <SectionHeader as="h3" title="Selected opponents" count={displayOpponents.length} className="!min-h-0" />
          <div className="space-y-2">
            {displayOpponents.map(p => (
              <Card key={p.id} variant="well" padding="sm" className="flex items-center gap-3">
                <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} slot="icon" />
                <div className="flex-grow min-w-0">
                  <Typography component="span" className="flex items-center gap-2 capitalize text-body font-semibold text-[var(--text-core)]">
                    {p.name}
                    {battleType === 'BOSS' && <Tag>Boss</Tag>}
                  </Typography>
                  <Typography component="span" className="block text-meta tabular-nums text-[var(--text-subtle)]">
                    Lv {p.level} · {p.current_hp}/{p.max_hp} HP
                  </Typography>
                </div>
                <Button variant="ghost" aria-label={`Remove ${p.name}`}
                  onClick={() => removeCustomOpponent(p.id)}
                  className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]"
                >
                  <Trash2 size={18} />
                </Button>
              </Card>
            ))}
            {displayOpponents.length === 0 && (
              <Card variant="dashed" padding="md">
                <Typography component="p" className="text-body text-[var(--text-subtle)]">No opponents generated yet.</Typography>
              </Card>
            )}
          </div>
        </Card>
      ) : (
        <>
          {opponentTrainerIds.length > 0 ? (
            <TeamPicker
              side="opponent"
              title="Select opponent Pokémon"
              subtitle="Choose which Pokémon from their party will start on the field."
              rosterLabel="Opponent team roster"
              trainers={trainers}
              pokemonInstances={pokemonInstances}
              trainerIds={opponentTrainerIds}
              teamIds={opponentTeamIds}
              setTeamIds={setOpponentTeamIds}
            />
          ) : (
            <Card variant="dashed" padding="lg">
              <Typography component="p" className="text-body text-[var(--text-subtle)]">No opponent trainers selected in step 1.</Typography>
            </Card>
          )}
        </>
      )}

    </div>
  );
};

export default Step3OpponentTeam;