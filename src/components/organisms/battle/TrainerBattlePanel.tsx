import React, { useState, useEffect, useRef } from 'react';
import { Card } from '../../atoms/Card';
import { Button } from '../../atoms/Button';
import { Sprite } from '../../atoms/PokemonSprite';
import { Typography } from '../../atoms/Typography';
import { Tag } from '../../atoms/Tag';
import { StatusTag } from '../../atoms/StatusTag';
import { TypeBadge } from '../../atoms/TypeBadge';
import { ProgressBar } from '../../atoms/ProgressBar';
import { Tabs } from '../../molecules/Tabs';
import { Modal } from '../../atoms/Modal';
import { fetchMoveData } from '../../../utils/pokeApi/moves';
import { useMoveDetails } from '../../../hooks/useMoveDetails';
import { useTargeting } from '../../../hooks/useTargeting';
import { useCustomAbilities } from '../../../hooks/useCustomAbilities';
import { MoveLoadError } from '../../molecules/MoveLoadError';
import { showAlert } from '../../../store/zustand/useDialogStore';
import { AlertCircle, Check, ScrollText, X } from 'lucide-react';
import type { PokemonInstance, Trainer } from '../../../schema';
import { buildCombatants, getTargetOptions, movesToLoad, type BattleCombatant as Combatant } from '../../../engine/battleSetup';
import { HitAllocator } from '../../molecules/HitAllocator';
import { statusTagProps } from '../../../utils/statusTag';
import { displayName, pokemonName, titleCase } from '../../../utils/slug';
import { MovePicker, SwitchPanel, BagPanel, RunPanel } from './TrainerActionTabs';

interface TrainerBattlePanelProps {
  roomId: string;
  myTrainer: Trainer;
  session: any;
  pokemonInstances: PokemonInstance[];
  trainers: Trainer[];
  onQueueAction: (pokemonId: string, action: any) => Promise<void>;
  onCancelAction: (pokemonId: string) => Promise<void>;
  onResolveReplacement: (newPokemonId: string) => Promise<void>;
  onEditPokemon?: (pokemonId: string) => void;
}

export const TrainerBattlePanel: React.FC<TrainerBattlePanelProps> = ({
  roomId,
  myTrainer,
  session,
  pokemonInstances,
  trainers,
  onQueueAction,
  onCancelAction,
  onResolveReplacement,
  onEditPokemon
}) => {
  const [activeTab, setActiveTab] = useState<'FIGHT' | 'POKEMON' | 'BAG' | 'RUN' | null>(null);
  const [selectedActiveId, setSelectedActiveId] = useState<string | null>(null);
  const [isLoadingMove, setIsLoadingMove] = useState(false);
  // Mega Evolve / Ultra Burst / Terastallize: chosen with the move, saved on the queued FIGHT action
  const [transformOn, setTransformOn] = useState<Record<string, boolean>>({});
  const withTransform = (id: string, action: any) => (transformOn[id] ? { ...action, transform: true } : action);
  const customAbilities = useCustomAbilities(session?.campaign_id || roomId);

  const [showRoundLog, setShowRoundLog] = useState(false);

  // VTT Interactive Targeting State
  const { targeting: targetingInfo, start: startTargeting, pick, setAllocation, reset: resetTargeting, ready: targetsReady, fightAction } = useTargeting();

  const activePokemonIds: string[] = session?.active_pokemon_ids || [];

  // Move data for this trainer's Pokémon on the field; a move that fails to load is shown, never faked
  const { details: moveDetails, failed: failedMoves, retry: retryMoves } = useMoveDetails(
    movesToLoad(pokemonInstances.filter(p => activePokemonIds.includes(p.id) && p.owner_id === myTrainer.id)), roomId);

  // 1. Resolve Combatants
  const combatants = buildCombatants(session, pokemonInstances, trainers, customAbilities, moveDetails);

  const activeCombatants = combatants.filter(c => activePokemonIds.includes(c.id));
  const myActivePokemon = activeCombatants.filter(c => c.owner_id === myTrainer.id);

  // Trainer benched party
  const myTrainerParty = (myTrainer.active_party || [])
    .map(id => pokemonInstances.find(p => p.id === id))
    .filter((p): p is PokemonInstance => p !== undefined);
  const myBenchedPokemon = myTrainerParty.filter(p => !activePokemonIds.includes(p.id));

  // Carousel refs: cards away from the centre (and untargetable ones while targeting) fade out. No scale: a
  // transform on the card made every sprite in it render at a fractional size (2x * 0.96 = 1.93x), which blurs the
  // pixel art (SYSTEM.md §7: whole-number scales only).
  const opponentCarouselRef = useRef<HTMLDivElement>(null);
  const playerCarouselRef = useRef<HTMLDivElement>(null);

  const updateCardStyles = (container: HTMLDivElement) => {
    const containerCenter = container.scrollLeft + container.clientWidth / 2;
    const children = container.children;
    const isTargetingActive = targetingInfo.isActive;

    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement;
      const childCenter = child.offsetLeft + child.clientWidth / 2;
      const distance = Math.abs(containerCenter - childCenter);
      const maxDistance = container.clientWidth > 0 ? container.clientWidth * 0.5 : 100;
      const ratio = Math.min(distance / maxDistance, 1);

      let opacity = 1 - ratio * 0.45;

      const isTargeted = child.getAttribute('data-targeted') === 'true';
      const isTargetable = child.getAttribute('data-targetable') === 'true';

      if (isTargeted) {
        opacity = 1.0;
      } else if (isTargetingActive && !isTargetable) {
        opacity = opacity * 0.35;
      }

      child.style.opacity = `${opacity}`;
    }
  };

  useEffect(() => {
    const opponentEl = opponentCarouselRef.current;
    const playerEl = playerCarouselRef.current;

    const handleResize = () => {
      if (opponentEl) updateCardStyles(opponentEl);
      if (playerEl) updateCardStyles(playerEl);
    };

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(handleResize)
      : null;

    if (observer) {
      if (opponentEl) observer.observe(opponentEl);
      if (playerEl) observer.observe(playerEl);
    }

    // Run styles sync immediately
    handleResize();

    // Schedule progressive updates to catch image/sprite mount bounds
    const timeouts = [10, 50, 150, 300, 500].map(delay => 
      setTimeout(handleResize, delay)
    );

    return () => {
      if (observer) observer.disconnect();
      timeouts.forEach(clearTimeout);
    };
  }, [
    activeCombatants.length,
    targetingInfo.isActive,
    targetingInfo.selectedIds.length
  ]);

  // Determine if bench replacement is required for this player
  const currentFaint = session?.phase === 'REPLACEMENT' && 
    (session.replacement_queue?.[0] || session.replacement_info);
  const isMyPokemonFainted = currentFaint && 
    myActivePokemon.some(p => p.id === currentFaint.pokemonId);

  // Setup targeting mode when a move is selected
  const handleEnterTargetingMode = async (attackerId: string, moveName: string) => {
    setIsLoadingMove(true);
    try {
      const attacker = activeCombatants.find(c => c.id === attackerId);
      if (!attacker) return;
      const moveData = attacker.moves_details?.[moveName] || await fetchMoveData(moveName, roomId);
      const targetType = moveData.target || 'selected-pokemon';

      const { selfOrField, potentialIds: potentials, initialSelected } = getTargetOptions(targetType, attacker, activeCombatants);
      if (selfOrField) {
        // Auto-targets self / field immediately
        await onQueueAction(attackerId, withTransform(attackerId, {
          type: 'FIGHT',
          moveName,
          targetIds: [attackerId]
        }));
        setActiveTab(null);
        setSelectedActiveId(null);
        return;
      }

      startTargeting(attacker, moveName, targetType, potentials, initialSelected);
      setActiveTab(null);
    } catch (e) {
      // No stand-in move (CLEANUP_PLAN answer 4): say why the move can't be used
      await showAlert(`Couldn't load the data for ${moveName.replace(/-/g, ' ')}, so it can't be used yet. ${e instanceof Error ? e.message : ''}`.trim(), 'Move failed to load');
    } finally {
      setIsLoadingMove(false);
    }
  };

  const handleCardClick = (cardId: string) => {
    pick(cardId);
  };

  const handleConfirmTargets = async () => {
    if (targetingInfo.selectedIds.length === 0) return;
    await onQueueAction(targetingInfo.attackerId, withTransform(targetingInfo.attackerId, fightAction()));
    resetTargeting();
    setSelectedActiveId(null);
  };

  const handleCancelTargeting = () => {
    resetTargeting();
    setSelectedActiveId(null);
  };

  const handleConfirmRun = async () => {
    if (!selectedActiveId) return;
    await onQueueAction(selectedActiveId, { type: 'RUN' });
    setSelectedActiveId(null);
    setActiveTab(null);
  };

  const handleSwitchIn = async (benchId: string) => {
    if (!selectedActiveId) return;
    await onQueueAction(selectedActiveId, {
      type: 'SWITCH',
      newPokemonId: benchId
    });
    setSelectedActiveId(null);
    setActiveTab(null);
  };

  // Helper Card Component
  const renderBattlefieldCard = (combatant: Combatant, isYours: boolean, isAlly: boolean) => {
    const isFainted = combatant.current_hp === 0;

    const queuedAction = session?.queued_actions?.[combatant.id];

    // Determine targeting styles
    let targetStyle = '';
    const isTargetable = targetingInfo.isActive && targetingInfo.potentialIds.includes(combatant.id);
    const isTargeted = targetingInfo.isActive && targetingInfo.selectedIds.includes(combatant.id);

    if (isTargeted) {
      targetStyle = 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)] z-10';
    } else if (isTargetable) {
      targetStyle = 'border-dashed border-[var(--color-primary)] hover:bg-[var(--bg-raised)] cursor-pointer';
    } else if (targetingInfo.isActive) {
      targetStyle = 'opacity-40 pointer-events-none';
    } else if (isYours) {
      targetStyle = 'border-[var(--color-primary)]';
    } else {
      targetStyle = 'border-[var(--border-subtle)]';
    }

    return (
      <Card key={combatant.id}
        padding="none"
        data-testid={`combatant-card-${combatant.id}`}
        data-targeted={isTargeted}
        data-targetable={isTargetable}
        onClick={() => {
          if (isTargetable) {
            handleCardClick(combatant.id);
          } else if (isYours && !isFainted && !targetingInfo.isActive) {
            setSelectedActiveId(combatant.id);
            setActiveTab('FIGHT');
          }
        }}
        className={`w-[11.25rem] shrink-0 transition-[border-color,box-shadow,background-color] duration-200 select-none snap-center relative overflow-hidden ${targetStyle}`}>
        <div className="p-card-sm space-y-2 relative">
          {/* Header */}
          <div className="flex justify-between items-start">
            <div className="min-w-0">
              <Typography component="h3" className="text-card truncate text-[var(--text-core)]">
                {pokemonName({ name: combatant.name || combatant.species_id })}
              </Typography>
              <Typography component="span" className="text-meta block truncate text-[var(--text-subtle)]">
                {combatant.original_trainer}
              </Typography>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">
                Lv {combatant.level}
              </Typography>
              {combatant.side === 'player' && (
                <Typography component="span" className="text-meta tabular-nums text-[var(--text-core)]">
                  {combatant.current_hp}/{combatant.max_hp}
                </Typography>
              )}
            </div>
          </div>

          {/* Sprite Panel: the bottom 44px (pb-11) is reserved for the Targeted / queued-action bar, so the bar never covers the sprite and the card keeps one height */}
          <div className="h-44 pb-11 bg-[var(--bg-surface)] rounded-control flex items-center justify-center border border-[var(--border-subtle)] relative overflow-hidden">
            <Sprite
              url={combatant.sprite_url}
              name={combatant.name}
              isShiny={combatant.is_shiny}
              gender={combatant.gender}
              isFainted={isFainted}
              sprites={combatant.sprites}
              slot="tile"
            />

            {/* Visual Tags */}
            <div className="absolute top-1 left-1 flex flex-col gap-0.5 z-15">
              {isYours ? (
                <Tag className="bg-[var(--color-primary)] text-[var(--color-on-primary)]">Yours</Tag>
              ) : isAlly ? (
                <Tag className="bg-[var(--bg-raised)]">Ally</Tag>
              ) : null}

              {queuedAction && (
                <Tag className="bg-[var(--color-success)] text-[var(--color-on-success)]">Ready</Tag>
              )}
            </div>

            {isTargeted && (
              // Tint the panel and pin the label to its bottom edge, clear of the sprite.
              <div className="absolute inset-x-0 bottom-0 bg-[var(--color-primary)] text-[var(--color-on-primary)] text-center">
                <Typography component="span" className="text-label uppercase">Targeted</Typography>
              </div>
            )}
            {/* Action Status Indicator: a bar along the sprite panel's bottom edge, so the card keeps its height */}
            {queuedAction && (
              <div className="absolute inset-x-0 bottom-0 bg-[var(--bg-panel)] border-t border-[var(--color-success)] pl-2 min-h-11 text-meta text-[var(--text-core)] flex items-center justify-center gap-1">
                <Typography component="span" className="sr-only">Queued:</Typography>
                <Check size={14} className="text-[var(--color-success)] shrink-0" aria-hidden="true" />
                <Typography component="span" className="capitalize truncate min-w-0 flex-1 text-left">
                  {queuedAction.type === 'FIGHT' ? queuedAction.moveName?.replace(/-/g, ' ') : queuedAction.type === 'ITEM' ? `${queuedAction.itemKey?.replace(/-/g, ' ')}${queuedAction.itemMove ? ` (${queuedAction.itemMove.replace(/-/g, ' ')})` : ''}` : queuedAction.type.toLowerCase()}
                </Typography>
                {isYours && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCancelAction(combatant.id);
                    }}
                    className="ml-auto w-11 h-11 shrink-0 flex items-center justify-center hover:bg-[var(--color-danger)]/30 transition-colors cursor-pointer text-[var(--text-core)] border-none"
                    title="Cancel Action"
                    aria-label="Cancel queued action"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Status Conditions & Stat Stages */}
          <div className="flex flex-wrap gap-1 min-h-5">
            {(combatant.types || []).map((t) => <TypeBadge key={t} type={t} size="sm" />)}
            {(combatant.status_conditions || []).map((status) => <StatusTag key={status.type} status={status.type} {...statusTagProps(status.type)} />)}
            {Object.entries(combatant.stat_stages || {}).map(([stat, stage]) => {
              if (stage === 0) return null;
              const isPos = stage > 0;
              return (
                <Tag key={stat} className={`tabular-nums ${isPos ? 'text-[var(--color-hp-high)]' : 'text-[var(--color-danger)]'}`}>
                  {stat.substring(0, 3)} {isPos ? `+${stage}` : stage}
                </Tag>
              );
            })}
          </div>

          {/* HP Bar */}
          <ProgressBar current={combatant.current_hp} max={combatant.max_hp} />
        </div>
      </Card>
    );
  };

  return (
    <div className="min-h-full flex flex-col justify-start overflow-hidden relative pb-1 gap-3 select-none">
      {Object.keys(failedMoves).length > 0 && (
        <div className="px-4 max-w-lg mx-auto w-full flex-shrink-0">
          <MoveLoadError failed={failedMoves} onRetry={retryMoves} />
        </div>
      )}
      {/* 1. FIELD STATUS: label above value, the same three cells as the DM's labelled selects */}
      <div className="grid grid-cols-3 gap-2 flex-shrink-0 px-4 max-w-lg mx-auto w-full">
        {[
          { label: 'Weather', value: session?.field_effects?.weather || 'Clear' },
          { label: `Round ${session?.round || 1}`, value: displayName(String(session?.phase || 'planning').toLowerCase()) },
          { label: 'Field', value: session?.field_effects?.trickRoom ? 'Trick Room' : (session?.field_effects?.terrain || 'None') },
        ].map(({ label, value }) => (
          <Card key={label} variant="panel" padding="sm" className="min-w-0">
            <Typography component="span" className="block text-label uppercase text-[var(--text-subtle)]">{label}</Typography>
            <Typography component="span" className="block text-body font-semibold text-[var(--text-core)] break-words">{value}</Typography>
          </Card>
        ))}
      </div>

      {/* What happened last round (the DM's turn writes last_round_log) */}
      {(session?.last_round_log?.length ?? 0) > 0 && (
        <div className="px-4 max-w-lg mx-auto w-full flex-shrink-0">
          <Button variant="action" size="sm" fullWidth onClick={() => setShowRoundLog(true)}>
            <ScrollText size={16} /> Round {Math.max(1, (session?.round || 1) - 1)} results
          </Button>
        </div>
      )}
      <Modal isOpen={showRoundLog} onClose={() => setShowRoundLog(false)} title={`Round ${Math.max(1, (session?.round || 1) - 1)} results`}>
        <ol className="space-y-2">
          {(session?.last_round_log || []).map((line: string, i: number) => (
            <li key={i}><Typography component="span" className="text-body">{line}</Typography></li>
          ))}
        </ol>
      </Modal>

      {/* 2. OPPONENTS CAROUSEL */}
      <div className="flex-grow flex flex-col justify-center min-h-[17.5rem] max-h-[19rem] relative overflow-hidden">
        <div 
          ref={opponentCarouselRef}
          onScroll={(e) => updateCardStyles(e.currentTarget)}
          className="flex overflow-x-auto gap-4 py-2 px-[calc(50%-90px)] scroll-smooth snap-x snap-mandatory scrollbar-none relative"
        >
          {activeCombatants
            .filter(c => c.side === 'opponent')
            .map(c => renderBattlefieldCard(c, false, false))}
          {activeCombatants.filter(c => c.side === 'opponent').length === 0 && (
            <Card variant="dashed" padding="md" className="w-[11.25rem] shrink-0 snap-center flex items-center justify-center h-[8.75rem] text-body text-[var(--text-subtle)]"><Typography component="span">No active opponents</Typography></Card>
          )}
        </div>
      </div>

      {/* Spacer pushing carousels apart */}
      <div className="flex-grow min-h-[12px]" />

      {/* 4. PLAYER & ALLIES CAROUSEL */}
      <div className="flex-grow flex flex-col justify-center min-h-[17.5rem] max-h-[19rem] relative overflow-hidden">
        <div 
          ref={playerCarouselRef}
          onScroll={(e) => updateCardStyles(e.currentTarget)}
          className="flex overflow-x-auto gap-4 py-2 px-[calc(50%-90px)] scroll-smooth snap-x snap-mandatory scrollbar-none relative"
        >
          {activeCombatants
            .filter(c => c.side === 'player')
            .map(c => renderBattlefieldCard(c, c.owner_id === myTrainer.id, c.owner_id !== myTrainer.id))}
        </div>
      </div>

      {/* 5. BENCH REPLACEMENT GATED OVERLAY */}
      {isMyPokemonFainted && (
        <div className="absolute inset-0 bg-[var(--bg-surface)] z-45 flex flex-col items-center justify-center p-6 text-center space-y-4 rounded-card border border-[var(--color-danger)]">
          <div className="flex items-center justify-center gap-2 text-[var(--color-danger)]">
            <AlertCircle size={22} />
            <Typography component="h2" className="text-card">
              Switch-in Required!
            </Typography>
          </div>
          <Typography component="p" className="text-body max-w-xs text-[var(--text-core)]">
            Your active Pokémon <strong className="font-semibold">{pokemonName({ name: currentFaint.name })}</strong> has fainted. Select a benched teammate to deploy:
          </Typography>
          <div className="flex flex-wrap justify-center gap-3 pt-2 max-h-[50%] overflow-y-auto w-full">
            {myBenchedPokemon.map((b) => (
              <Button
                key={b.id}
                variant="action"
                disabled={b.current_hp <= 0}
                onClick={() => onResolveReplacement(b.id)}
                className="h-auto py-2 flex-col min-w-[6.25rem]"
              >
                <Sprite url={b.sprite_url} name={b.name} sprites={b.sprites} slot="icon" />
                <Typography component="span" className="text-body font-semibold">{pokemonName({ name: b.name })}</Typography>
                <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">HP {b.current_hp}/{b.max_hp}</Typography>
              </Button>
            ))}
            {myBenchedPokemon.length === 0 && (
              <Typography component="p" className="text-body text-[var(--text-subtle)]">
                No benched teammates have HP left.
              </Typography>
            )}
          </div>
        </div>
      )}

      {/* 6. TARGETING FLOATING BANNER (Absolute Overlay) */}
      {targetingInfo.isActive && (
        <div className="absolute bottom-2 left-2 right-2 max-w-md mx-auto p-3 bg-[var(--bg-panel)] border border-[var(--color-primary)] rounded-card shadow-pop flex flex-wrap justify-between items-center gap-2 px-4 z-30">
          {/* min-w keeps the hit allocator's target names readable; the buttons wrap below it on phones */}
          <div className="min-w-[14rem] flex-1">
            <Typography component="h2" className="text-card text-[var(--text-core)]">Select target</Typography>
            <Typography component="p" className="text-meta text-[var(--text-subtle)]">
              Choose targets for <strong className="font-semibold text-[var(--text-core)]">{displayName(targetingInfo.moveName)}</strong>
            </Typography>
            {targetingInfo.hits > 0 && targetingInfo.potentialIds.length > 1 && (
              <div className="mt-2">
                <HitAllocator
                  targets={targetingInfo.potentialIds.map(id => { const c = activeCombatants.find(x => x.id === id); return { id, name: c?.name || c?.species_id || id }; })}
                  allocation={targetingInfo.allocation}
                  total={targetingInfo.hits}
                  onChange={setAllocation}
                />
              </div>
            )}
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="action"
              size="sm"
              onClick={handleCancelTargeting}
              
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmTargets}
              disabled={!targetsReady}
              
            >
              Confirm ({targetingInfo.selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      {/* 7. ACTION DRAWER / POPOVER FOR SELECTED ACTIVE POKEMON */}
      {selectedActiveId && !targetingInfo.isActive && (() => {
        const pkmn = activeCombatants.find(c => c.id === selectedActiveId);
        if (!pkmn) return null;
        return (
          <Modal
            isOpen={!!selectedActiveId}
            onClose={() => {
              setSelectedActiveId(null);
              setActiveTab(null);
            }}
            title={`Command: ${titleCase(String(pkmn.nickname || pkmn.name || pkmn.species_id))}`}
          >
            <div className="space-y-4">
              {/* Currently Queued Action Banner */}
              {(() => {
                const queuedAction = session?.queued_actions?.[pkmn.id];
                if (!queuedAction) return null;
                return (
                  <div className="px-3 py-2 bg-[var(--bg-surface)] border border-[var(--color-success)] rounded-control flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Typography component="span" className="text-label uppercase text-[var(--text-subtle)] block">
                        Queued
                      </Typography>
                      <Typography component="span" className="capitalize text-body font-semibold truncate block text-[var(--text-core)]">
                        {queuedAction.type === 'FIGHT' 
                          ? `Fight: ${queuedAction.moveName?.replace(/-/g, ' ')}` 
                          : queuedAction.type === 'SWITCH' 
                          ? `Switch to ${combatants.find(c => c.id === queuedAction.newPokemonId)?.name || 'teammate'}` 
                          : queuedAction.type === 'ITEM' 
                          ? `Use Item: ${queuedAction.itemKey?.replace(/-/g, ' ')}${queuedAction.itemMove ? ` (${queuedAction.itemMove.replace(/-/g, ' ')})` : ''}` 
                          : `Run`}
                      </Typography>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await onCancelAction(pkmn.id);
                      }}
                      
                    >
                      Cancel
                    </Button>
                  </div>
                );
              })()}
              {/* Menu Tabs */}
              <Tabs
                variant="segmented"
                aria-label="Command"
                className="w-full [&>button]:flex-1"
                value={activeTab || 'FIGHT'}
                onChange={(t) => setActiveTab(t)}
                items={[{ value: 'FIGHT', label: 'Fight' }, { value: 'POKEMON', label: 'Party' }, { value: 'BAG', label: 'Bag' }, { value: 'RUN', label: 'Run' }]}
              />

              {/* Tab Content: FIGHT */}
              {activeTab === 'FIGHT' && (
                <MovePicker pkmn={pkmn} session={session} transformOn={!!transformOn[pkmn.id]}
                  onToggleTransform={() => setTransformOn(prev => ({ ...prev, [pkmn.id]: !prev[pkmn.id] }))}
                  isLoadingMove={isLoadingMove} onPickMove={(m) => handleEnterTargetingMode(pkmn.id, m)} />
              )}

              {/* Tab Content: POKEMON (Party Switcher) */}
              {activeTab === 'POKEMON' && (
                <SwitchPanel party={myTrainerParty} activePokemonIds={activePokemonIds} onSwitchIn={handleSwitchIn}
                  onSummary={onEditPokemon && ((id) => {
                    onEditPokemon(id);
                    setSelectedActiveId(null);
                    setActiveTab(null);
                  })} />
              )}

              {/* Tab Content: BAG */}
              {activeTab === 'BAG' && (
                <BagPanel inventory={myTrainer.inventory} party={myTrainerParty.map(p => combatants.find(c => c.id === p.id) || p)}
                  emptyText="Your Bag has no items usable in battle." onUse={async (itemKey, targetId, itemMove) => {
                  await onQueueAction(pkmn.id, { type: 'ITEM', itemKey, targetId, ...(itemMove ? { itemMove } : {}) });
                  setSelectedActiveId(null);
                  setActiveTab(null);
                }} />
              )}

              {/* Tab Content: RUN */}
              {activeTab === 'RUN' && (
                <RunPanel onCancel={() => setActiveTab('FIGHT')} onConfirm={handleConfirmRun} />
              )}
            </div>
          </Modal>
        );
      })()}
    </div>
  );
};
