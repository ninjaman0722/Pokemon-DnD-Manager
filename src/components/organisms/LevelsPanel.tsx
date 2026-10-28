import React, { useState } from 'react';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { ToggleChip } from '../molecules/FormSection';
import { showAlert, showConfirm } from '../../store/zustand/useDialogStore';
import { isPlayerTrainer } from '../../utils/trainerRole';
import { displayName } from '../../utils/slug';
import { experienceWrites, levelUpBatch, levellingOf, partyPokemonOf, playerOwnedPokemon } from '../../utils/levelling';
import type { PokemonInstance, Trainer } from '../../schema';

interface Props {
  campaign: Record<string, any> | null;
  trainers: Trainer[];
  pokemon: PokemonInstance[];
  /** Writes one Pokémon (Firestore updatePokemon in the app). */
  onUpdate: (id: string, updates: Partial<PokemonInstance>) => Promise<unknown>;
  /** Called before the confirm opens (Trainer Manager closes its modal; the level-up dialogs follow). */
  onStart?: () => void;
  /** Writes campaign fields (the party level). */
  onCampaignUpdate?: (updates: Record<string, unknown>) => Promise<unknown>;
}

/** Writes each level-up and reports failures instead of stopping halfway (as RestPanel does). */
async function writeAll(writes: { id: string; updates: Partial<PokemonInstance> }[], onUpdate: Props['onUpdate'], what: string) {
  const results = await Promise.allSettled(writes.map(w => onUpdate(w.id, w.updates)));
  const failed = results.filter(r => r.status === 'rejected').length;
  if (failed) await showAlert(`${what}. ${failed} Pokémon could not be saved; try again.`, 'Not finished');
}

/**
 * The DM's levelling actions in Trainer Manager (TARGET Decisions 10, 20). Milestone mode: 'Level up' chosen trainers'
 * party Pokémon or chosen Pokémon by N levels. Party level mode: 'Raise party level' raises every Pokémon the players
 * own (party and PC) to it (Decision 20). Every gain goes through the shared step and the level-up dialog.
 */
export const LevelsPanel: React.FC<Props> = ({ campaign, trainers, pokemon, onUpdate, onStart, onCampaignUpdate }) => {
  const settings = levellingOf(campaign);
  const [partyLevel, setPartyLevel] = useState(Math.min(100, settings.party_level + 1));
  const [scope, setScope] = useState<'trainers' | 'pokemon'>('trainers');
  const [chosenTrainers, setChosenTrainers] = useState<string[]>(() => trainers.filter(isPlayerTrainer).map(t => t.id));
  const [chosenPokemon, setChosenPokemon] = useState<string[]>([]);
  const [levels, setLevels] = useState(1);
  const [bonusXp, setBonusXp] = useState(100);
  const ordered = [...trainers].sort((a, b) => Number(isPlayerTrainer(b)) - Number(isPlayerTrainer(a)) || a.name.localeCompare(b.name));
  const toggle = (set: React.Dispatch<React.SetStateAction<string[]>>, id: string) => set(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  const targets = scope === 'trainers' ? partyPokemonOf(trainers, pokemon, chosenTrainers) : pokemon.filter(p => chosenPokemon.includes(p.id));
  const label = `Level up ${targets.length} Pokémon by ${levels}`;

  const levelUp = async () => {
    onStart?.();
    if (!(await showConfirm(`${label}? Each one then shows its level-up (new moves, evolution).`, { title: 'Level up', confirmText: 'Level up' }))) return;
    const writes = await levelUpBatch(targets, p => (Number(p.level) || 1) + levels, campaign?.id);
    await writeAll(writes, onUpdate, label);
  };

  const xpLabel = `Give ${bonusXp.toLocaleString()} XP to ${targets.length} Pokémon`;
  const giveXp = async () => {
    onStart?.();
    if (!(await showConfirm(`${xpLabel}? Any that reach a new level show their level-up.`, { title: 'Bonus XP', confirmText: 'Give XP' }))) return;
    const writes = await experienceWrites(targets, Object.fromEntries(targets.map(p => [p.id, bonusXp])), campaign?.id);
    await writeAll(writes, onUpdate, xpLabel);
  };

  const owned = playerOwnedPokemon(trainers, pokemon);
  const raiseLabel = `Raise party level to ${partyLevel}`;
  const raiseParty = async () => {
    onStart?.();
    const below = owned.filter(p => (Number(p.level) || 1) < partyLevel).length;
    if (!(await showConfirm(`${raiseLabel}? ${below} player Pokémon (party and PC) rise to level ${partyLevel}, each with its level-up.`, { title: 'Raise party level', confirmText: 'Raise' }))) return;
    await onCampaignUpdate?.({ party_level: partyLevel });
    const writes = await levelUpBatch(owned, () => partyLevel, campaign?.id);
    await writeAll(writes, onUpdate, raiseLabel);
  };

  return (
    <div className="space-y-4" data-testid="levels-panel">
      {settings.levelling_mode === 'party_level' && (
        <div className="space-y-2 pb-4 border-b border-[var(--border-subtle)]">
          <Typography variant="label" className="block">Party level: {settings.party_level}</Typography>
          <div className="flex items-center gap-2">
            <Typography component="span" className="text-meta text-[var(--text-subtle)]">New party level</Typography>
            <div className="w-24"><NumberInput aria-label="New party level" min={1} max={100} value={partyLevel} onChange={setPartyLevel} className="tabular-nums" /></div>
          </div>
          <Button variant="primary" fullWidth onClick={raiseParty} disabled={!(partyLevel > settings.party_level) || !onCampaignUpdate}>{raiseLabel}</Button>
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">Or level up some Pokémon by hand:</Typography>
        </div>
      )}
      <div>
        <Typography variant="label" className="mb-1 block">Who levels up</Typography>
        <div className="flex flex-wrap gap-2">
          <ToggleChip pressed={scope === 'trainers'} onClick={() => setScope('trainers')}>Trainers’ parties</ToggleChip>
          <ToggleChip pressed={scope === 'pokemon'} onClick={() => setScope('pokemon')}>Chosen Pokémon</ToggleChip>
        </div>
        {scope === 'trainers' ? (
          <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="Trainers to level up">
            {ordered.map(t => (
              <ToggleChip key={t.id} pressed={chosenTrainers.includes(t.id)} onClick={() => toggle(setChosenTrainers, t.id)}>
                {t.name}{isPlayerTrainer(t) ? '' : ' (NPC)'}
              </ToggleChip>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="Pokémon to level up">
            {ordered.flatMap(t => pokemon.filter(p => p.owner_id === t.id).map(p => (
              <ToggleChip key={p.id} pressed={chosenPokemon.includes(p.id)} onClick={() => toggle(setChosenPokemon, p.id)}>
                {displayName(p.nickname || p.name)} Lv {p.level} ({t.name})
              </ToggleChip>
            )))}
          </div>
        )}
      </div>
      <div>
        <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Levels to add</Typography>
        <div className="w-24"><NumberInput aria-label="Levels to add" min={1} max={99} value={levels} onChange={setLevels} className="tabular-nums" /></div>
      </div>
      {settings.levelling_mode !== 'milestone' && (
        <Typography component="p" className="text-meta text-[var(--text-subtle)]">
          This campaign uses {settings.levelling_mode === 'xp' ? 'game XP' : 'a party level'}; a manual level-up still works.
        </Typography>
      )}
      <Button variant="action" fullWidth onClick={levelUp} disabled={targets.length === 0}>{label}</Button>
      {settings.levelling_mode === 'xp' && (
        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
          <Typography variant="label" className="block">Bonus XP</Typography>
          <div className="w-32"><NumberInput aria-label="Bonus XP" min={1} max={9999999} value={bonusXp} onChange={setBonusXp} className="tabular-nums" /></div>
          <Button variant="primary" fullWidth onClick={giveXp} disabled={targets.length === 0 || !(bonusXp > 0)}>{xpLabel}</Button>
        </div>
      )}
    </div>
  );
};
