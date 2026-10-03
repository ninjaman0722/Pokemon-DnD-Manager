import React, { useState, useEffect, useRef } from 'react';
import { Card } from '../../atoms/Card';
import { Button } from '../../atoms/Button';
import { Sprite } from '../../atoms/PokemonSprite';
import { ItemSprite } from '../../atoms/ItemSprite';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { Modal } from '../../atoms/Modal';
import { fetchMoveData } from '../../../utils/pokeApi';
import { getCustomAbilitiesList } from '../../../firebase/db';
import { AlertCircle, X } from 'lucide-react';
import type { PokemonInstance, Trainer } from '../../../schema';

export interface Combatant extends PokemonInstance {
  side: 'player' | 'opponent';
  initiative: number;
  moves_details?: Record<string, any>;
  active_perks?: any[];
  custom_ability?: any;
}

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
  const [moveDetails, setMoveDetails] = useState<Record<string, any>>({});
  const [isLoadingMove, setIsLoadingMove] = useState(false);
  const [customAbilities, setCustomAbilities] = useState<any[]>([]);

  useEffect(() => {
    const campaignId = session?.campaign_id;
    if (!campaignId) return;
    let active = true;
    getCustomAbilitiesList(campaignId).then(list => {
      if (active) setCustomAbilities(list);
    }).catch(err => console.error("Failed to load custom abilities in TrainerBattlePanel", err));
    return () => {
      active = false;
    };
  }, [session?.campaign_id]);


  // Item Targeting
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [isItemTargeting, setIsItemTargeting] = useState(false);

  // VTT Interactive Targeting State
  const [targetingInfo, setTargetingInfo] = useState<{
    isActive: boolean;
    attackerId: string;
    moveName: string;
    targetType: string;
    potentialIds: string[];
    selectedIds: string[];
  }>({
    isActive: false,
    attackerId: '',
    moveName: '',
    targetType: 'selected-pokemon',
    potentialIds: [],
    selectedIds: []
  });

  const getTrainerName = (ownerId: string, originalTrainer?: string) => {
    if (!ownerId || ownerId === 'wild') return originalTrainer || 'Wild';
    const trainer = trainers.find(t => t.id === ownerId);
    return trainer ? trainer.name : (originalTrainer || 'Unknown Trainer');
  };

  // 1. Resolve Combatants
  const playerTeamIds: string[] = session?.playerTeamIds || [];
  const opponentTeamIds: string[] = session?.opponentTeamIds || [];
  const customOpponents: PokemonInstance[] = session?.customOpponents || [];
  const turnOrder = session?.turn_order || [];

  const combatants: Combatant[] = [];

  playerTeamIds.forEach(id => {
    const p = pokemonInstances.find(x => x.id === id);
    if (p) {
      const cleanAbId = (p.ability_id || '').toLowerCase().trim();
      const customAbility = customAbilities.find(
        (a: any) => a.id.toLowerCase() === cleanAbId || a.name.toLowerCase() === cleanAbId
      ) || null;
      combatants.push({
        ...p,
        side: 'player',
        original_trainer: getTrainerName(p.owner_id, p.original_trainer),
        initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0,
        custom_ability: customAbility
      } as any);
    }
  });

  opponentTeamIds.forEach(id => {
    const p = pokemonInstances.find(x => x.id === id);
    if (p) {
      const cleanAbId = (p.ability_id || '').toLowerCase().trim();
      const customAbility = customAbilities.find(
        (a: any) => a.id.toLowerCase() === cleanAbId || a.name.toLowerCase() === cleanAbId
      ) || null;
      combatants.push({
        ...p,
        side: 'opponent',
        original_trainer: getTrainerName(p.owner_id, p.original_trainer),
        initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0,
        custom_ability: customAbility
      } as any);
    }
  });

  customOpponents.forEach(p => {
    const cleanAbId = (p.ability_id || '').toLowerCase().trim();
    const customAbility = customAbilities.find(
      (a: any) => a.id.toLowerCase() === cleanAbId || a.name.toLowerCase() === cleanAbId
    ) || null;
    combatants.push({
      ...p,
      side: 'opponent',
      original_trainer: getTrainerName(p.owner_id || 'wild', p.original_trainer),
      initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0,
      custom_ability: customAbility
    } as any);
  });

  const activePokemonIds: string[] = session?.active_pokemon_ids || [];
  const activeCombatants = combatants.filter(c => activePokemonIds.includes(c.id));
  const myActivePokemon = activeCombatants.filter(c => c.owner_id === myTrainer.id);

  // Pre-fetch move details for active pokemon
  useEffect(() => {
    const fetchAllActiveMoves = async () => {
      const movesToFetch = new Set<string>();
      myActivePokemon.forEach(pkmn => {
        (pkmn.moveset || []).forEach(m => {
          if (m && !moveDetails[m]) {
            movesToFetch.add(m);
          }
        });
      });
      if (movesToFetch.size === 0) return;
      
      for (const m of movesToFetch) {
        try {
          const detail = await fetchMoveData(m, roomId);
          setMoveDetails(prev => ({ ...prev, [m]: detail }));
        } catch (e) {
          console.error(`Failed to prefetch move ${m}`, e);
        }
      }
    };
    fetchAllActiveMoves();
  }, [myActivePokemon, roomId]);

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
      const moveData = await fetchMoveData(moveName, roomId);
      const targetType = moveData.target || 'selected-pokemon';
      const attacker = activeCombatants.find(c => c.id === attackerId);
      if (!attacker) return;

      const potentialOpponents = activeCombatants.filter(c => c.side !== attacker.side && c.current_hp > 0).map(c => c.id);
      const potentialAllies = activeCombatants.filter(c => c.side === attacker.side && c.current_hp > 0).map(c => c.id);
      const allOthers = activeCombatants.filter(c => c.id !== attackerId && c.current_hp > 0).map(c => c.id);

      let potentials: string[] = [];
      let initialSelected: string[] = [];

      switch (targetType) {
        case 'selected-pokemon':
        case 'specific-move':
        case 'random-opponent':
          potentials = potentialOpponents;
          break;
        case 'user-or-ally':
          potentials = potentialAllies;
          break;
        case 'ally':
          potentials = potentialAllies.filter(id => id !== attackerId);
          break;
        case 'all-opponents':
          potentials = potentialOpponents;
          initialSelected = potentialOpponents;
          break;
        case 'all-other-pokemon':
          potentials = allOthers;
          initialSelected = allOthers;
          break;
        case 'user-and-allies':
        case 'all-allies':
          potentials = potentialAllies;
          initialSelected = potentialAllies;
          break;
        case 'user':
        case 'users-field':
        case 'opponents-field':
        case 'entire-field':
          // Auto-targets self / field immediately
          await onQueueAction(attackerId, {
            type: 'FIGHT',
            moveName,
            targetIds: [attackerId]
          });
          setActiveTab(null);
          setSelectedActiveId(null);
          return;
        default:
          potentials = potentialOpponents;
          break;
      }

      // Pre-cache details
      setMoveDetails(prev => ({ ...prev, [moveName]: moveData }));

      setTargetingInfo({
        isActive: true,
        attackerId,
        moveName,
        targetType,
        potentialIds: potentials,
        selectedIds: initialSelected
      });
      setActiveTab(null);
    } catch (e) {
      console.error('Failed to setup targeting', e);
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

    if (!targetingInfo.isActive || !targetingInfo.potentialIds.includes(cardId)) return;

    const isSingleTarget = [
      'selected-pokemon',
      'specific-move',
      'random-opponent',
      'user-or-ally',
      'ally'
    ].includes(targetingInfo.targetType);

    setTargetingInfo(prev => {
      if (isSingleTarget) {
        return { ...prev, selectedIds: prev.selectedIds.includes(cardId) ? [] : [cardId] };
      } else {
        return {
          ...prev,
          selectedIds: prev.selectedIds.includes(cardId)
            ? prev.selectedIds.filter(id => id !== cardId)
            : [...prev.selectedIds, cardId]
        };
      }
    });
  };

  const handleConfirmTargets = async () => {
    if (targetingInfo.selectedIds.length === 0) return;
    await onQueueAction(targetingInfo.attackerId, {
      type: 'FIGHT',
      moveName: targetingInfo.moveName,
      targetIds: targetingInfo.selectedIds
    });
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: []
    });
    setSelectedActiveId(null);
  };

  const handleCancelTargeting = () => {
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: []
    });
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
      targetStyle = 'border-amber-400 ring-4 ring-amber-400/60 shadow-[var(--shadow-card)] scale-[1.02] z-10';
    } else if (isTargetable) {
      targetStyle = 'border-dashed border-amber-500/70 hover:border-amber-400 cursor-pointer animate-pulse';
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
              <Typography variant="caption" color="subtle" className="text-[9px] leading-none block">
                {combatant.original_trainer}
              </Typography>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              <Typography variant="caption" className="font-mono text-[10px] opacity-60">
                Lv.{combatant.level}
              </Typography>
              {combatant.side === 'player' && (
                <Typography component="span" className="text-[9px] font-mono font-bold text-[var(--text-core)] leading-none">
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
                <Typography component="span" className="bg-[var(--color-primary)] text-white text-[7px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow">
                  YOURS
                </Typography>
              ) : isAlly ? (
                <Typography component="span" className="bg-[var(--bg-surface)] text-[var(--text-core)] text-[7px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow">
                  ALLY
                </Typography>
              ) : null}

              {queuedAction && (
                <Typography component="span" className="bg-[var(--color-success)] text-white text-[7px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow animate-pulse">
                  Ready
                </Typography>
              )}
            </div>

            {isTargeted && (
              <div className="absolute inset-0 bg-amber-500/20 backdrop-blur-[0.5px] flex flex-col items-center justify-center">
                <Typography component="span" className="text-[9px] font-black text-amber-300 drop-shadow-[var(--shadow-card)] tracking-widest leading-none">
                  TARGETED
                </Typography>
                <Typography component="span" className="text-sm mt-0.5 leading-none">🎯</Typography>
              </div>
            )}
          </div>

          {/* Status Conditions & Stat Stages */}
          <div className="flex flex-wrap gap-1 min-h-[16px]">
            {(combatant.status_conditions || []).map((status) => (
              <Badge key={status.type} variant="status" className="text-[8px] py-0.5 font-bold uppercase">
                {status.type.slice(0, 3)}
              </Badge>
            ))}
            {Object.entries(combatant.stat_stages || {}).map(([stat, stage]) => {
              if (stage === 0) return null;
              const isPos = stage > 0;
              return (
                <Typography component="span" key={stat}
                  className={`text-[7px] font-black uppercase px-1 py-0.5 rounded border ${isPos ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20' : 'bg-orange-600/10 text-orange-400 border-orange-500/20'}`}>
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

        {/* Action Status Indicator */}
        {queuedAction && (
          <div className="bg-[var(--color-success)]/70 border-t border-[var(--color-success)]/30 p-1 text-center text-[9px] font-bold text-[var(--color-success)] flex items-center justify-center gap-1">
            <Typography component="span" >Queued:</Typography>
            <Typography component="span" className="capitalize truncate max-w-[7.5rem]">
              {queuedAction.type === 'FIGHT' ? queuedAction.moveName?.replace(/-/g, ' ') : queuedAction.type}
            </Typography>
            {isYours && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCancelAction(combatant.id);
                }}
                className="ml-auto w-4 h-4 flex items-center justify-center rounded-full bg-[var(--color-success)] hover:bg-[var(--color-danger)] hover:text-white transition-colors cursor-pointer text-[var(--color-success)] border-none"
                title="Cancel Action"
              >
                <X size={8} />
              </button>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="h-full min-h-[26.25rem] flex flex-col justify-start overflow-hidden relative pb-1 gap-3 select-none">
      {/* 1. FIELD STATUS HUD (3-Column Top Header) */}
      <div className="grid grid-cols-3 gap-2 flex-shrink-0 px-4 max-w-lg mx-auto w-full">
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-14 relative overflow-hidden rounded-xl shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[8px] uppercase font-black opacity-60 leading-none mb-1.5 tracking-wider">Weather</Typography>
          <Typography component="span" className="text-[10px] font-black text-[var(--color-primary)] truncate w-full px-2 leading-none">
            🌤️ {session?.field_effects?.weather || 'Clear'}
          </Typography>
        </Card>
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-14 relative overflow-hidden rounded-xl border-t-2 border-t-amber-500 shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[8px] uppercase font-black opacity-60 leading-none mb-1 tracking-wider">
            Round {session?.round || 1}
          </Typography>
          <Typography component="span" className="text-[8px] font-bold bg-slate-850 text-amber-500 px-1.5 py-0.5 rounded truncate max-w-[95%] font-mono uppercase tracking-wide leading-none">
            {session?.phase?.replace(/_/g, ' ') || 'PLANNING'}
          </Typography>
        </Card>
        <Card variant="panel" padding="none" className="flex flex-col items-center justify-center text-center bg-[var(--bg-panel)]/70 border-[var(--border-subtle)] py-1.5 h-14 relative overflow-hidden rounded-xl shadow-md" elevation={1}>
          <Typography variant="caption" className="text-[8px] uppercase font-black opacity-60 leading-none mb-1.5 tracking-wider">Field</Typography>
          <Typography component="span" className="text-[10px] font-black text-[var(--color-success)] truncate w-full px-2 leading-none">
            {session?.field_effects?.trickRoom ? '🌀 Trick Room' : `🌱 ${session?.field_effects?.terrain || 'None'}`}
          </Typography>
        </Card>
      </div>

      {/* 2. OPPONENTS CAROUSEL */}
      <div className="flex-grow flex flex-col justify-center min-h-[14.375rem] max-h-[17.8125rem] relative overflow-hidden">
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
      <div className="flex-grow flex flex-col justify-center min-h-[14.375rem] max-h-[17.8125rem] relative overflow-hidden">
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
                <Typography component="span" className="text-[9px] opacity-60 font-mono">HP: {b.current_hp}/{b.max_hp}</Typography>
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
        <div className="absolute bottom-2 left-2 right-2 max-w-md mx-auto p-3 bg-gradient-to-r from-amber-600 to-yellow-600 border border-amber-400 backdrop-blur-md rounded-xl shadow-xl flex justify-between items-center px-4 animate-in slide-in-from-bottom-2 duration-300 z-30">
          <div className="min-w-0">
            <Typography variant="h4" className="text-[var(--text-core)] font-black text-xs leading-tight uppercase tracking-wider">
              🎯 Select Target
            </Typography>
            <Typography variant="body" className="text-[var(--text-core)] text-[10px] leading-tight font-medium mt-0.5">
              Choose targets for <strong className="font-bold capitalize">{targetingInfo.moveName.replace(/-/g, ' ')}</strong>
            </Typography>
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="action"
              size="sm"
              onClick={handleCancelTargeting}
              className="py-1 px-2.5 text-[10px] font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)] text-white border-[var(--border-subtle)] cursor-pointer h-7"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmTargets}
              disabled={targetingInfo.selectedIds.length === 0}
              className="py-1 px-3 text-[10px] font-black bg-[var(--color-danger)] hover:bg-[var(--color-danger)] text-white disabled:opacity-50 cursor-pointer border border-[var(--color-danger)] uppercase tracking-wider shadow h-7"
            >
              Confirm ({targetingInfo.selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      {/* 7. ITEM TARGETING BANNER (Absolute Overlay) */}
      {isItemTargeting && selectedItemKey && (
        <div className="absolute bottom-2 left-2 right-2 max-w-md mx-auto p-3 bg-gradient-to-r from-emerald-600 to-teal-600 border border-[var(--color-success)] backdrop-blur-md rounded-xl shadow-xl flex justify-between items-center px-4 animate-in slide-in-from-bottom-2 duration-300 z-30">
          <div className="min-w-0">
            <Typography variant="h4" className="text-white font-black text-xs leading-tight uppercase tracking-wider">
              🎒 Select Ally Target
            </Typography>
            <Typography variant="body" className="text-[var(--color-success)] text-[10px] leading-tight font-medium mt-0.5">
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
            className="py-1 px-2.5 text-[10px] font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)] text-white border-[var(--border-subtle)] cursor-pointer h-7"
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
            title={`Command: ${pkmn.name || pkmn.species_id}`}
          >
            <div className="space-y-4">
              {/* Currently Queued Action Banner */}
              {(() => {
                const queuedAction = session?.queued_actions?.[pkmn.id];
                if (!queuedAction) return null;
                return (
                  <div className="p-3 bg-[var(--bg-surface)]/60 border border-[var(--color-success)]/20 rounded-xl flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <Typography component="span" className="text-[9px] font-black uppercase tracking-wider text-[var(--color-success)] block mb-0.5 animate-pulse">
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
                      className="py-1 px-3 text-[10px] font-bold uppercase tracking-wider h-8"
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
                  className={`flex-1 min-w-[3.75rem] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'FIGHT' ? 'bg-[var(--color-danger)]/40 text-[var(--color-danger)] border-[var(--color-danger)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  ⚔️ Fight
                </button>
                <button
                  onClick={() => setActiveTab('POKEMON')}
                  className={`flex-1 min-w-[4.0625rem] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'POKEMON' ? 'bg-[var(--color-primary)]/40 text-[var(--color-primary)] border-[var(--color-primary)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  🎒 Party
                </button>
                <button
                  onClick={() => setActiveTab('BAG')}
                  className={`flex-1 min-w-[3.4375rem] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'BAG' ? 'bg-[var(--color-success)]/40 text-[var(--color-success)] border-[var(--color-success)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  💼 Bag
                </button>
                <button
                  onClick={() => setActiveTab('RUN')}
                  className={`flex-1 min-w-[3.4375rem] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'RUN' ? 'bg-amber-950/40 text-amber-400 border-amber-500/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}
                >
                  🏃 Run
                </button>
              </div>

              {/* Tab Content: FIGHT */}
              {activeTab === 'FIGHT' && (
                <div className="space-y-3">
                  <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
                    Select a Move:
                  </Typography>
                  <div className="grid grid-cols-1 gap-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
                    {(pkmn.moveset || []).map((m) => {
                      if (!m) return null;
                      const detail = moveDetails[m];

                      const pkmnAny = pkmn as any;
                      const hasChoiceLockTrigger = 
                        pkmnAny.ability_id === 'gorilla-tactics' ||
                        pkmnAny.held_item_id?.toLowerCase().startsWith('choice-') ||
                        pkmnAny.custom_ability?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) ||
                        pkmnAny.custom_held_item?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) ||
                        pkmnAny.choice_lock_active;

                      const isLocked = !!(
                        pkmnAny.first_move_used &&
                        hasChoiceLockTrigger &&
                        m.toLowerCase().replace(/[\s_-]+/g, '') !== pkmnAny.first_move_used.toLowerCase().replace(/[\s_-]+/g, '')
                      );

                      return (
                        <Button
                          key={m}
                          variant="action"
                          size="sm"
                          disabled={isLoadingMove || isLocked}
                          onClick={() => handleEnterTargetingMode(pkmn.id, m)}
                          className={`w-full flex flex-col items-start gap-1 p-3 h-auto text-left cursor-pointer border rounded-xl transition-all ${
                            isLocked 
                              ? 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 opacity-60 cursor-not-allowed' 
                              : 'border-[var(--border-subtle)] hover:border-amber-500/50 bg-[var(--bg-panel)]/40 hover:bg-[var(--bg-surface)]/40'
                          }`}
                        >
                          <div className="flex justify-between items-center w-full">
                            <Typography component="span" className="font-bold capitalize text-sm text-[var(--text-core)] flex items-center gap-1">
                              {detail?.name || m.replace(/-/g, ' ')} {isLocked && <strong className="text-[var(--color-danger)] text-xs font-normal">🔒 Locked</strong>}
                            </Typography>
                            {detail && (
                              <Typography component="span" className="text-[9px] font-black uppercase px-2 py-0.5 rounded border tracking-widest bg-[var(--bg-surface)]/20 text-[var(--text-core)] border-[var(--border-subtle)]/30">
                                {detail.type}
                              </Typography>
                            )}
                          </div>
                          {detail && (
                            <div className="flex gap-4 text-[10px] text-[var(--text-core)] font-mono mt-0.5">
                              <Typography component="span">BP: <strong className="text-[var(--text-core)] font-bold">{detail.power ?? '—'}</strong></Typography>
                              <Typography component="span">Acc: <strong className="text-[var(--text-core)] font-bold">{detail.accuracy ? `${detail.accuracy}%` : '—'}</strong></Typography>
                              <Typography component="span">PP: <strong className="text-[var(--text-core)] font-bold">{detail.pp ?? '—'}</strong></Typography>
                            </div>
                          )}
                        </Button>
                      );
                    })}
                    {(pkmn.moveset || []).filter(Boolean).length === 0 && (
                      <Typography variant="body" color="subtle" className="italic py-4 text-center block text-xs">
                        No moves assigned to this Pokémon.
                      </Typography>
                    )}
                  </div>
                </div>
              )}

              {/* Tab Content: POKEMON (Party Switcher) */}
              {activeTab === 'POKEMON' && (
                <div className="space-y-3">
                  <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
                    Party Pokémon:
                  </Typography>
                  <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
                    {myTrainerParty.map((p) => {
                      const isActiveOnField = activePokemonIds.includes(p.id);
                      const isFaint = p.current_hp === 0;

                      return (
                        <div
                          key={p.id}
                          className="flex justify-between items-center p-3 bg-[var(--bg-panel)]/40 border border-[var(--border-subtle)] rounded-xl gap-4 flex-wrap"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)]/50 flex items-center justify-center shrink-0">
                              <Sprite url={p.sprite_url} name={p.name} sprites={p.sprites} size="sm" />
                            </div>
                            <div className="min-w-0">
                              <Typography component="span" className="capitalize font-bold text-xs leading-none truncate block mb-1">
                                {p.name}
                              </Typography>
                              <Typography component="span" className="text-[10px] font-mono opacity-50 block leading-none">
                                HP: {p.current_hp}/{p.max_hp}
                              </Typography>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            {isActiveOnField ? (
                              <Typography component="span" className="text-[9px] font-black text-[var(--color-success)] bg-[var(--color-success)]/40 border border-[var(--color-success)]/20 px-2 py-1 rounded uppercase tracking-wider">
                                ON FIELD
                              </Typography>
                            ) : isFaint ? (
                              <Typography component="span" className="text-[9px] font-black text-[var(--color-danger)] bg-[var(--color-danger)]/40 border border-[var(--color-danger)]/20 px-2 py-1 rounded uppercase tracking-wider">
                                FAINTED
                              </Typography>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleSwitchIn(p.id)}
                                className="text-[10px] font-bold py-1.5 px-3 uppercase tracking-wider"
                              >
                                Switch In
                              </Button>
                            )}

                            {onEditPokemon && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  onEditPokemon(p.id);
                                  setSelectedActiveId(null);
                                  setActiveTab(null);
                                }}
                                className="text-[10px] font-bold py-1.5 px-2 bg-transparent text-[var(--color-primary)] hover:underline border-none"
                              >
                                Summary
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tab Content: BAG */}
              {activeTab === 'BAG' && (
                <div className="space-y-3">
                  <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
                    Trainer Inventory:
                  </Typography>
                  <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
                    {Object.values(myTrainer.inventory || {}).map((item: any) => {
                      if (item.quantity <= 0) return null;
                      return (
                        <div
                          key={item.id}
                          className="flex justify-between items-center p-3 bg-[var(--bg-panel)]/40 border border-[var(--border-subtle)] rounded-xl gap-4"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {item.sprite_url ? (
                              <img src={item.sprite_url} alt={item.name} className="w-8 h-8 object-contain shrink-0 rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
                            ) : (
                              <ItemSprite id={item.id} name={item.name} size="sm" />
                            )}
                            <div className="min-w-0">
                              <Typography component="span" className="capitalize font-bold text-xs truncate block mb-0.5">
                                {item.name} <strong className="text-[10px] text-amber-500 font-mono">x{item.quantity}</strong>
                              </Typography>
                              <Typography component="span" className="text-[10px] text-[var(--text-core)] block leading-tight truncate">
                                {item.effect_text || 'No effect text.'}
                              </Typography>
                            </div>
                          </div>
                          
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setSelectedItemKey(item.id);
                              setIsItemTargeting(true);
                              setSelectedActiveId(pkmn.id);
                              setActiveTab(null);
                            }}
                            className="text-[10px] font-bold py-1.5 px-3 uppercase tracking-wider shrink-0"
                          >
                            Use
                          </Button>
                        </div>
                      );
                    })}
                    {Object.values(myTrainer.inventory || {}).filter((i: any) => i.quantity > 0).length === 0 && (
                      <Typography variant="body" color="subtle" className="italic py-4 text-center block text-xs">
                        Your Bag is empty.
                      </Typography>
                    )}
                  </div>
                </div>
              )}

              {/* Tab Content: RUN */}
              {activeTab === 'RUN' && (
                <div className="text-center py-4 space-y-4">
                  <Typography variant="body" className="text-sm">
                    Are you sure you want to attempt to flee from this battle?
                  </Typography>
                  <Typography variant="caption" color="subtle" className="text-[10px] leading-normal block max-w-xs mx-auto">
                    Note: Running will notify the DM, who will decide if you escape successfully based on abilities, held items, and speed.
                  </Typography>
                  <div className="flex justify-center gap-3 pt-2">
                    <Button
                      variant="ghost"
                      onClick={() => setActiveTab('FIGHT')}
                      className="text-xs px-4 py-2"
                    >
                      Cancel
                    </Button>
                    <Button variant="primary"
                      onClick={handleConfirmRun}
                      className="text-xs px-5 py-2 font-bold uppercase tracking-wider">
                      Confirm Flee 🏃
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Modal>
        );
      })()}
    </div>
  );
};
