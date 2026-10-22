"use client";

import React, { useState, useEffect } from 'react';
import { Modal } from '../atoms/Modal';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { Sprite } from '../atoms/PokemonSprite';
import { Input } from '../atoms/Input';
import { Card } from '../atoms/Card';
import { Tag } from '../atoms/Tag';
import { TypeBadge } from '../atoms/TypeBadge';
import { ToggleChip } from '../molecules/FormSection';
import type { Combatant } from './PokemonCombatCard';
import { calculateAttackDamage } from '../../engine/DamageCalculator';
import { DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from '../../engine/rolls';
import { displayName, pokemonName } from '../../utils/slug';

export interface InterceptAction {
  attacker: Combatant;
  defender: Combatant;
  move: { 
    name: string; 
    power: number; 
    type: string; 
    category: string;
    accuracy?: number;
  };
}

interface InterceptModalProps {
  intercept: InterceptAction | null;
  allCombatants: Combatant[];
  /** The session's field (weather, terrain), so the damage matches the resolver's. */
  fieldEffects?: { weather?: string; terrain?: string };
  /** calculatedDamage already includes the critical-hit multiplier. */
  onResolve: (resolutions: Array<{ targetId: string; resolution: 'miss' | 'hit' | 'crit'; calculatedDamage: number; multiplier: number }>) => void;
}

const OUTCOMES = [
  { value: 'miss', label: 'Miss' },
  { value: 'hit', label: 'Hit' },
  { value: 'crit', label: 'Crit' },
] as const;

export const InterceptModal: React.FC<InterceptModalProps> = ({ intercept, allCombatants, fieldEffects, onResolve }) => {
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [targetResolutions, setTargetResolutions] = useState<Record<string, 'miss' | 'hit' | 'crit'>>({});
  // The table's damage roll (85-100) per target, as typed
  const [damageRolls, setDamageRolls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (intercept) {
      setSelectedTargetIds([intercept.defender.id]);
      setTargetResolutions({ [intercept.defender.id]: 'hit' });
      setDamageRolls({});
    }
  }, [intercept]);

  if (!intercept) return null;

  const { attacker, move } = intercept;
  const isStab = attacker.types
    ? attacker.types.map(t => t.toLowerCase()).includes(move.type.toLowerCase())
    : false;

  const matchup = (multiplier: number): string => {
    if (multiplier === 0) return 'Immune';
    if (multiplier > 1) return `x${multiplier} Super Effective`;
    if (multiplier < 1) return `x${multiplier} Not Effective`;
    return 'x1 Neutral';
  };

  const possibleTargets = allCombatants.filter(c => c.side === intercept.defender.side && c.current_hp > 0);
  const calcState = { battleEngine: { weather: fieldEffects?.weather || 'Clear', terrain: fieldEffects?.terrain || '', combatants: allCombatants } };

  const damageAt = (target: Combatant, roll: number) =>
    calculateAttackDamage(attacker, target, move, targetResolutions[target.id] === 'crit', calcState, roll / 100);
  const enteredRoll = (targetId: string): number | undefined => {
    const n = Number(damageRolls[targetId]);
    return damageRolls[targetId] && Number.isInteger(n) && n >= DAMAGE_ROLL_MIN && n <= DAMAGE_ROLL_MAX ? n : undefined;
  };
  /** A hit whose damage depends on the roll needs the DM's number before it can be applied. */
  const needsRoll = (target: Combatant) =>
    (targetResolutions[target.id] || 'hit') !== 'miss' && damageAt(target, DAMAGE_ROLL_MIN).damage !== damageAt(target, DAMAGE_ROLL_MAX).damage;
  const missingRolls = selectedTargetIds.some(id => {
    const t = allCombatants.find(c => c.id === id);
    return t && needsRoll(t) && enteredRoll(id) === undefined;
  });

  const toggleTarget = (t: Combatant, isChecked: boolean) => {
    if (isChecked) {
      if (selectedTargetIds.length > 1) {
        setSelectedTargetIds(prev => prev.filter(id => id !== t.id));
        const nextRes = { ...targetResolutions };
        delete nextRes[t.id];
        setTargetResolutions(nextRes);
      }
    } else {
      setSelectedTargetIds(prev => [...prev, t.id]);
      setTargetResolutions(prev => ({ ...prev, [t.id]: 'hit' }));
    }
  };

  return (
    <Modal
      isOpen={!!intercept}
      onClose={() => onResolve([])}
      maxWidth="2xl"
      title={`${pokemonName(attacker)} uses ${displayName(move.name)}`}
    >
      <div className="flex flex-col gap-6">
        {/* The attacker and the move */}
        <div className="flex items-center gap-4">
          <div className="size-32 sm:size-36 shrink-0 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="size-full p-1 flex items-center justify-center">
              <Sprite url={attacker.sprite_url} name={attacker.name} isShiny={attacker.is_shiny} gender={attacker.gender} sprites={attacker.sprites} slot="hero" className="size-full" />
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <Typography component="h3" className="text-card text-[var(--text-core)] truncate">{pokemonName(attacker)}</Typography>
            <div className="flex flex-wrap items-center gap-1">
              <Tag className="tabular-nums">Lv {attacker.level}</Tag>
              {(attacker.types || []).map(t => <TypeBadge key={t} type={t} />)}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Typography component="span" className="text-label uppercase text-[var(--text-subtle)] mr-1">Move</Typography>
              <TypeBadge type={move.type} />
              <Tag>{displayName(move.category)}</Tag>
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">
                {move.power ? `${move.power} power` : 'No power'}
              </Typography>
              {isStab && <Tag className="text-[var(--color-success)]">STAB x1.5</Tag>}
            </div>
          </div>
        </div>

        {/* The accuracy the table rolls against */}
        <Card variant="well" padding="md" className="flex items-center justify-between gap-4 !border-[var(--color-primary)]">
          <div className="min-w-0">
            <Typography component="p" className="text-label uppercase text-[var(--text-subtle)]">Roll for accuracy</Typography>
            <Typography component="p" className="text-body text-[var(--text-core)]">Pick Miss, Hit or Crit for each target below</Typography>
          </div>
          <Typography component="p" className="text-title font-bold tabular-nums text-[var(--text-core)] shrink-0">{move.accuracy ?? 100}%</Typography>
        </Card>

        {/* Targets: the defender, plus more for a spread move */}
        <div>
          <Typography component="p" className="text-label uppercase text-[var(--text-subtle)] mb-1" id="intercept-targets-label">Targets</Typography>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="intercept-targets-label">
            {possibleTargets.map(t => {
              const isChecked = selectedTargetIds.includes(t.id);
              return (
                <ToggleChip key={t.id} pressed={isChecked} onClick={() => toggleTarget(t, isChecked)} className="!min-h-11 pl-1">
                  <Sprite url={t.sprite_url} name={t.name} isShiny={t.is_shiny} gender={t.gender as any} sprites={t.sprites} slot="icon" />
                  {pokemonName(t)} <Typography component="span" className="tabular-nums font-normal">Lv {t.level}</Typography>
                </ToggleChip>
              );
            })}
          </div>
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">Add more targets for a spread move.</Typography>
        </div>

        {/* One row per target: matchup, damage, the damage roll and the outcome */}
        <ul className="flex flex-col gap-2">
          {selectedTargetIds.map(targetId => {
            const target = allCombatants.find(c => c.id === targetId);
            if (!target) return null;

            const activeRes = targetResolutions[targetId] || 'hit';
            const roll = enteredRoll(targetId);
            const { damage, multiplier: typeMult } = damageAt(target, roll ?? DAMAGE_ROLL_MAX);
            const damageText = !needsRoll(target) || roll !== undefined ? String(damage) : `${damageAt(target, DAMAGE_ROLL_MIN).damage}–${damage}`;

            return (
              <li key={targetId}>
                <Card variant="well" padding="sm" className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <Sprite url={target.sprite_url} name={target.name} isShiny={target.is_shiny} gender={target.gender as any} sprites={target.sprites} slot="icon" />
                    <div className="flex-1 min-w-0">
                      <Typography component="p" className="text-body font-semibold text-[var(--text-core)] truncate">{pokemonName(target)}</Typography>
                      <Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)]">Lv {target.level} · {(target.types || []).map(displayName).join(' / ')}</Typography>
                    </div>
                    <div className="text-right shrink-0">
                      <Typography component="p" className="text-label uppercase text-[var(--text-subtle)]">Damage</Typography>
                      <Typography component="p" className="text-card tabular-nums text-[var(--text-core)]">
                        {activeRes === 'miss' ? '0 (Miss)' : damageText}
                      </Typography>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Tag className={typeMult > 1 ? 'text-[var(--color-success)]' : typeMult < 1 ? 'text-[var(--color-danger)]' : ''}>{matchup(typeMult)}</Tag>
                    {needsRoll(target) && (
                      <Input
                        type="number"
                        fullWidth={false}
                        min={DAMAGE_ROLL_MIN}
                        max={DAMAGE_ROLL_MAX}
                        placeholder={`${DAMAGE_ROLL_MIN}–${DAMAGE_ROLL_MAX}`}
                        value={damageRolls[targetId] ?? ''}
                        onChange={e => setDamageRolls(prev => ({ ...prev, [targetId]: e.target.value }))}
                        slotProps={{ htmlInput: {
                          inputMode: 'numeric',
                          className: 'tabular-nums',
                          title: 'Roll for damage (85–100)',
                          'aria-label': `Damage roll on ${target.name} (${DAMAGE_ROLL_MIN}–${DAMAGE_ROLL_MAX})`,
                        } }}
                        className="w-28"
                      />
                    )}
                    <div className="flex gap-2 ml-auto" role="group" aria-label={`Outcome on ${pokemonName(target)}`}>
                      {OUTCOMES.map(o => (
                        <ToggleChip key={o.value} pressed={activeRes === o.value} onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: o.value }))} className="min-w-11 !min-h-11">
                          {o.label}
                        </ToggleChip>
                      ))}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>

        <div className="flex gap-2 pt-4 border-t border-[var(--border-subtle)]">
          <Button variant="action" onClick={() => onResolve([])} className="flex-1">
            Cancel
          </Button>
          <Button 
            variant="primary" 
            disabled={missingRolls}
            onClick={() => {
              const results = selectedTargetIds.map(targetId => {
                const target = allCombatants.find(c => c.id === targetId)!;
                const resolution = targetResolutions[targetId] || 'hit';
                const { damage, multiplier } = damageAt(target, enteredRoll(targetId) ?? DAMAGE_ROLL_MAX);
                return {
                  targetId,
                  resolution,
                  calculatedDamage: damage,
                  multiplier
                };
              });
              onResolve(results);
            }}
            className="flex-1"
          >
            {missingRolls ? 'Roll for damage first (85–100)' : 'Apply results'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
