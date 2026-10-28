import React, { useState } from 'react';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { ToggleChip } from '../molecules/FormSection';
import { showAlert, showConfirm } from '../../store/zustand/useDialogStore';
import { REST_KINDS, restSummary, restTargets, restUpdates, type RestKind } from '../../utils/rest';
import { isPlayerTrainer } from '../../utils/trainerRole';
import type { PokemonInstance, Trainer } from '../../schema';

interface RestPanelProps {
  trainers: Trainer[];
  pokemon: PokemonInstance[];
  /** Writes one Pokémon's rest updates (Firestore updatePokemon in the app). */
  onUpdate: (id: string, updates: Record<string, any>) => Promise<unknown>;
  /** Called before the confirm opens (Trainer Manager closes its DM Tools modal). */
  onStart?: () => void;
}

/** One Rest action (TARGET Decision 16): who rests (the whole party or chosen trainers) and how (quick / rest / full). */
export const RestPanel: React.FC<RestPanelProps> = ({ trainers, pokemon, onUpdate, onStart }) => {
  const [scope, setScope] = useState<'party' | 'chosen'>('party');
  const [chosen, setChosen] = useState<string[]>([]);
  const [kind, setKind] = useState<RestKind>('full');
  const targets = restTargets(trainers, pokemon, scope, chosen);
  const toggle = (id: string) => setChosen(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  // Players first, then NPCs, so the party is easy to find in a long list
  const ordered = [...trainers].sort((a, b) => Number(isPlayerTrainer(b)) - Number(isPlayerTrainer(a)) || a.name.localeCompare(b.name));

  const run = async () => {
    const summary = restSummary(kind, targets.trainers.length, targets.pokemon.length);
    onStart?.();
    if (!(await showConfirm(`${summary}?`, { title: 'Rest', confirmText: 'Rest' }))) return;
    // Every write is tried; a failed one is reported instead of silently stopping the rest halfway
    const results = await Promise.allSettled(targets.pokemon.map(p => onUpdate(p.id, restUpdates(p, kind))));
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed) showAlert(`${summary}. ${failed} Pokémon could not be saved; try again.`, 'Rest incomplete');
    else showAlert(`${summary}. Done.`, 'Rest complete');
  };

  return (
    <div className="space-y-4">
      <div>
        <Typography variant="label" className="mb-1 block">Who rests</Typography>
        <div className="flex flex-wrap gap-2">
          <ToggleChip pressed={scope === 'party'} onClick={() => setScope('party')}>Whole party</ToggleChip>
          <ToggleChip pressed={scope === 'chosen'} onClick={() => setScope('chosen')}>Chosen trainers</ToggleChip>
        </div>
        <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">
          {scope === 'party' ? 'Every player trainer in the campaign. NPCs are not included.' : 'Pick one or more trainers, players or NPCs.'}
        </Typography>
        {scope === 'chosen' && (
          <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="Trainers to rest">
            {ordered.map(t => (
              <ToggleChip key={t.id} pressed={chosen.includes(t.id)} onClick={() => toggle(t.id)}>
                {t.name}{isPlayerTrainer(t) ? '' : ' (NPC)'}
              </ToggleChip>
            ))}
          </div>
        )}
      </div>

      <div>
        <Typography variant="label" className="mb-1 block">Type of rest</Typography>
        <div className="flex flex-wrap gap-2">
          {REST_KINDS.map(k => (
            <ToggleChip key={k.kind} pressed={kind === k.kind} onClick={() => setKind(k.kind)}>{k.label}</ToggleChip>
          ))}
        </div>
        <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">
          {REST_KINDS.find(k => k.kind === kind)!.text}
        </Typography>
      </div>

      <Button variant="action" fullWidth onClick={run} disabled={targets.pokemon.length === 0}>
        {restSummary(kind, targets.trainers.length, targets.pokemon.length)}
      </Button>
    </div>
  );
};
