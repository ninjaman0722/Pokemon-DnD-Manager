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
    <div className="space-y-4">
      
      {playerTrainerIds.length > 0 ? (
        <TeamPicker
          side="player"
          title="Select player Pokémon"
          subtitle="Customize the active Pokémon each player is bringing to this battle."
          rosterLabel="Player team roster"
          trainers={trainers}
          pokemonInstances={pokemonInstances}
          trainerIds={playerTrainerIds}
          teamIds={playerTeamIds}
          setTeamIds={setPlayerTeamIds}
        />
      ) : (
        <Card variant="dashed" padding="lg">
          <Typography component="p" className="text-body text-[var(--text-subtle)]">No player trainers selected in step 1.</Typography>
        </Card>
      )}

    </div>
  );
};

export default Step2PlayerTeam;