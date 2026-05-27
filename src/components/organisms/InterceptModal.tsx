"use client";

import React, { useState, useEffect } from 'react';
import { Shield } from 'lucide-react';
import { Modal } from '../atoms/Modal';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { Sprite } from '../atoms/PokemonSprite';
import type { Combatant } from './PokemonCombatCard';
import { getTypeMultiplier } from '../../engine/TypeDictionary';
import { calculateBaseRawDamage } from '../../engine/DamageCalculator';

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
  calculatedDamage: number;
  multiplier: number;
}

interface InterceptModalProps {
  intercept: InterceptAction | null;
  allCombatants: Combatant[];
  onResolve: (resolutions: Array<{ targetId: string; resolution: 'miss' | 'hit' | 'crit'; calculatedDamage: number; multiplier: number }>) => void;
}

export const InterceptModal: React.FC<InterceptModalProps> = ({ intercept, allCombatants, onResolve }) => {
  if (!intercept) return null;

  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [targetResolutions, setTargetResolutions] = useState<Record<string, 'miss' | 'hit' | 'crit'>>({});

  useEffect(() => {
    if (intercept) {
      setSelectedTargetIds([intercept.defender.id]);
      setTargetResolutions({ [intercept.defender.id]: 'hit' });
    }
  }, [intercept]);

  const isStab = intercept.attacker.types
    ? intercept.attacker.types.map(t => t.toLowerCase()).includes(intercept.move.type.toLowerCase())
    : false;

  const getAccuracyTarget = (accuracy: number): number => {
    if (accuracy >= 100) return 2; // Hits on 2+ (1 always misses in tabletop)
    if (accuracy >= 95) return 3;
    if (accuracy >= 90) return 4;
    if (accuracy >= 85) return 5;
    if (accuracy >= 80) return 6;
    if (accuracy >= 75) return 7;
    if (accuracy >= 70) return 8;
    if (accuracy >= 50) return 12;
    return Math.max(2, Math.min(20, Math.round(21 - (accuracy / 5))));
  };

  const accTarget = getAccuracyTarget(intercept.move.accuracy ?? 100);

  const getMatchupDescription = (multiplier: number): string => {
    if (multiplier >= 4) return "4.0x Extremely Effective! 🔥🔥";
    if (multiplier >= 2) return "2.0x Super Effective! 🔥";
    if (multiplier === 1) return "1.0x Neutral";
    if (multiplier > 0 && multiplier < 1) return `${multiplier}x Not Very Effective... 🛡️`;
    return "0x Immune! 🛑";
  };

  const possibleTargets = allCombatants.filter(c => c.side === intercept.defender.side && c.current_hp > 0);

  return (
    <Modal
      isOpen={!!intercept}
      onClose={() => onResolve([])}
      maxWidth="lg"
      title={
        <Typography variant="h3" as="h2">
          <Typography variant="body" as="span" className="text-blue-400 font-bold">{intercept.attacker.name}</Typography> is using{' '}
          <span className="text-[var(--text-core)] bg-[var(--bg-raised)] border border-[var(--border-subtle)] px-2 py-0.5 rounded uppercase tracking-wider text-xs font-black mx-1">
            {intercept.move.name.replace(/-/g, ' ')}
          </span>{' '}
          on the battlefield!
        </Typography>
      }
    >
      <div className="space-y-6">
        {/* Attacker Block */}
        <div className="flex gap-4 items-center bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)]">
          <Sprite 
            url={intercept.attacker.sprite_url} 
            name={intercept.attacker.name} 
            isShiny={intercept.attacker.is_shiny}
            gender={intercept.attacker.gender}
            sprites={intercept.attacker.sprites}
            size="lg" 
          />
          <div className="flex-grow">
            <Typography variant="h4" className="font-bold capitalize text-xl">{intercept.attacker.name} (Lv. {intercept.attacker.level})</Typography>
            <div className="flex gap-4 text-xs font-mono opacity-80 mt-1">
              <span>Types: {intercept.attacker.types?.join('/')}</span>
              {isStab && <span className="text-green-400 font-bold">STAB active (1.5x)</span>}
            </div>
          </div>
          <div className="text-right font-sans border-l border-[var(--border-subtle)] pl-4">
            <Typography variant="caption" color="subtle">Move Specs</Typography>
            <Typography variant="body" className="font-bold text-sm uppercase text-[var(--color-brand)]">{intercept.move.type} • {intercept.move.category}</Typography>
            <Typography variant="caption" color="subtle" className="mt-1 block">Power: {intercept.move.power || '—'}</Typography>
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
                  className={`px-3 py-1.5 rounded-lg border-2 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${isChecked ? 'bg-[var(--color-brand)]/20 border-[var(--color-brand)] text-[var(--text-core)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                >
                  <Sprite url={t.sprite_url} name={t.name} isShiny={t.is_shiny} gender={t.gender as any} sprites={t.sprites} size="sm" />
                  <span>{t.name} (Lv. {t.level})</span>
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

              const typeMult = getTypeMultiplier(intercept.move.type, target.types || []);
              const rawDmg = calculateBaseRawDamage(
                intercept.attacker,
                target,
                {
                  category: intercept.move.category,
                  type: intercept.move.type,
                  power: intercept.move.power
                },
                typeMult
              );

              const activeRes = targetResolutions[targetId] || 'hit';

              return (
                <div key={targetId} className="bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-3 flex justify-between items-center gap-4">
                  {/* Left: Combatant info */}
                  <div className="flex items-center gap-3 w-1/3 shrink-0">
                    <Sprite url={target.sprite_url} name={target.name} isShiny={target.is_shiny} gender={target.gender as any} sprites={target.sprites} size="sm" />
                    <div className="overflow-hidden">
                      <Typography variant="body" className="font-bold truncate capitalize">{target.name}</Typography>
                      <Typography variant="caption" color="subtle" className="text-[10px]">Lv. {target.level} • {target.types.join('/')}</Typography>
                    </div>
                  </div>

                  {/* Center: Calculations */}
                  <div className="flex-1 grid grid-cols-2 gap-2 text-xs font-mono text-center px-4 border-l border-r border-[var(--border-subtle)]">
                    <div>
                      <span className="text-[var(--text-subtle)] block text-[10px] uppercase font-bold">Matchup</span>
                      <span className={`block font-bold truncate mt-0.5 ${typeMult > 1 ? 'text-green-400' : typeMult < 1 ? 'text-red-400' : ''}`}>
                        {getMatchupDescription(typeMult)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-subtle)] block text-[10px] uppercase font-bold">Damage Output</span>
                      <span className="block font-black text-sm text-[var(--text-core)] mt-0.5">
                        {activeRes === 'miss' ? '0 (Miss)' : activeRes === 'crit' ? Math.floor(rawDmg * 1.5) : rawDmg}
                      </span>
                    </div>
                  </div>

                  {/* Right: Individual Action toggles */}
                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'miss' }))}
                      className={`px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'miss' ? 'bg-slate-700 border-slate-500 text-white font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                    >
                      Miss
                    </button>
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'hit' }))}
                      className={`px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'hit' ? 'bg-[var(--color-brand)] border-[var(--color-brand)] text-white font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
                    >
                      Hit
                    </button>
                    <button
                      onClick={() => setTargetResolutions(prev => ({ ...prev, [targetId]: 'crit' }))}
                      className={`px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-all ${activeRes === 'crit' ? 'bg-red-600 border-red-500 text-white font-extrabold' : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-subtle)] hover:opacity-80'}`}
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
        <div className="border-t border-[var(--border-subtle)] pt-6">
          <Typography variant="label" color="warning" className="text-center mb-4 flex flex-col items-center justify-center gap-1 font-sans">
            <span className="flex items-center gap-2 text-orange-400 font-black tracking-wider text-base uppercase">
              <Shield size={18}/> Awaiting DM Dice Roll Resolution
            </span>
            <span className="text-xl text-cyan-400 font-extrabold mt-1">
              🎲 ROLL TARGET: Roll a {accTarget}+ on d20 to Hit!
            </span>
            <span className="text-xs text-[var(--text-subtle)] opacity-80 mt-0.5">
              🎯 CRITICAL RANGE: Crits on a natural 20
            </span>
          </Typography>
          
          <div className="flex gap-4">
            <Button variant="action" onClick={() => onResolve([])} className="flex-1 py-4 text-lg">
              Cancel
            </Button>
            <Button 
              variant="primary" 
              onClick={() => {
                const results = selectedTargetIds.map(targetId => {
                  const target = allCombatants.find(c => c.id === targetId)!;
                  const typeMult = getTypeMultiplier(intercept.move.type, target.types || []);
                  const rawDmg = calculateBaseRawDamage(
                    intercept.attacker,
                    target,
                    {
                      category: intercept.move.category,
                      type: intercept.move.type,
                      power: intercept.move.power
                    },
                    typeMult
                  );
                  return {
                    targetId,
                    resolution: targetResolutions[targetId] || 'hit',
                    calculatedDamage: rawDmg,
                    multiplier: typeMult
                  };
                });
                onResolve(results);
              }}
              className="flex-1 py-4 text-lg font-bold bg-gradient-to-r from-[var(--color-brand)] to-blue-400 border-none relative overflow-hidden group shadow-lg shadow-blue-900/20"
            >
              Apply Action Resolutions
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
