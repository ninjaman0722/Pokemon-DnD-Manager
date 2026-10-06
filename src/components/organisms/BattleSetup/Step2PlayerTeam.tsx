import React from 'react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { TeamPicker } from './TeamPicker';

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

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      
      {playerTrainerIds.length > 0 ? (
        <TeamPicker
          side="player"
          title="Select Player Pokémon"
          subtitle="Customize the active Pokémon each player is bringing to this battle."
          rosterLabel="Player Team Roster"
          trainers={trainers}
          pokemonInstances={pokemonInstances}
          trainerIds={playerTrainerIds}
          teamIds={playerTeamIds}
          setTeamIds={setPlayerTeamIds}
        />
      ) : (
        <Card variant="panel" padding="lg" className="text-center py-12 italic border-2 border-dashed border-[var(--border-subtle)] rounded-xl" elevation={1}>
          <Typography variant="body" color="subtle">No player trainers selected in Step 1.</Typography>
        </Card>
      )}

    </div>
  );
};

export default Step2PlayerTeam;