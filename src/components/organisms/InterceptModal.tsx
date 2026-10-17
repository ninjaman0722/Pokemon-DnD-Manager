"use client";

import React, { useState, useEffect } from 'react';
import { Shield } from 'lucide-react';
import { Modal } from '../atoms/Modal';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { Sprite } from '../atoms/PokemonSprite';
import { Input } from '../atoms/Input';
import type { Combatant } from './PokemonCombatCard';
import { calculateAttackDamage } from '../../engine/DamageCalculator';
import { DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from '../../engine/rolls';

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

  const isStab = intercept.attacker.types
    ? intercept.attacker.types.map(t => t.toLowerCase()).includes(intercept.move.type.toLowerCase())
    : false;



  const getMatchupDescription = (multiplier: number): string => {
    if (multiplier >= 4) return "4.0x Extremely Effective! 🔥🔥";
    if (multiplier >= 2) return "2.0x Super Effective! 🔥";
    if (multiplier === 1) return "1.0x Neutral";
    if (multiplier > 0 && multiplier < 1) return `${multiplier}x Not Very Effective... 🛡️`;
    return "0x Immune! 🛑";
  };

  const possibleTargets = allCombatants.filter(c => c.side === intercept.defender.side && c.current_hp > 0);
  const calcState = { battleEngine: { weather: fieldEffects?.weather || 'Clear', terrain: fieldEffects?.terrain || '', combatants: allCombatants } };

  const damageAt = (target: Combatant, roll: number) =>
    calculateAttackDamage(intercept.attacker, target, intercept.move, targetResolutions[target.id] === 'crit', calcState, roll / 100);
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

  return (
    <Modal
      isOpen={!!intercept}
      onClose={() => onResolve([])}
      maxWidth="lg"
      title={
        <Typography variant="h3" as="h2">
          <strong className="text-[var(--color-primary)] font-bold">{intercept.attacker.name}</strong> is using{' '}
          <strong className="text-[var(--text-core)] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-2 py-0.5 rounded uppercase tracking-wider text-xs font-black mx-1">
            {intercept.move.name.replace(/-/g, ' ')}
          </strong>{' '}
          on the battlefield!
        </Typography>
      }
    >
      <div className="space-y-6">
        {/* Attacker Block */}
        <div className="flex gap-4 items-center bg-gradient-to-r from-[var(--bg-surface)] to-[var(--bg-panel)] p-4 rounded-xl border border-[var(--border-subtle)] shadow-[var(--shadow-card)]">
          <Sprite 
            url={intercept.attacker.sprite_url} 
            name={intercept.attacker.name} 
            isShiny={intercept.attacker.is_shiny}
            gender={intercept.attacker.gender}
            sprites={intercept.attacker.sprites}
            slot="tile" 
          />
          <div className="flex-grow">
            <Typography variant="h4" className="font-black capitalize text-2xl drop-shadow-md text-[var(--color-primary)]">{intercept.attacker.name} <strong className="text-sm font-normal text-[var(--text-core)] font-mono">(Lv. {intercept.attacker.level})</strong></Typography>
            <div className="flex gap-4 text-xs font-mono opacity-80 mt-1">
              <Typography component="span" className="bg-[var(--bg-surface)] px-2 py-0.5 rounded border border-[var(--border-subtle)] shadow-inner">Types: {intercept.attacker.types?.join('/')}</Typography>
              {isStab && <Typography component="span" className="text-[var(--color-success)] font-bold bg-[var(--color-success)]/50 px-2 py-0.5 rounded border border-[var(--color-success)]/50">STAB active (1.5x)</Typography>}
            </div>
          </div>
          <div className="text-right font-sans border-l border-[var(--border-subtle)] pl-4">
            <Typography variant="caption" color="subtle" className="tracking-widest uppercase font-black text-[10px]">Move Specs</Typography>
            <Typography variant="body" className="font-black text-sm uppercase text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2 py-1 rounded mt-1 border border-[var(--color-primary)]/20">{intercept.move.type} • {intercept.move.category}</Typography>
            <Typography variant="caption" color="subtle" className="mt-1 block font-mono">Power: {intercept.move.power || '—'}</Typography>
          </div>
        </div>

        {/* Target Selector row */}
        <div className="space-y-2">
          <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-wider">
            Targets (Toggle to add additional targets for AoE)
          </Typography>
          <div className="flex flex-wrap gap-2">
            {possibleTargets.map(t => {
              const isChecked = selectedTargetIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => {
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
                  }}
                  className={`px-3 py-1.5 rounded-lg border-2 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${isChecked ? 'bg-[var(--color-primary)]/20 border-[var(--color-primary)] text-[var(--text-core)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                >
                  <Sprite url={t.sprite_url} name={t.name} isShiny={t.is_shiny} gender={t.gender as any} sprites={t.sprites} slot="icon" />
                  <Typography component="span">{t.name} (Lv. {t.level})</Typography>
                </button>
              );
            })}
          </div>
        </div>

        {/* Individual Calculations & Resolution Grid */}
        <div className="space-y-3">
          <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-wider block border-b border-[var(--border-subtle)] pb-1">
            Calculations & Dice Roll Resolutions
          </Typography>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
            {selectedTargetIds.map(targetId => {
              const target = allCombatants.find(c => c.id === targetId);
              if (!target) return null;

              const activeRes = targetResolutions[targetId] || 'hit';
              const roll = enteredRoll(targetId);
              const { damage, multiplier: typeMult } = damageAt(target, roll ?? DAMAGE_ROLL_MAX);
              const damageText = !needsRoll(target) || roll !== undefined ? String(damage) : `${damageAt(target, DAMAGE_ROLL_MIN).damage}–${damage}`;

              return (
                <div key={targetId} className="bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-3 flex justify-between items-center gap-4">
                  {/* Left: Combatant info */}
                  <div className="flex items-center gap-3 w-1/3 shrink-0">
                    <Sprite url={target.sprite_url} name={target.name} isShiny={target.is_shiny} gender={target.gender as any} sprites={target.sprites} slot="icon" />
                    <div className="overflow-hidden">
                      <Typography variant="body" className="font-bold truncate capitalize">{target.name}</Typography>
                      <Typography variant="caption" color="subtle" className="text-[10px]">Lv. {target.level} • {target.types.join('/')}</Typography>
                    </div>
                  </div>

                  {/* Center: Calculations */}
                  <div className="flex-1 grid grid-cols-2 gap-2 text-xs font-mono text-center px-4 border-l border-r border-[var(--border-subtle)]">
                    <div>
                      <Typography component="span" className="text-[var(--text-subtle)] block text-[10px] uppercase font-bold">Matchup</Typography>
                      <Typography component="span" className={`block font-bold truncate mt-0.5 ${typeMult > 1 ? 'text-[var(--color-success)]' : typeMult < 1 ? 'text-[var(--color-danger)]' : ''}`}>
                        {getMatchupDescription(typeMult)}
                      </Typography>
                    </div>
                    <div>
                      <Typography component="span" className="text-[var(--text-subtle)] block text-[10px] uppercase font-bold">Damage Output</Typography>
                      <Typography component="span" className="block font-black text-sm text-[var(--text-core)] mt-0.5">
                        {activeRes === 'miss' ? '0 (Miss)' : damageText}
                      </Typography>
                    </div>
                  </div>

                  {/* Right: Individual Action toggles, and the damage roll */}
                  <div className="flex gap-1 shrink-0 flex-wrap justify-end items-center">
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
                          className: 'tabular-nums text-xs',
                          title: 'Roll for damage (85–100)',
                          'aria-label': `Damage roll on ${target.name} (${DAMAGE_ROLL_MIN}–${DAMAGE_ROLL_MAX})`,
                        } }}
                        className="w-24"
                      />
                    )}
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'miss' }))}
                      className={`min-h-[44px] px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'miss' ? 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-white font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                    >
                      Miss
                    </button>
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'hit' }))}
                      className={`min-h-[44px] px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'hit' ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-on-primary)] font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                    >
                      Hit
                    </button>
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'crit' }))}
                      className={`min-h-[44px] px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'crit' ? 'bg-[var(--color-danger)] border-[var(--color-danger)] text-white font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                    >
                      Crit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer actions */}
        <div className="border-t border-[var(--border-subtle)] pt-6 mt-4">
          <div className="bg-[var(--bg-surface)]/80 rounded-xl border border-highlight-500/30 p-4 mb-6 shadow-[var(--shadow-card)] relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-highlight-500 shadow-[var(--shadow-card)]"></div>
            <Typography variant="label" color="warning" className="text-center flex flex-col items-center justify-center gap-1 font-sans relative z-10">
              <strong className="flex items-center gap-2 text-ember-400 font-black tracking-widest text-sm uppercase mb-1">
                <Shield size={16}/> Action Resolution Required
              </strong>
              <strong className="text-2xl text-highlight-400 font-black drop-shadow-[var(--shadow-card)]">
                🎯 Move Accuracy: {intercept.move.accuracy ?? 100}%
              </strong>
            </Typography>
          </div>
          
          <div className="flex gap-4">
            <Button variant="action" onClick={() => onResolve([])} className="flex-1 py-4 text-lg">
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
              className="flex-1 py-4 text-lg font-bold bg-gradient-to-r from-[var(--color-primary)] to-ocean-400 border-none relative overflow-hidden group shadow-lg shadow-[var(--shadow-card)]/20"
            >
              {missingRolls ? 'Roll for damage first (85–100)' : 'Apply Action Resolutions'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
