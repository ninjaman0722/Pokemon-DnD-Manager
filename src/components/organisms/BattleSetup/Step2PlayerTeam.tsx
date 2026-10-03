import React from 'react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';

interface Step2PlayerTeamProps {
  trainers: Trainer[];
  pokemonInstances: PokemonInstance[];
  playerTrainerIds: string[];
  playerTeamIds: string[];
  setPlayerTeamIds: React.Dispatch<React.SetStateAction<string[]>>;
}

const Step2PlayerTeam: React.FC<Step2PlayerTeamProps> = ({
  trainers, pokemonInstances, playerTrainerIds, playerTeamIds, setPlayerTeamIds
}) => {

  // Cleanup effect: Remove Pokémon whose trainers were deselected in Step 1
  React.useEffect(() => {
    setPlayerTeamIds(prev => {
      const filtered = prev.filter(pId => {
        return trainers.some(t => playerTrainerIds.includes(t.id) && t.active_party?.includes(pId));
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [playerTrainerIds, trainers, setPlayerTeamIds]);

  const togglePokemon = (id: string) => {
    const clickedPokemon = pokemonInstances.find(p => p.id === id);
    if (!clickedPokemon) return;

    setPlayerTeamIds(prev => {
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
      
      {playerTrainerIds.length > 0 ? (
        <Card variant="panel" padding="lg" elevation={1}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <Typography variant="h3" className="mb-1">Select Player Pokémon</Typography>
              <Typography variant="body" color="subtle">Customize the active Pokémon each player is bringing to this battle.</Typography>
            </div>
            
            <div className="bg-[var(--color-primary)]/40 border border-[var(--color-primary)]/20 px-4 py-2 rounded-xl text-right">
              <div className="text-xs text-[var(--color-primary)] font-bold uppercase tracking-wider"><Typography>Player Team Roster</Typography></div>
              <div className="text-sm font-mono font-bold text-white">
                Total Selected: <Typography component="span" className="text-[var(--color-success)]">{playerTeamIds.length}</Typography>
              </div>
            </div>
          </div>
          
          <div className="space-y-6">
            {playerTrainerIds.map(tId => {
              const trainer = trainers.find(t => t.id === tId);
              if (!trainer) return null;
              
              const activePokemon = (trainer.active_party || [])
                .map(pId => pokemonInstances.find(p => p.id === pId))
                .filter((p): p is PokemonInstance => p !== undefined);

              const trainerSelectedCount = playerTeamIds.filter(pId => {
                const p = pokemonInstances.find(pi => pi.id === pId);
                return p?.owner_id === tId;
              }).length;

              return (
                <Card key={tId} variant="surface" padding="md" elevation={1}>
                  <div className="flex justify-between items-center mb-3">
                    <Typography variant="h4" className="text-[var(--color-primary)]">{trainer.name}'s Party</Typography>
                    <Typography variant="caption" className="font-mono text-xs opacity-75">
                      Selected: {trainerSelectedCount} / 6
                    </Typography>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-3">
                    {activePokemon.map(p => {
                      const isSelected = playerTeamIds.includes(p.id);
                      return (
                        <div 
                          key={p.id}
                          onClick={() => togglePokemon(p.id)}
                          className={`relative aspect-square rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center p-2
                            ${isSelected 
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/30' 
                              : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--color-primary)]/50'
                            }`}
                        >
                          {isSelected && (
                            <div className="absolute top-1 left-1 bg-[var(--color-primary)] text-white text-[10px] font-black px-1.5 rounded shadow">
                              Slot {playerTeamIds.indexOf(p.id) + 1}
                            </div>
                          )}
                          <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} isFainted={p.current_hp === 0} sprites={p.sprites} size="md" className="mb-1" />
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
          <Typography variant="body" color="subtle">No player trainers selected in Step 1.</Typography>
        </Card>
      )}

    </div>
  );
};

export default Step2PlayerTeam;