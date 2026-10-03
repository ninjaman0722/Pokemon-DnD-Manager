import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import AddPokemonModal from '../modals/AddPokemonModal';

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

  const togglePokemon = (id: string) => {
    const clickedPokemon = pokemonInstances.find(p => p.id === id);
    if (!clickedPokemon) return;

    setOpponentTeamIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(pId => pId !== id);
      }
      
      // Limit to standard party size of 6 per trainer
      const trainerSelectedCount = prev.filter(pId => {
        const p = pokemonInstances.find(pi => pi.id === pId);
        return p?.owner_id === clickedPokemon.owner_id;
      }).length;

      if (trainerSelectedCount >= 6) {
        return prev;
      }
      
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      
      {battleType === 'WILD' || battleType === 'BOSS' ? (
        <Card variant="panel" padding="lg" elevation={1}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <Typography variant="h3" className="mb-1">
                {battleType === 'BOSS' ? 'Generate Raid Boss(es)' : 'Generate Wild Encounter'}
              </Typography>
              <Typography variant="body" color="subtle">
                {battleType === 'BOSS' 
                  ? `Select one or more Pokémon to act as the boss. The total HP multiplier (${raidMultiplier}x) will be split evenly.` 
                  : 'Add wild Pokémon to the field.'}
              </Typography>
            </div>
            
            <div className="bg-[var(--color-danger)]/40 border border-[var(--color-danger)]/20 px-4 py-2 rounded-xl text-right">
              <div className="text-xs text-[var(--color-danger)] font-bold uppercase tracking-wider"><Typography>Wild Encounter Roster</Typography></div>
              <div className="text-sm font-mono font-bold text-white">
                Total Selected: <Typography component="span" className="text-[var(--color-success)]">{customOpponents.length}</Typography>
              </div>
            </div>
          </div>
          
          <Button 
            variant="action" 
            onClick={() => setIsAddModalOpen(true)}
            className="mb-6"
          >
            <Plus size={16} className="mr-2" />
            {battleType === 'BOSS' ? 'Add Boss Opponent' : 'Add Wild Opponent'}
          </Button>

          <AddPokemonModal 
            isOpen={isAddModalOpen} 
            onClose={() => setIsAddModalOpen(false)} 
            onAdd={handleAddCustom}
            availableSlots={30} // High slot allowance for custom setups
            hidePokeballSelection={true}
            campaignId={campaignId}
            isWild={true}
          />

          <div className="space-y-3">
            <Typography variant="label" className="border-b border-[var(--border-subtle)] pb-2 mb-4 block">
              Selected Opponents ({displayOpponents.length})
            </Typography>
            {displayOpponents.map(p => (
              <Card key={p.id} variant="surface" padding="sm" className={`flex items-center gap-4 ${battleType === 'BOSS' ? 'border-[var(--color-status-brn)] shadow-[var(--shadow-card)]' : ''}`} elevation={1}>
                <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="md" />
                <div className="flex-grow">
                  <Typography variant="h4" className="capitalize flex items-center gap-2">
                    {p.name}
                    {battleType === 'BOSS' && <strong className="bg-[var(--color-status-brn)]/20 text-[var(--color-status-brn)] text-[10px] px-2 py-0.5 rounded-full uppercase tracking-widest border border-[var(--color-status-brn)]/50">Boss</strong>}
                  </Typography>
                  <Typography variant="caption" className="font-mono flex items-center gap-4">
                    <strong>Lv. {p.level}</strong>
                    <strong>{p.current_hp}/{p.max_hp} HP</strong>
                  </Typography>
                </div>
                <button 
                  onClick={() => removeCustomOpponent(p.id)}
                  className="p-3 opacity-50 hover:opacity-100 hover:text-[var(--color-status-brn)] hover:bg-[var(--bg-panel)] rounded-lg transition-colors"
                >
                  <Trash2 size={20} />
                </button>
              </Card>
            ))}
            {displayOpponents.length === 0 && (
              <Typography variant="body" color="subtle" className="text-center py-8 italic border-2 border-dashed border-[var(--border-subtle)] rounded-xl block">
                No opponents generated yet.
              </Typography>
            )}
          </div>
        </Card>
      ) : (
        <>
          {opponentTrainerIds.length > 0 ? (
            <Card variant="panel" padding="lg" elevation={1}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <Typography variant="h3" className="mb-1">Select Opponent Pokémon</Typography>
                  <Typography variant="body" color="subtle">Choose which Pokémon from their party will start on the field.</Typography>
                </div>
                
                <div className="bg-[var(--color-danger)]/40 border border-[var(--color-danger)]/20 px-4 py-2 rounded-xl text-right">
                  <div className="text-xs text-[var(--color-danger)] font-bold uppercase tracking-wider"><Typography>Opponent Team Roster</Typography></div>
                  <div className="text-sm font-mono font-bold text-white">
                    Total Selected: <Typography component="span" className="text-[var(--color-success)]">{opponentTeamIds.length}</Typography>
                  </div>
                </div>
              </div>
              
              <div className="space-y-6">
                {opponentTrainerIds.map(tId => {
                  const trainer = trainers.find(t => t.id === tId);
                  if (!trainer) return null;
                  
                  const activePokemon = (trainer.active_party || [])
                    .map(pId => pokemonInstances.find(p => p.id === pId))
                    .filter((p): p is PokemonInstance => p !== undefined);

                  const trainerSelectedCount = opponentTeamIds.filter(pId => {
                    const p = pokemonInstances.find(pi => pi.id === pId);
                    return p?.owner_id === tId;
                  }).length;

                  return (
                    <Card key={tId} variant="surface" padding="md" elevation={1}>
                      <div className="flex justify-between items-center mb-3">
                        <Typography variant="h4" className="text-[var(--color-status-brn)]">{trainer.name}'s Party</Typography>
                        <Typography variant="caption" className="font-mono text-xs opacity-75">
                          Selected: {trainerSelectedCount} / 6
                        </Typography>
                      </div>
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-3">
                        {activePokemon.map(p => {
                          const isSelected = opponentTeamIds.includes(p.id);
                          return (
                            <div 
                              key={p.id}
                              onClick={() => togglePokemon(p.id)}
                              className={`relative aspect-square rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center p-2
                                ${isSelected 
                                  ? 'border-[var(--color-status-brn)] bg-[var(--color-status-brn)]/20' 
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--color-status-brn)]/50'
                                }`}
                            >
                              {isSelected && (
                                <div className="absolute top-1 left-1 bg-[var(--color-status-brn)] text-white text-[10px] font-black px-1.5 rounded shadow">
                                  Slot {opponentTeamIds.indexOf(p.id) + 1}
                                </div>
                              )}
                              <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="md" className="mb-1" />
                              <Typography variant="caption" className="font-bold capitalize truncate w-full text-center">
                                {p.nickname || p.name}
                              </Typography>
                            </div>
                          );
                        })}
                        {activePokemon.length === 0 && (
                          <Typography variant="caption" color="subtle" className="col-span-full italic">Party is empty.</Typography>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </Card>
          ) : (
            <Card variant="panel" padding="lg" className="text-center py-12 italic border-2 border-dashed border-[var(--border-subtle)] rounded-xl" elevation={1}>
              <Typography variant="body" color="subtle">No opponent trainers selected in Step 1.</Typography>
            </Card>
          )}
        </>
      )}

    </div>
  );
};

export default Step3OpponentTeam;