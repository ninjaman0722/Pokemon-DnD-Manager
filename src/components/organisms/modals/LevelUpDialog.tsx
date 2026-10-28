import React, { useEffect, useMemo, useState } from 'react';
import type { PokemonInstance } from '../../../schema';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Select } from '../../atoms/Select';
import { Sprite } from '../../atoms/PokemonSprite';
import { displayName } from '../../../utils/slug';
import { movesetAfterChoices, resolveLevelUp, statsAtLevel, type MoveChoice } from '../../../utils/levelUp';
import { fetchEvolutionOptions } from '../../../utils/pokeApi/evolution';
import { levelUpEvolutionReady } from '../../../utils/evolutionRules';
import { calcHp } from '../../../utils/pokemonUtils';
import EvolutionWizardModal, { type EvolveExtras } from './EvolutionWizardModal';

type Trainer = { id: string; name: string; campaign_id?: string; active_party?: (string | null)[]; inventory?: Record<string, any> };

interface DialogProps {
  pokemon: PokemonInstance;
  trainer?: Trainer | null;
  isDM: boolean;
  timeOfDay?: string;
  weather?: string;
  /** Writes the Pokémon (and, for an evolution, the bag items it used). */
  onSave: (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => Promise<void> | void;
  /** A Pokémon an evolution creates (Shedinja); DM only. */
  onAddPokemon?: (record: Record<string, any>) => Promise<void> | void;
  /** Finished (moves chosen, evolution taken or declined). */
  onDone: () => void;
  /** Leave the choice for later (the owner's own screen shows it again). */
  onLater: () => void;
}

const STAT_ROWS: [string, string][] = [['hp', 'HP'], ['attack', 'Attack'], ['defense', 'Defense'], ['special-attack', 'Sp. Atk'], ['special-defense', 'Sp. Def'], ['speed', 'Speed']];

/**
 * The one level-up dialog (TARGET Decisions 10 and 20): whatever raised the level (XP, milestone, party level sync,
 * Rare Candy) stored it with utils/levelUp.ts levelUpWrite; this shows the new stats, each level-up move of every level
 * passed (learn into a free slot, learn in place of a known move, or skip; four moves at most), then offers a level-up
 * evolution through the existing Evolve wizard (decline allowed).
 */
export const LevelUpDialog: React.FC<DialogProps> = ({ pokemon, trainer = null, isDM, timeOfDay = 'day', weather = 'none', onSave, onAddPokemon, onDone, onLater }) => {
  // Kept from the moment it opened: saving the moves clears pending_level_up while the evolution step still shows
  const [pending] = useState(pokemon.pending_level_up);
  const [choices, setChoices] = useState<Record<string, MoveChoice>>({});
  const [step, setStep] = useState<'moves' | 'evolve' | 'wizard'>('moves');
  const [resolved, setResolved] = useState<PokemonInstance | null>(null);
  const [busy, setBusy] = useState(false);
  const name = displayName(pokemon.nickname || pokemon.name);
  const from = Number(pending?.from) || pokemon.level;
  const to = Number(pending?.to) || pokemon.level;
  const moves = pending?.moves || [];
  const before = useMemo(() => statsAtLevel(pokemon, from), [pokemon, from]);
  const after = useMemo(() => statsAtLevel(pokemon, to), [pokemon, to]);

  // Default: learn while there's a free slot, otherwise skip (the trainer picks what to forget)
  useEffect(() => {
    const init: Record<string, MoveChoice> = {};
    moves.forEach((m, i) => { init[m] = movesetAfterChoices(pokemon.moveset, moves, init, i).length < 4 ? 'learn' : 'skip'; });
    setChoices(init);
  }, [pokemon.id, moves.join(',')]);

  const finishMoves = async () => {
    setBusy(true);
    try {
      const updates = resolveLevelUp(pokemon, choices);
      await onSave(pokemon.id, updates);
      const next = { ...pokemon, ...updates } as PokemonInstance;
      setResolved(next);
      const bag = Object.entries(trainer?.inventory || {}).filter(([, v]) => Number((v as any)?.quantity) > 0).map(([k, v]) => (v as any)?.id || k);
      const options = await fetchEvolutionOptions(pokemon.species_id, pokemon.campaign_id).catch(() => []);
      if (levelUpEvolutionReady(options || [], { pokemon: next, timeOfDay, weather, bag })) setStep('evolve');
      else onDone();
    } finally {
      setBusy(false);
    }
  };

  const evolve = async (evolvedData: Partial<PokemonInstance>, extras: EvolveExtras = {}) => {
    await onSave(pokemon.id, evolvedData, extras.consumedItems);
    for (const record of extras.newPokemon || []) await onAddPokemon?.(record);
    onDone();
  };

  if (!pending) return null;
  const current = resolved || pokemon;

  if (step === 'wizard') {
    return (
      <EvolutionWizardModal
        pokemon={current}
        timeOfDay={timeOfDay}
        weather={weather}
        isOpen={true}
        onClose={onDone}
        onEvolve={evolve}
        gender={(current.gender || 'Genderless') as 'Male' | 'Female' | 'Genderless'}
        isShiny={!!current.is_shiny}
        isDM={isDM}
        trainer={trainer}
        canAddPokemon={isDM && !!onAddPokemon}
      />
    );
  }

  return (
    <Modal isOpen={true} onClose={onLater} title={step === 'moves' ? `${name} grew to level ${to}!` : `${name} can evolve`} maxWidth="lg">
      <div className="flex flex-col gap-4" data-testid="level-up-dialog">
        <div className="flex items-center gap-4">
          <div className="size-32 shrink-0 flex items-center justify-center rounded-card bg-[var(--bg-surface)]">
            <Sprite url={current.sprite_url} sprites={current.sprites} name={current.name} speciesId={current.species_id} isShiny={!!current.is_shiny} gender={current.gender} slot="tile" />
          </div>
          <Typography component="p" className="text-body text-[var(--text-core)]">
            Level {from} → {to}{to - from > 1 ? ` (${to - from} levels)` : ''}
          </Typography>
        </div>

        {step === 'moves' && (
          <>
            <Card variant="well" padding="sm">
              <table className="w-full text-body tabular-nums" aria-label="New stats">
                <tbody>
                  {STAT_ROWS.map(([key, label]) => {
                    const b = key === 'hp' ? calcHp(pokemon.base_stats.hp, from) : (before as any)[key];
                    const a = key === 'hp' ? calcHp(pokemon.base_stats.hp, to) : (after as any)[key];
                    return (
                      <tr key={key}>
                        <td className="py-1 text-[var(--text-subtle)]">{label}</td>
                        <td className="py-1 text-right text-[var(--text-subtle)]">{b}</td>
                        <td className="py-1 text-right text-[var(--text-core)]">{a}</td>
                        <td className="py-1 pl-2 w-12 text-right text-[var(--color-leaf-500)]">{a > b ? `+${a - b}` : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>

            {moves.length > 0 ? (
              <div className="flex flex-col gap-2">
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">New moves (a Pokémon knows four at most)</Typography>
                {moves.map((move, i) => {
                  const working = movesetAfterChoices(pokemon.moveset, moves, choices, i);
                  return (
                    <div key={move} className="flex flex-wrap items-center gap-2">
                      <Typography component="span" className="flex-1 min-w-32 text-body text-[var(--text-core)]">{displayName(move)}</Typography>
                      <div className="w-60 max-sm:w-full">
                        <Select aria-label={`Learn ${displayName(move)}`} value={choices[move] ?? 'skip'} onChange={(e) => setChoices(c => ({ ...c, [move]: e.target.value }))}>
                          {working.length < 4 && <option value="learn">Learn it</option>}
                          {working.map(m => <option key={m} value={m}>Forget {displayName(m)} for it</option>)}
                          <option value="skip">Don’t learn it</option>
                        </Select>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Typography component="p" className="text-meta text-[var(--text-subtle)]">No new level-up moves.</Typography>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="action" onClick={onLater} disabled={busy}>Later</Button>
              <Button variant="primary" onClick={finishMoves} disabled={busy}>Done</Button>
            </div>
          </>
        )}

        {step === 'evolve' && (
          <>
            <Typography component="p" className="text-body text-[var(--text-core)]">{name} is ready to evolve. You can stop it, as in the games.</Typography>
            <div className="flex justify-end gap-2">
              <Button variant="action" onClick={onDone}>Not now</Button>
              <Button variant="primary" onClick={() => setStep('wizard')}>Evolve</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

interface HostProps extends Omit<DialogProps, 'pokemon' | 'onDone' | 'onLater' | 'trainer'> {
  /** The Pokémon this screen may resolve (the DM: the campaign's; a player: their own). */
  pokemon: PokemonInstance[];
  trainers?: Trainer[];
}

/** Shows the level-up dialog for each Pokémon with a pending level gain, one at a time. */
export const LevelUpHost: React.FC<HostProps> = ({ pokemon, trainers = [], ...rest }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [later, setLater] = useState<Set<string>>(new Set());
  const waiting = pokemon.filter(p => p.pending_level_up && !later.has(p.id));
  const active = (activeId && pokemon.find(p => p.id === activeId)) || null;
  useEffect(() => { if (!activeId && waiting[0]) setActiveId(waiting[0].id); }, [activeId, waiting.map(p => p.id).join(',')]);
  if (!active) return null;
  return (
    <LevelUpDialog
      key={active.id}
      {...rest}
      pokemon={active}
      trainer={trainers.find(t => t.id === (active as any).owner_id) || null}
      onDone={() => setActiveId(null)}
      onLater={() => { setLater(s => new Set(s).add(active.id)); setActiveId(null); }}
    />
  );
};
