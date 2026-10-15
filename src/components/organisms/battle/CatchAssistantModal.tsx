import React, { useState } from 'react';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Sprite } from '../../atoms/PokemonSprite';
import { Checkbox } from '../../atoms/Checkbox';
import { calculateCatchMechanics } from '../../../utils/catchFormula';
import { ballCatch, ballLabel, ballSituations, catchBalls } from '../../../engine/catching';
import type { Combatant } from '../PokemonCombatCard';

interface CatchAssistantModalProps {
  isOpen: boolean;
  activeCatch: Combatant | null;
  onClose: () => void;
  selectedBall: string;
  setSelectedBall: (ball: string) => void;
  selectedCapturer: string;
  setSelectedCapturer: (capturer: string) => void;
  combatants: Combatant[];
  handleCaptureSuccess: (activeCatch: Combatant, selectedCapturer: string) => void;
  /** The battle's round (Quick Ball, Timer Ball). */
  round?: number;
}

export const CatchAssistantModal: React.FC<CatchAssistantModalProps> = ({
  isOpen,
  activeCatch,
  onClose,
  selectedBall,
  setSelectedBall,
  selectedCapturer,
  setSelectedCapturer,
  combatants,
  handleCaptureSuccess,
  round = 1,
}) => {
  // Situations the app doesn't track, ticked by the DM (Dive Ball: In or On Water; check_catch_situation)
  const [situations, setSituations] = useState<string[]>([]);
  if (!activeCatch) return null;

  const getStatusBonus = () => {
    if (!activeCatch.status_conditions || activeCatch.status_conditions.length === 0) return 1.0;
    const cond = activeCatch.status_conditions[0];
    const statusType = (cond.type || cond || '').toLowerCase();
    if (['asleep', 'frozen', 'sleep', 'freeze'].includes(statusType)) return 2.5;
    if (['paralyzed', 'poisoned', 'badly poisoned', 'burned', 'paralysis', 'poison', 'bad_poison', 'burn'].includes(statusType)) return 1.5;
    return 1.0;
  };

  const activeCatchAny = activeCatch as any;

  // The ball's catch data are its on_catch_attempt rules (official or the campaign's own balls). The thrower's Pokémon
  // is the capturer's active one (Level Ball, Love Ball), else the first on the player side.
  const players = combatants.filter(c => c.side === 'player');
  const thrower = players.find(c => c.owner_id === selectedCapturer) || players[0];
  const throwSituation = { thrower, round, situations };
  const ball = ballCatch(selectedBall, activeCatch, combatants, throwSituation);
  const askSituations = ballSituations(selectedBall);

  const catchRate = activeCatchAny.catch_rate || (30 - (activeCatchAny.tabletop_mechanics?.catch_dc_base ?? 15)) * 10;

  const results = calculateCatchMechanics({
    hpMax: activeCatchAny.max_hp || 100,
    hpCurrent: activeCatchAny.current_hp !== undefined ? activeCatchAny.current_hp : (activeCatchAny.max_hp || 100),
    baseCatchRate: catchRate,
    ballBonus: ball.multiplier,
    rateModifier: ball.rateModifier,
    autoCatch: ball.autoCatch,
    statusBonus: getStatusBonus(),
    isShiny: !!activeCatchAny.is_shiny,
    additionalModifier: 0
  });

  const rollTarget = Math.max(1, results.baseDC - results.playerModifier);
  const isAuto = results.isAutoCatch;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        <Typography variant="h3" as="h2">
          🔴 Tabletop Catching Assistant: <strong className="text-[var(--color-danger)] font-bold">{activeCatch.name}</strong>
        </Typography>
      }
    >
      <div className="space-y-6">
        <div className="flex gap-6 items-center bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)]">
          <Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} size="lg" />
          <div className="flex-grow flex-1 space-y-1">
            <Typography variant="h4" className="capitalize font-bold text-xl">{activeCatch.name} (Lv. {activeCatch.level})</Typography>
            <div className="flex gap-4 text-xs font-mono opacity-80">
              <Typography component="span">HP: {activeCatch.current_hp}/{activeCatch.max_hp} ({Math.round((activeCatch.current_hp/activeCatch.max_hp)*100)}%)</Typography>
              <Typography component="span">Status: {activeCatch.status_conditions?.[0]?.type || 'None'}</Typography>
            </div>
          </div>
        </div>

        {/* Calculations Panel */}
        <div className="grid grid-cols-2 gap-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-4 relative text-center">
          <div className="text-right border-r border-[var(--border-subtle)] pr-4 space-y-1 text-sm">
            <Typography variant="caption" color="subtle">Base Catch DC</Typography>
            <Typography variant="caption" color="subtle">HP Modifier</Typography>
            <Typography variant="caption" color="subtle">Status Modifier</Typography>
            <Typography variant="caption" color="subtle">Ball Modifier</Typography>
          </div>
          <div className="text-left pl-0 space-y-1 font-mono text-sm">
            <Typography variant="body" className="font-bold">{activeCatch.tabletop_mechanics?.catch_dc_base ?? 15}</Typography>
            <Typography variant="body" className={`font-bold ${((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? 'text-[var(--color-success)]' : 'text-[var(--text-core)]'}`}>
              {((activeCatch.current_hp/activeCatch.max_hp)*100) <= 5 ? '-8 (Critical HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? '-5 (Low HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 50 ? '-2 (Half HP)' : '+0'}
            </Typography>
            <Typography variant="body" className={`font-bold ${activeCatch.status_conditions?.length ? 'text-[var(--color-success)]' : 'text-[var(--text-core)]'}`}>
              {activeCatch.status_conditions?.length 
                ? ['asleep', 'frozen'].includes(activeCatch.status_conditions[0].type.toLowerCase()) ? '-5 (Sleep/Freeze)' : '-2 (Status)'
                : '+0'}
            </Typography>
            <Typography variant="body" className="font-bold text-[var(--color-success)]">
              {ball.autoCatch ? 'Auto-Catch' : `x${+ball.multiplier.toFixed(2)}${ball.rateModifier ? ` (rate ${ball.rateModifier > 0 ? '+' : ''}${ball.rateModifier})` : ''} (${ballLabel(selectedBall)})`}
            </Typography>
          </div>
        </div>

        {/* Selector inputs */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Typography variant="label" className="mb-1 block font-bold text-xs">Select Pokeball</Typography>
            <Select
              value={selectedBall}
              onChange={(e) => setSelectedBall(e.target.value)}
              className="font-bold text-sm w-full"
            >
              {catchBalls().map(id => {
                const b = ballCatch(id, activeCatch, combatants, throwSituation);
                return (
                  <option key={id} value={id} className="bg-[var(--bg-panel)] font-sans">
                    {ballLabel(id)} ({b.autoCatch ? 'Auto-Catch' : `x${+b.multiplier.toFixed(2)}`})
                  </option>
                );
              })}
            </Select>
          </div>
          <div>
            <Typography variant="label" className="mb-1 block font-bold text-xs">Select Capturer</Typography>
            <Select
              value={selectedCapturer}
              onChange={(e) => setSelectedCapturer(e.target.value)}
              className="font-bold text-sm w-full"
            >
              <option value="" disabled className="bg-[var(--bg-panel)] font-sans text-[var(--text-core)]">Select Trainer...</option>
              {Array.from(new Set(combatants.filter(c => c.side === 'player').map(c => c.owner_id))).map(ownerId => {
                const cb = combatants.find(c => c.owner_id === ownerId);
                return (
                  <option key={ownerId} value={ownerId} className="bg-[var(--bg-panel)] font-sans">
                    🧑 {cb?.original_trainer || 'Trainer'} ({cb?.name || 'Party'})
                  </option>
                );
              })}
            </Select>
          </div>
        </div>

        {askSituations.length > 0 && (
          <div className="flex flex-wrap gap-4" aria-label="Ball situations">
            {askSituations.map(s => (
              <label key={s} className="flex items-center gap-1 min-h-[44px]">
                <Checkbox checked={situations.includes(s)} inputProps={{ 'aria-label': s }}
                  onChange={(e) => setSituations(prev => e.target.checked ? [...prev, s] : prev.filter(x => x !== s))} />
                <Typography component="span">{s}</Typography>
              </label>
            ))}
          </div>
        )}

        {/* Target DC Display */}
        <div className="border-t border-[var(--border-subtle)] pt-6 text-center">
          {isAuto ? (
            <Typography variant="h2" className="text-arcane-400 font-extrabold uppercase animate-pulse">Guaranteed Auto-Catch! 🌟</Typography>
          ) : (
            <Typography variant="h2" className="text-frost-400 font-black">
              🎲 ROLL TARGET: Roll a {rollTarget}+ to catch!
            </Typography>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-4 pt-4 border-t border-[var(--border-subtle)]">
          <Button variant="action" onClick={onClose} className="flex-1 py-4 text-lg">
            Cancel
          </Button>
          <Button 
            variant="primary" 
            disabled={!selectedCapturer}
            onClick={() => handleCaptureSuccess(activeCatch, selectedCapturer)} 
            className="flex-1 py-4 text-lg font-bold bg-gradient-to-r from-alert-600 via-ember-500 to-alert-600 border-none relative overflow-hidden group shadow-lg shadow-[var(--shadow-card)]/20 disabled:opacity-50"
          >
            <Typography component="span" className="relative z-10 flex items-center justify-center gap-2 text-white">
              Capture Success
            </Typography>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
