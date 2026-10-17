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
  const hpPct = activeCatch.max_hp ? Math.round((activeCatch.current_hp / activeCatch.max_hp) * 100) : 100;
  const statusName = activeCatch.status_conditions?.[0]?.type || 'None';
  const statusBonus = getStatusBonus();
  const ballText = ball.autoCatch ? 'Auto-Catch' : `x${+ball.multiplier.toFixed(2)}${ball.rateModifier ? ` (rate ${ball.rateModifier > 0 ? '+' : ''}${ball.rateModifier})` : ''} (${ballLabel(selectedBall)})`;
  // What goes into the DC (utils/catchFormula.ts): the base DC is the Pokémon's at full HP, no status, in a Poké Ball;
  // HP, status, the ball and a shiny raise the catch rate, and the DC drop that gives is the thrower's modifier
  const rows: [string, string, boolean?][] = [
    ['Base DC (full HP, Poké Ball)', String(results.baseDC)],
    ['HP', `${hpPct}% (x${+((3 - 2 * (activeCatch.current_hp / (activeCatch.max_hp || 1))) / 3).toFixed(2)} rate)`, hpPct < 100],
    ['Status', statusBonus === 1 ? statusName : `${statusName} (x${statusBonus})`, statusBonus > 1],
    ['Ball', ballText, ball.autoCatch || ball.multiplier > 1],
    ...(activeCatchAny.is_shiny ? [['Shiny', 'x3', true] as [string, string, boolean]] : []),
    ['Modifier on the roll', isAuto ? '—' : results.playerModifier >= 0 ? `+${results.playerModifier}` : String(results.playerModifier), results.playerModifier > 0],
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        <Typography variant="h3" as="h2">
          🔴 Catching Assistant: <strong className="text-[var(--text-core)] font-bold capitalize">{activeCatch.name}</strong>
        </Typography>
      }
    >
      <div className="space-y-5">
        <div className="flex gap-4 items-center bg-[var(--bg-surface)] p-3 sm:p-4 rounded-xl border border-[var(--border-subtle)]">
          <Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} slot="tile" />
          <div className="flex-1 min-w-0 space-y-1">
            <Typography variant="h4" className="capitalize font-bold text-lg sm:text-xl">{activeCatch.name} (Lv. {activeCatch.level})</Typography>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-mono">
              <Typography component="span">HP {activeCatch.current_hp}/{activeCatch.max_hp} ({hpPct}%)</Typography>
              <Typography component="span">Status: {statusName}</Typography>
            </div>
          </div>
        </div>

        {/* The d20 target */}
        <div className="rounded-xl border-2 border-[var(--color-primary)] bg-[var(--bg-panel)] p-4 text-center" aria-live="polite">
          {isAuto ? (
            <Typography variant="h2" className="text-[var(--text-core)] font-extrabold uppercase">Guaranteed catch 🌟</Typography>
          ) : (
            <>
              <Typography variant="label" className="block text-sm font-bold">🎲 Roll a d20</Typography>
              <Typography component="p" className="text-[3.5rem] font-[900] leading-none my-2 text-[var(--text-core)]" data-testid="catch-dc">{rollTarget}+</Typography>
              <Typography variant="body" className="text-sm">to catch {activeCatch.name}</Typography>
            </>
          )}
        </div>

        {/* What the DC is made of */}
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-4 text-sm">
          {rows.map(([label, value, good]) => (
            <React.Fragment key={label}>
              <dt><Typography component="span" className="text-sm">{label}</Typography></dt>
              <dd className="text-right font-mono font-bold">
                <Typography component="span" className={`text-sm font-bold ${good ? 'text-[var(--color-success)]' : 'text-[var(--text-core)]'}`}>{value}</Typography>
              </dd>
            </React.Fragment>
          ))}
        </dl>

        <div>
          <Typography variant="label" className="mb-1 block font-bold text-sm">Capturer</Typography>
          <Select
            value={selectedCapturer}
            onChange={(e) => setSelectedCapturer(e.target.value)}
            className="font-bold text-sm w-full"
            aria-label="Capturer"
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

        {/* Every ball with its multiplier here (its on_catch_attempt rules); 44px rows */}
        <div>
          <Typography variant="label" className="mb-1 block font-bold text-sm" id="catch-ball-label">Poké Ball</Typography>
          <div role="radiogroup" aria-labelledby="catch-ball-label" className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
            {catchBalls().map(id => {
              const b = ballCatch(id, activeCatch, combatants, throwSituation);
              const on = id === selectedBall;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setSelectedBall(id)}
                  className={`min-h-11 flex items-center justify-between gap-2 px-3 rounded-lg border text-left text-sm cursor-pointer transition-colors ${on ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 font-bold' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--color-primary)]'} text-[var(--text-core)]`}>
                  <Typography component="span" className="truncate">{ballLabel(id)}</Typography>
                  <Typography component="span" className="font-mono shrink-0">{b.autoCatch ? 'Auto' : `x${+b.multiplier.toFixed(2)}`}</Typography>
                </button>
              );
            })}
          </div>
        </div>

        {askSituations.length > 0 && (
          <div className="flex flex-wrap gap-x-4" aria-label="Ball situations">
            {askSituations.map(s => (
              <label key={s} className="flex items-center gap-1 min-h-[44px]">
                <Checkbox checked={situations.includes(s)} inputProps={{ 'aria-label': s }}
                  onChange={(e) => setSituations(prev => e.target.checked ? [...prev, s] : prev.filter(x => x !== s))} />
                <Typography component="span">{s}</Typography>
              </label>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <Button variant="action" onClick={onClose} className="flex-1 min-h-11 py-3 text-base">
            Cancel
          </Button>
          <Button 
            variant="primary" 
            disabled={!selectedCapturer}
            onClick={() => handleCaptureSuccess(activeCatch, selectedCapturer)} 
            className="flex-1 min-h-11 py-3 text-base font-bold"
          >
            Caught it!
          </Button>
        </div>
      </div>
    </Modal>
  );
};
