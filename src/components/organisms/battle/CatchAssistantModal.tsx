import React, { useEffect, useState } from 'react';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Sprite } from '../../atoms/PokemonSprite';
import { Checkbox } from '../../atoms/Checkbox';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { TypeBadge } from '../../atoms/TypeBadge';
import { StatusTag } from '../../atoms/StatusTag';
import { statusTagProps } from '../../../utils/statusTag';
import { ProgressBar } from '../../atoms/ProgressBar';
import { ItemSprite } from '../../atoms/ItemSprite';
import { displayName } from '../../../utils/slug';
import { calculateCatchMechanics } from '../../../utils/catchFormula';
import { isMajorStatus, statusCatchDcModifier } from '../../../engine/rules/ruleHelpers';
import { ballCatch, ballLabel, ballSituations, catchBalls } from '../../../engine/catching';
import type { Combatant } from '../PokemonCombatCard';
import { fetchCaptureRate } from '../../../utils/pokeApi/pokemon';
import { bagCount } from '../../../utils/capture';
import { isOfficialSpecies } from '../../../engine/officialSpecies';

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
  /** A thrown ball that missed: it is used up all the same (OUTSIDE.md 5.3). */
  handleCaptureMiss?: (activeCatch: Combatant, selectedCapturer: string) => void;
  /** The trainers in the battle: only balls in the capturer's bag can be thrown. */
  trainers?: { id: string; name?: string; inventory?: Record<string, any> }[];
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
  handleCaptureMiss,
  trainers,
  round = 1,
}) => {
  // Situations the app doesn't track, ticked by the DM (Dive Ball: In or On Water; check_catch_situation)
  const [situations, setSituations] = useState<string[]>([]);
  // An official Pokémon saved without its catch rate gets PokéAPI's capture_rate (OUTSIDE.md 5.2), never a stand-in
  const [loadedRate, setLoadedRate] = useState<{ species: string; rate: number } | null>(null);
  const needsRate = !!activeCatch && !(Number((activeCatch as any).catch_rate) > 0) && isOfficialSpecies(activeCatch.species_id);
  const speciesId = activeCatch?.species_id;
  useEffect(() => {
    if (!needsRate || !speciesId) return;
    let live = true;
    fetchCaptureRate(speciesId).then(rate => { if (live && rate) setLoadedRate({ species: speciesId, rate }); });
    return () => { live = false; };
  }, [needsRate, speciesId]);
  // Only the balls in the capturer's bag can be thrown (OUTSIDE.md 5.3); without the trainer list, every ball
  const capturerBag = trainers?.find(t => t.id === selectedCapturer)?.inventory;
  const throwable = catchBalls().filter(id => !trainers || bagCount(capturerBag, id) > 0);
  const ballReady = throwable.includes(selectedBall);
  useEffect(() => {
    if (!ballReady && throwable.length) setSelectedBall(throwable[0]);
  }, [ballReady, throwable.join(','), setSelectedBall]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!activeCatch) return null;

  const getStatusBonus = () => {
    if (!activeCatch.status_conditions || activeCatch.status_conditions.length === 0) return 1.0;
    // the major status, wherever it sits in the list (a confused-then-burned Pokémon is burned: OUTSIDE.md 5.5)
    const cond: any = activeCatch.status_conditions.find((s: any) => isMajorStatus(s?.type ?? s));
    if (!cond) return 1.0;
    const statusType = String(cond.type || cond || '').toLowerCase();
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

  const speciesRate = loadedRate && loadedRate.species === activeCatch.species_id ? loadedRate.rate : undefined;
  const catchRate = Number(activeCatchAny.catch_rate) > 0 ? Number(activeCatchAny.catch_rate)
    : speciesRate ?? (30 - (activeCatchAny.tabletop_mechanics?.catch_dc_base ?? 15)) * 10;

  // Campaign conditions' own catch DC modifier (Status editor), on top of the official status multiplier
  const statusDc = statusCatchDcModifier(activeCatch.status_conditions);
  const results = calculateCatchMechanics({
    hpMax: activeCatchAny.max_hp || 100,
    hpCurrent: activeCatchAny.current_hp !== undefined ? activeCatchAny.current_hp : (activeCatchAny.max_hp || 100),
    baseCatchRate: catchRate,
    ballBonus: ball.multiplier,
    rateModifier: ball.rateModifier,
    autoCatch: ball.autoCatch,
    statusBonus: getStatusBonus(),
    statusDcModifier: statusDc,
    isShiny: !!activeCatchAny.is_shiny,
    additionalModifier: 0
  });

  const rollTarget = Math.max(1, results.baseDC - results.playerModifier);
  const isAuto = results.isAutoCatch;
  const hpPct = activeCatch.max_hp ? Math.round((activeCatch.current_hp / activeCatch.max_hp) * 100) : 100;
  const majorStatus: any = (activeCatch.status_conditions || []).find((s: any) => isMajorStatus(s?.type ?? s));
  const statusName = displayName(majorStatus?.type || 'None');
  const statusBonus = getStatusBonus();
  const ballText = ball.autoCatch ? 'Auto-Catch' : `x${+ball.multiplier.toFixed(2)}${ball.rateModifier ? ` (rate ${ball.rateModifier > 0 ? '+' : ''}${ball.rateModifier})` : ''} (${ballLabel(selectedBall)})`;
  // What goes into the DC (utils/catchFormula.ts): the base DC is the Pokémon's at full HP, no status, in a Poké Ball;
  // HP, status, the ball and a shiny raise the catch rate, and the DC drop that gives is the thrower's modifier
  const rows: [string, string, boolean?][] = [
    ['Catch rate', needsRate && speciesRate === undefined ? `${catchRate} (loading the species' rate…)` : String(catchRate)],
    ['Base DC (full HP, Poké Ball)', String(results.baseDC)],
    ['HP', `${hpPct}% (x${+((3 - 2 * (activeCatch.current_hp / (activeCatch.max_hp || 1))) / 3).toFixed(2)} rate)`, hpPct < 100],
    ['Status', statusBonus === 1 ? statusName : `${statusName} (x${statusBonus})`, statusBonus > 1],
    ...(statusDc ? [['Condition DC modifier', statusDc > 0 ? `+${statusDc}` : String(statusDc), statusDc < 0] as [string, string, boolean]] : []),
    ['Ball', ballText, ball.autoCatch || ball.multiplier > 1],
    ...(activeCatchAny.is_shiny ? [['Shiny', 'x3', true] as [string, string, boolean]] : []),
    ['Modifier on the roll', isAuto ? '—' : results.playerModifier >= 0 ? `+${results.playerModifier}` : String(results.playerModifier), results.playerModifier > 0],
  ];

  const label = displayName(activeCatch.name);
  const status = activeCatch.status_conditions?.[0]?.type;

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="lg" title={`Catch ${label}`}>
      <div className="flex flex-col gap-4">
        {/* The wild Pokémon: hero sprite well + name, level, types, status, HP */}
        <div className="flex items-center gap-4">
          <div className="size-28 sm:size-32 shrink-0 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="size-full p-2 flex items-center justify-center">
              <Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} slot="hero" className="size-full" />
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <Typography component="h3" className="text-card text-[var(--text-core)] truncate">{label}</Typography>
            <div className="flex flex-wrap items-center gap-1">
              <Tag className="tabular-nums">Lv {activeCatch.level}</Tag>
              {(activeCatch.types || []).map((t: string) => <TypeBadge key={t} type={t} />)}
              {status && status !== 'None' && <StatusTag status={status} {...statusTagProps(status)} />}
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">HP</Typography>
                <Typography component="span" className="text-meta tabular-nums text-[var(--text-core)]">{activeCatch.current_hp} / {activeCatch.max_hp}</Typography>
              </div>
              <ProgressBar current={activeCatch.current_hp} max={activeCatch.max_hp} />
            </div>
          </div>
        </div>

        {/* The d20 target (catching keeps the d20 DC + modifier: Kendon's tabletop exception) */}
        <Card variant="well" padding="md" aria-live="polite" className="flex items-center justify-between gap-4 !border-[var(--color-primary)]">
          {isAuto ? (
            <Typography component="p" className="text-section text-[var(--text-core)]">Guaranteed catch</Typography>
          ) : (
            <>
              <div className="min-w-0">
                <Typography component="p" className="text-label uppercase text-[var(--text-subtle)]">Roll a d20</Typography>
                <Typography component="p" className="text-body text-[var(--text-core)]">{rollTarget} or higher catches {label}</Typography>
              </div>
              <Typography component="p" className="text-title font-bold tabular-nums text-[var(--text-core)] shrink-0" data-testid="catch-dc">{rollTarget}+</Typography>
            </>
          )}
        </Card>

        {/* What the DC is made of */}
        <dl className="rounded-control border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
          {rows.map(([rowLabel, value, good]) => (
            <div key={rowLabel} className="flex items-baseline justify-between gap-4 px-3 py-1.5">
              <dt><Typography component="span" className="text-meta text-[var(--text-subtle)]">{rowLabel}</Typography></dt>
              <dd className="text-right">
                <Typography component="span" className={`text-meta font-semibold tabular-nums ${good ? 'text-[var(--color-success)]' : 'text-[var(--text-core)]'}`}>{value}</Typography>
              </dd>
            </div>
          ))}
        </dl>

        <div>
          <label htmlFor="catch-capturer" className="block mb-1"><Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">Capturer</Typography></label>
          <Select id="catch-capturer" value={selectedCapturer} onChange={(e) => setSelectedCapturer(e.target.value)} className="w-full" aria-label="Capturer">
            <option value="" disabled>Select a trainer…</option>
            {Array.from(new Set(players.map(c => c.owner_id))).map(ownerId => {
              const cb = combatants.find(c => c.owner_id === ownerId);
              return <option key={ownerId} value={ownerId}>{cb?.original_trainer || 'Trainer'} ({cb?.name || 'Party'})</option>;
            })}
          </Select>
        </div>

        {/* Every ball with its multiplier here (its on_catch_attempt rules); 44px rows */}
        <div>
          <Typography component="p" className="text-label uppercase text-[var(--text-subtle)] mb-1" id="catch-ball-label">Poké Ball</Typography>
          <div role="radiogroup" aria-labelledby="catch-ball-label" className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
            {selectedCapturer && throwable.length === 0 && (
              <Typography component="p" className="text-body text-[var(--text-subtle)]">No Poké Balls in this trainer's bag.</Typography>
            )}
            {(selectedCapturer || !trainers ? throwable : []).map(id => {
              const b = ballCatch(id, activeCatch, combatants, throwSituation);
              const on = id === selectedBall;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setSelectedBall(id)}
                  className={`min-h-11 flex items-center gap-2 px-3 rounded-control border text-left cursor-pointer transition-colors text-[var(--text-core)] ${on ? 'border-[var(--color-primary)] bg-[var(--bg-raised)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)]'}`}>
                  <ItemSprite id={id} name={ballLabel(id)} />
                  <Typography component="span" className={`flex-1 truncate text-body ${on ? 'font-semibold' : ''}`}>{ballLabel(id)}{trainers ? ` (x${bagCount(capturerBag, id)})` : ''}</Typography>
                  <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">{b.autoCatch ? 'Auto' : `x${+b.multiplier.toFixed(2)}`}</Typography>
                </button>
              );
            })}
          </div>
        </div>

        {askSituations.length > 0 && (
          <div className="flex flex-wrap gap-x-4" aria-label="Ball situations">
            {askSituations.map(s => (
              <label key={s} className="flex items-center gap-1 min-h-11 cursor-pointer">
                <Checkbox checked={situations.includes(s)} inputProps={{ 'aria-label': s }}
                  onChange={(e) => setSituations(prev => e.target.checked ? [...prev, s] : prev.filter(x => x !== s))} />
                <Typography component="span" className="text-body text-[var(--text-core)]">{s}</Typography>
              </label>
            ))}
          </div>
        )}

        <div className="flex gap-2 pt-4 border-t border-[var(--border-subtle)]">
          <Button variant="action" onClick={onClose} className="flex-1">Cancel</Button>
          {handleCaptureMiss && (
            <Button variant="action" disabled={!selectedCapturer || !ballReady} onClick={() => handleCaptureMiss(activeCatch, selectedCapturer)} className="flex-1">
              It broke free
            </Button>
          )}
          <Button variant="primary" disabled={!selectedCapturer || !ballReady} onClick={() => handleCaptureSuccess(activeCatch, selectedCapturer)} className="flex-1">
            Caught it
          </Button>
        </div>
      </div>
    </Modal>
  );
};
