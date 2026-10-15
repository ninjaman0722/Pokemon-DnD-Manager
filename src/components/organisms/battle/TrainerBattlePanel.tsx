import React, { useState, useEffect, useRef } from 'react';
import { Card } from '../../atoms/Card';
import { Button } from '../../atoms/Button';
import { Sprite } from '../../atoms/PokemonSprite';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { Modal } from '../../atoms/Modal';
import { fetchMoveData } from '../../../utils/pokeApi/moves';
import { useMoveDetails } from '../../../hooks/useMoveDetails';
import { useTargeting } from '../../../hooks/useTargeting';
import { useCustomAbilities } from '../../../hooks/useCustomAbilities';
import { MoveLoadError } from '../../molecules/MoveLoadError';
import { showAlert } from '../../../store/zustand/useDialogStore';
import { AlertCircle, Check, X } from 'lucide-react';
import type { PokemonInstance, Trainer } from '../../../schema';
import { buildCombatants, getTargetOptions, movesToLoad, type BattleCombatant as Combatant } from '../../../engine/battleSetup';
import { HitAllocator } from '../../molecules/HitAllocator';
import { titleCase } from '../../../utils/slug';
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

  // Item Targeting
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [isItemTargeting, setIsItemTargeting] = useState(false);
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

  // Carousel Refs & 3D Scrolling Effect
  const opponentCarouselRef = useRef<HTMLDivElement>(null);
  const playerCarouselRef = useRef<HTMLDivElement>(null);

  const updateCardStyles = (container: HTMLDivElement) => {
    const containerCenter = container.scrollLeft + container.clientWidth / 2;
    const children = container.children;
    const isTargetingActive = targetingInfo.isActive || isItemTargeting;

    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement;
      const childCenter = child.offsetLeft + child.clientWidth / 2;
      const distance = Math.abs(containerCenter - childCenter);
      const maxDistance = container.clientWidth > 0 ? container.clientWidth * 0.5 : 100;
      const ratio = Math.min(distance / maxDistance, 1);
      
      let scale = 1 - ratio * 0.12;
      let opacity = 1 - ratio * 0.45;
      
      const isTargeted = child.getAttribute('data-targeted') === 'true';
      const isTargetable = child.getAttribute('data-targetable') === 'true';

      if (isTargeted) {
        opacity = 1.0;
        scale = scale * 1.02;
      } else if (isTargetingActive && !isTargetable) {
        opacity = opacity * 0.35;
      }

      child.style.transform = `scale(${scale})`;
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
    targetingInfo.selectedIds.length,
    isItemTargeting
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
    if (isItemTargeting && selectedItemKey && selectedActiveId) {
      // Item targeting flow
      onQueueAction(selectedActiveId, {
        type: 'ITEM',
        itemKey: selectedItemKey,
        targetId: cardId
      });
      setIsItemTargeting(false);
      setSelectedItemKey(null);
      setSelectedActiveId(null);
      setActiveTab(null);
      return;
    }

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
    const hpPercent = (combatant.current_hp / combatant.max_hp) * 100;

    const queuedAction = session?.queued_actions?.[combatant.id];

    // Determine targeting styles
    let targetStyle = '';
    const isTargetable = targetingInfo.isActive && targetingInfo.potentialIds.includes(combatant.id);
    const isTargeted = targetingInfo.isActive && targetingInfo.selectedIds.includes(combatant.id);
    const isItemTargetable = isItemTargeting && (combatant.side === 'player');

    if (isTargeted) {
      targetStyle = 'border-highlight-400 ring-4 ring-highlight-400/60 shadow-[var(--shadow-card)] scale-[1.02] z-10';
    } else if (isTargetable) {
      targetStyle = 'border-dashed border-highlight-500/70 hover:border-highlight-400 cursor-pointer animate-pulse';
    } else if (isItemTargetable) {
      targetStyle = 'border-dashed border-[var(--color-success)]/70 hover:border-[var(--color-success)] cursor-pointer animate-pulse';
    } else if (targetingInfo.isActive || isItemTargeting) {
      targetStyle = 'opacity-40 pointer-events-none scale-95';
    } else if (isYours) {
      targetStyle = 'border-[var(--color-primary)] shadow-[var(--shadow-card)]';
    } else {
      targetStyle = 'border-[var(--border-subtle)]';
    }

    return (
      <Card key={combatant.id}
        padding="none"
        data-testid={`combatant-card-${combatant.id}`}
        data-targeted={isTargeted}
        data-targetable={isTargetable || isItemTargetable}
        onClick={() => {
          if (isTargetable || isItemTargetable) {
            handleCardClick(combatant.id);
          } else if (isYours && !isFainted && !targetingInfo.isActive && !isItemTargeting) {
            setSelectedActiveId(combatant.id);
            setActiveTab('FIGHT');
          }
        }}
        className={`w-[11.25rem] shrink-0 transition-[border-color,box-shadow,background-color] duration-200 select-none snap-center relative overflow-hidden rounded-2xl border-2 bg-[var(--bg-panel)]/90 backdrop-blur-xl ${targetStyle}`} elevation={1}>
        <div className="pt-3 px-3 pb-4 space-y-2 relative">
          {/* Header */}
          <div className="flex justify-between items-start">
            <div className="min-w-0">
              <Typography variant="h4" className="capitalize truncate leading-none mb-0.5 font-bold text-xs">
                {combatant.name || combatant.species_id}
              </Typography>
              <Typography variant="caption" color="subtle" className="text-[10px] leading-none block">
                {combatant.original_trainer}
              </Typography>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              <Typography variant="caption" className="font-mono text-[10px]">
                Lv.{combatant.level}
              </Typography>
              {combatant.side === 'player' && (
                <Typography component="span" className="text-[10px] font-mono font-bold text-[var(--text-core)] leading-none">
                  {combatant.current_hp}/{combatant.max_hp}
                </Typography>
              )}
            </div>
          </div>

          {/* Sprite Panel */}
          <div className="h-[9.375rem] bg-[var(--bg-surface)]/60 rounded-lg flex items-center justify-center border border-[var(--border-subtle)]/50 relative overflow-hidden">
            <Sprite
              url={combatant.sprite_url}
              name={combatant.name}
              isShiny={combatant.is_shiny}
              gender={combatant.gender}
              isFainted={isFainted}
              sprites={combatant.sprites}
              size="xl"
            />
            
            {/* Visual Tags */}
            <div className="absolute top-1 left-1 flex flex-col gap-0.5 z-15">
              {isYours ? (
                <Typography component="span" className="bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[10px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow">
                  YOURS
                </Typography>
              ) : isAlly ? (
                <Typography component="span" className="bg-[var(--bg-surface)] text-[var(--text-core)] text-[10px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow">
                  ALLY
                </Typography>
              ) : null}

              {queuedAction && (
                <Typography component="span" className="bg-[var(--color-success)] text-[var(--color-on-success)] text-[10px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow">
                  Ready
                </Typography>
              )}
            </div>

            {isTargeted && (
              // Tint the panel and pin the label to its bottom edge, clear of the sprite.
              <div className="absolute inset-0 bg-highlight-500/20 flex items-end justify-center pb-1.5">
                <Typography component="span" className="text-[10px] font-black bg-highlight-400 text-[var(--color-on-condition)] px-2 py-0.5 rounded-full tracking-widest leading-none shadow">
                  🎯 TARGETED
                </Typography>
              </div>
            )}
            {/* Action Status Indicator: a bar along the sprite panel's bottom edge, so the card keeps its height */}
            {queuedAction && (
              <div className="absolute inset-x-0 bottom-0 bg-[var(--bg-panel)]/90 border-t border-[var(--color-success)] pl-2 min-h-11 text-center text-xs font-bold text-[var(--text-core)] flex items-center justify-center gap-1">
                <Typography component="span" className="sr-only">Queued:</Typography>
                <Check size={14} className="text-[var(--color-success)] shrink-0" aria-hidden="true" />
                <Typography component="span" className="capitalize truncate min-w-0 flex-1 text-left">
                  {queuedAction.type === 'FIGHT' ? queuedAction.moveName?.replace(/-/g, ' ') : queuedAction.type === 'ITEM' ? queuedAction.itemKey?.replace(/-/g, ' ') : queuedAction.type.toLowerCase()}
                </Typography>
                {isYours && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCancelAction(combatant.id);
                    }}
                    className="ml-auto w-12 h-12 shrink-0 flex items-center justify-center hover:bg-[var(--color-danger)]/30 transition-colors cursor-pointer text-[var(--text-core)] border-none"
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
          <div className="flex flex-wrap gap-1 min-h-[16px]">
            {(combatant.status_conditions || []).map((status) => (
              <Badge key={status.type} variant="status" className="text-[10px] py-0.5 font-bold uppercase">
                {status.type.slice(0, 3)}
              </Badge>
            ))}
            {Object.entries(combatant.stat_stages || {}).map(([stat, stage]) => {
              if (stage === 0) return null;
              const isPos = stage > 0;
              return (
                <Typography component="span" key={stat}
                  className={`text-[10px] font-black uppercase px-1 py-0.5 rounded border ${isPos ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20' : 'bg-ember-600/10 text-ember-400 border-ember-500/20'}`}>
                  {stat.substring(0, 3)} {isPos ? `+${stage}` : stage}
                </Typography>
              );
            })}
          </div>

          {/* HP Bar */}
          <div className="space-y-1 pt-0.5">
            <div className="h-2 w-full bg-[var(--bg-surface)]/60 rounded-full overflow-hidden border border-[var(--border-subtle)]/40 relative shadow-inner">
              <div
                className={`h-full rounded-full ${hpPercent > 50 ? 'bg-[var(--color-hp-high)]' : hpPercent > 20 ? 'bg-[var(--color-hp-med)]' : 'bg-[var(--color-hp-low)]'} transition-all duration-300`}
                style={{ width: `${hpPercent}%` }}
              />
            </div>
          </div>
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
      {/* 1. FIELD STATUS HUD (3-Column Top Header) */}
      <div className="grid grid-cols-3 gap-2 flex-shrink-0 px-4 max-w-lg mx-auto w-full">
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-16 relative overflow-hidden rounded-xl shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[10px] uppercase font-black leading-none mb-1.5 tracking-wider">Weather</Typography>
          <Typography component="span" className="text-xs font-black text-[var(--color-primary)] truncate w-full px-2 leading-none">
            🌤️ {session?.field_effects?.weather || 'Clear'}
          </Typography>
        </Card>
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-16 relative overflow-hidden rounded-xl border-t-2 border-t-highlight-500 shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[10px] uppercase font-black leading-none mb-1 tracking-wider">
            Round {session?.round || 1}
          </Typography>
          <Typography component="span" className="text-[10px] font-bold text-highlight-500 px-1.5 py-0.5 rounded max-w-[95%] font-mono uppercase tracking-wide leading-tight">
            {session?.phase?.replace(/_/g, ' ') || 'PLANNING'}
          </Typography>
        </Card>
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-16 relative overflow-hidden rounded-xl shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[10px] uppercase font-black leading-none mb-1.5 tracking-wider">Field</Typography>
          <Typography component="span" className="text-xs font-black text-[var(--color-success)] truncate w-full px-2 leading-none">
            {session?.field_effects?.trickRoom ? '🌀 Trick Room' : `🌱 ${session?.field_effects?.terrain || 'None'}`}
          </Typography>
        </Card>
      </div>

      {/* What happened last round (the DM's turn writes last_round_log) */}
      {(session?.last_round_log?.length ?? 0) > 0 && (
        <div className="px-4 max-w-lg mx-auto w-full flex-shrink-0">
          <Button variant="action" size="sm" fullWidth className="min-h-11 text-xs font-bold" onClick={() => setShowRoundLog(true)}>
            📜 Round {Math.max(1, (session?.round || 1) - 1)} results
          </Button>
        </div>
      )}
      <Modal isOpen={showRoundLog} onClose={() => setShowRoundLog(false)} title={`Round ${Math.max(1, (session?.round || 1) - 1)} results`}>
        <ol className="space-y-2 font-mono text-xs">
          {(session?.last_round_log || []).map((line: string, i: number) => (
            <li key={i}><Typography component="span" className="text-xs">{line}</Typography></li>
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
            <div className="w-[11.25rem] shrink-0 snap-center text-center py-6 border border-dashed border-[var(--border-subtle)] rounded-2xl opacity-40 italic text-xs flex items-center justify-center bg-[var(--bg-panel)]/40 h-[8.75rem]"><Typography>No active opponents</Typography></div>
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
        <div className="absolute inset-0 bg-[var(--bg-surface)]/90 backdrop-blur-md z-45 flex flex-col items-center justify-center p-6 text-center space-y-4 animate-in fade-in duration-300 rounded-2xl border border-[var(--color-danger)]/30">
          <div className="flex items-center justify-center gap-2 text-[var(--color-danger)]">
            <AlertCircle size={22} />
            <Typography variant="h3" className="font-extrabold uppercase tracking-wider text-sm">
              💀 Switch-in Required!
            </Typography>
          </div>
          <Typography variant="body" className="text-xs max-w-xs leading-normal">
            Your active Pokémon <strong className="text-[var(--color-danger)] font-bold capitalize">{currentFaint.name}</strong> has fainted. Select a benched teammate to deploy:
          </Typography>
          <div className="flex flex-wrap justify-center gap-3 pt-2 max-h-[50%] overflow-y-auto w-full">
            {myBenchedPokemon.map((b) => (
              <Button
                key={b.id}
                variant="action"
                disabled={b.current_hp <= 0}
                onClick={() => onResolveReplacement(b.id)}
                className="p-2.5 bg-[var(--bg-panel)] hover:bg-[var(--bg-surface)] rounded-xl flex flex-col items-center gap-1.5 border border-[var(--border-subtle)] min-w-[6.25rem] cursor-pointer"
              >
                <Sprite url={b.sprite_url} name={b.name} sprites={b.sprites} size="sm" />
                <Typography component="span" className="capitalize text-[10px] font-bold">{b.name}</Typography>
                <Typography component="span" color="subtle" className="text-[10px] font-mono">HP: {b.current_hp}/{b.max_hp}</Typography>
              </Button>
            ))}
            {myBenchedPokemon.length === 0 && (
              <Typography variant="body" color="subtle" className="italic text-[var(--text-core)] text-xs">
                No benched teammates left with HP!
              </Typography>
            )}
          </div>
        </div>
      )}

      {/* 6. TARGETING FLOATING BANNER (Absolute Overlay) */}
      {targetingInfo.isActive && (
        <div className="absolute bottom-2 left-2 right-2 max-w-md mx-auto p-3 bg-[var(--bg-panel)] border-2 border-highlight-400 rounded-xl shadow-xl flex flex-wrap justify-between items-center gap-2 px-4 animate-in slide-in-from-bottom-2 duration-300 z-30">
          {/* min-w keeps the hit allocator's target names readable; the buttons wrap below it on phones */}
          <div className="min-w-[14rem] flex-1">
            <Typography variant="h4" className="text-[var(--text-core)] font-black text-xs leading-tight uppercase tracking-wider">
              🎯 Select Target
            </Typography>
            <Typography variant="body" className="text-[var(--text-core)] text-xs leading-tight font-medium mt-0.5">
              Choose targets for <strong className="font-bold capitalize">{targetingInfo.moveName.replace(/-/g, ' ')}</strong>
            </Typography>
            {targetingInfo.hits > 0 && targetingInfo.potentialIds.length > 1 && (
              <div className="mt-2 bg-[var(--bg-surface)]/80 px-2 py-1.5 rounded-lg">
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
              className="px-3 text-xs font-bold min-h-11"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmTargets}
              disabled={!targetsReady}
              className="px-3 text-xs font-black uppercase tracking-wider min-h-11"
            >
              Confirm ({targetingInfo.selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      {/* 7. ITEM TARGETING BANNER (Absolute Overlay) */}
      {isItemTargeting && selectedItemKey && (
        <div className="absolute bottom-2 left-2 right-2 max-w-md mx-auto p-3 bg-[var(--bg-panel)] border-2 border-[var(--color-success)] rounded-xl shadow-xl flex justify-between items-center gap-2 px-4 animate-in slide-in-from-bottom-2 duration-300 z-30">
          <div className="min-w-0">
            <Typography variant="h4" className="text-[var(--text-core)] font-black text-xs leading-tight uppercase tracking-wider">
              🎒 Select Ally Target
            </Typography>
            <Typography variant="body" className="text-[var(--text-core)] text-xs leading-tight font-medium mt-0.5">
              Choose target for <strong className="font-bold capitalize">{selectedItemKey.replace(/-/g, ' ')}</strong>
            </Typography>
          </div>
          <Button
            variant="action"
            size="sm"
            onClick={() => {
              setIsItemTargeting(false);
              setSelectedItemKey(null);
              setSelectedActiveId(null);
            }}
            className="px-3 text-xs font-bold min-h-11"
          >
            Cancel
          </Button>
        </div>
      )}

      {/* 7. ACTION DRAWER / POPOVER FOR SELECTED ACTIVE POKEMON */}
      {selectedActiveId && !targetingInfo.isActive && !isItemTargeting && (() => {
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
                  <div className="p-3 bg-[var(--bg-surface)]/60 border border-[var(--color-success)]/20 rounded-xl flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <Typography component="span" className="text-[10px] font-black uppercase tracking-wider text-[var(--color-success)] block mb-0.5">
                        Action Ready
                      </Typography>
                      <Typography component="span" className="capitalize font-bold text-xs truncate block text-[var(--text-core)]">
                        {queuedAction.type === 'FIGHT' 
                          ? `⚔️ Fight: ${queuedAction.moveName?.replace(/-/g, ' ')}` 
                          : queuedAction.type === 'SWITCH' 
                          ? `🎒 Switch to ${combatants.find(c => c.id === queuedAction.newPokemonId)?.name || 'teammate'}` 
                          : queuedAction.type === 'ITEM' 
                          ? `💼 Use Item: ${queuedAction.itemKey?.replace(/-/g, ' ')}` 
                          : `🏃 Run`}
                      </Typography>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await onCancelAction(pkmn.id);
                      }}
                      className="py-1 px-3 text-xs font-bold uppercase tracking-wider min-h-11"
                    >
                      Cancel
                    </Button>
                  </div>
                );
              })()}
              {/* Menu Tabs */}
              <div className="flex gap-1 border-b border-[var(--border-subtle)] pb-2 flex-nowrap overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setActiveTab('FIGHT')}
                  className={`flex-1 min-w-[3.75rem] min-h-11 py-1.5 px-2 text-xs font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'FIGHT' ? 'bg-[var(--color-danger)]/20 text-[var(--text-core)] border-[var(--color-danger)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  ⚔️ Fight
                </button>
                <button
                  onClick={() => setActiveTab('POKEMON')}
                  className={`flex-1 min-w-[4.0625rem] min-h-11 py-1.5 px-2 text-xs font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'POKEMON' ? 'bg-[var(--color-primary)]/20 text-[var(--text-core)] border-[var(--color-primary)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  🎒 Party
                </button>
                <button
                  onClick={() => setActiveTab('BAG')}
                  className={`flex-1 min-w-[3.4375rem] min-h-11 py-1.5 px-2 text-xs font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'BAG' ? 'bg-[var(--color-success)]/20 text-[var(--text-core)] border-[var(--color-success)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  💼 Bag
                </button>
                <button
                  onClick={() => setActiveTab('RUN')}
                  className={`flex-1 min-w-[3.4375rem] min-h-11 py-1.5 px-2 text-xs font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'RUN' ? 'bg-highlight-500/20 text-[var(--text-core)] border-highlight-500' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  🏃 Run
                </button>
              </div>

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
                <BagPanel inventory={myTrainer.inventory} onUse={(itemId) => {
                  setSelectedItemKey(itemId);
                  setIsItemTargeting(true);
                  setSelectedActiveId(pkmn.id);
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
