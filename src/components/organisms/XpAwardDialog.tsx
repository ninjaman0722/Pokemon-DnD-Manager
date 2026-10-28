import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../atoms/Modal';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Checkbox } from '../atoms/Checkbox';
import { NumberInput } from '../atoms/NumberInput';
import { showAlert } from '../../store/zustand/useDialogStore';
import { displayName } from '../../utils/slug';
import { xpAwards, type XpFoe, type XpRecipient } from '../../utils/experience';
import { fetchExperienceData } from '../../utils/pokeApi/experience';
import { experienceWrites } from '../../utils/levelling';
import type { PokemonInstance } from '../../schema';

interface Props {
  battle: { foes: XpFoe[]; recipients: XpRecipient[] };
  pokemon: PokemonInstance[];
  campaignId?: string;
  onUpdate: (id: string, updates: Partial<PokemonInstance>) => Promise<unknown>;
  onClose: (given: boolean) => void;
}

/**
 * End battle in XP mode (TARGET Decision 10): the defeated foes (level and base experience, editable), each player
 * Pokémon's experience from the Gen VII+ formula (utils/experience.ts), a bonus field per Pokémon, then Give XP.
 * Pokémon that reach a new level get the level-up dialog.
 */
export const XpAwardDialog: React.FC<Props> = ({ battle, pokemon, campaignId, onUpdate, onClose }) => {
  const [baseExp, setBaseExp] = useState<Record<string, number>>({});
  const [battled, setBattled] = useState<Record<string, boolean>>(() => Object.fromEntries(battle.recipients.map(r => [r.id, r.participated])));
  const [bonus, setBonus] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all(battle.foes.map(async f => [f.id, (await fetchExperienceData(f.species_id).catch(() => ({ base_experience: 0 }))).base_experience] as const))
      .then(entries => { if (live) setBaseExp(b => ({ ...Object.fromEntries(entries), ...b })); });
    return () => { live = false; };
  }, [battle.foes.map(f => f.id).join(',')]);

  const computed = useMemo(() => xpAwards(
    battle.foes.map(f => ({ level: f.level, baseExp: baseExp[f.id] ?? 0 })),
    battle.recipients.map(r => {
      const p = pokemon.find(x => x.id === r.id);
      return { ...r, participated: !!battled[r.id], held_item_id: p?.held_item_id, friendship: p?.friendship };
    }),
  ), [battle, baseExp, battled, pokemon]);

  const total = (id: string) => (computed[id] || 0) + (bonus[id] || 0);

  const give = async () => {
    setBusy(true);
    try {
      const amounts = Object.fromEntries(battle.recipients.map(r => [r.id, total(r.id)]));
      const writes = await experienceWrites(pokemon.filter(p => amounts[p.id] > 0), amounts, campaignId);
      const results = await Promise.allSettled(writes.map(w => onUpdate(w.id, w.updates)));
      const failed = results.filter(r => r.status === 'rejected').length;
      if (failed) await showAlert(`${failed} Pokémon could not be saved; try again.`, 'Not finished');
      onClose(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={() => onClose(false)} title="Experience" maxWidth="lg">
      <div className="flex flex-col gap-4" data-testid="xp-award-dialog">
        <div className="flex flex-col gap-2">
          <Typography component="span" className="text-meta text-[var(--text-subtle)]">Defeated ({battle.foes.length})</Typography>
          {battle.foes.length === 0 && <Typography component="p" className="text-body text-[var(--text-subtle)]">No foe fainted. You can still give bonus XP below.</Typography>}
          {battle.foes.map(f => (
            <Card key={f.id} variant="well" padding="sm" className="flex flex-wrap items-center gap-2">
              <Typography component="span" className="flex-1 min-w-32 text-body text-[var(--text-core)]">{displayName(f.name)} Lv {f.level}</Typography>
              <Typography component="span" className="text-meta text-[var(--text-subtle)]">Base exp.</Typography>
              <div className="w-24">
                <NumberInput aria-label={`${displayName(f.name)} base experience`} min={0} max={9999} value={baseExp[f.id] ?? 0}
                  onChange={(v) => setBaseExp(b => ({ ...b, [f.id]: v }))} className="tabular-nums" />
              </div>
            </Card>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <Typography component="span" className="text-meta text-[var(--text-subtle)]">Experience (Exp. Share: party Pokémon that didn’t battle get half; fainted ones get none)</Typography>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_3.5rem_6rem] items-center gap-x-2 gap-y-2">
            <Typography component="span" className="col-start-3 text-right text-label uppercase text-[var(--text-subtle)]">XP</Typography>
            <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">Bonus</Typography>
            {battle.recipients.map(r => (
              <React.Fragment key={r.id}>
                <Typography component="span" className="truncate text-body text-[var(--text-core)]">
                  {displayName(r.name)} Lv {r.level}{r.fainted ? ' (fainted)' : ''}
                </Typography>
                <div className="flex items-center">
                  <Checkbox id={`battled-${r.id}`} checked={!!battled[r.id]} onChange={(e) => setBattled(b => ({ ...b, [r.id]: e.target.checked }))} />
                  <label htmlFor={`battled-${r.id}`} className="text-meta text-[var(--text-subtle)] cursor-pointer select-none pr-1">Battled</label>
                </div>
                <Typography component="span" className="text-right text-body tabular-nums text-[var(--text-core)]" aria-label={`${displayName(r.name)} formula XP`}>{computed[r.id] || 0}</Typography>
                <NumberInput aria-label={`${displayName(r.name)} bonus XP`} min={0} max={9999999} value={bonus[r.id] || 0}
                  onChange={(v) => setBonus(b => ({ ...b, [r.id]: v }))} className="tabular-nums" />
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="action" onClick={() => onClose(false)} disabled={busy}>Skip</Button>
          <Button variant="primary" onClick={give} disabled={busy || battle.recipients.every(r => total(r.id) <= 0)}>Give XP</Button>
        </div>
      </div>
    </Modal>
  );
};
