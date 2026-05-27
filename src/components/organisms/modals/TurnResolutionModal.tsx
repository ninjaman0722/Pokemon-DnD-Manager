import React from 'react';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';

const TYPE_COLORS: Record<string, string> = {
	normal: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
	fire: 'bg-orange-600/20 text-orange-400 border-orange-600/30',
	water: 'bg-blue-600/20 text-blue-400 border-blue-600/30',
	electric: 'bg-yellow-500/25 text-yellow-400 border-yellow-500/30',
	grass: 'bg-green-600/20 text-green-400 border-green-600/30',
	ice: 'bg-cyan-500/25 text-cyan-400 border-cyan-500/30',
	fighting: 'bg-red-600/20 text-red-400 border-red-600/30',
	poison: 'bg-purple-600/20 text-purple-400 border-purple-600/30',
	ground: 'bg-amber-600/25 text-amber-400 border-amber-600/30',
	flying: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
	psychic: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
	bug: 'bg-lime-600/25 text-lime-400 border-lime-600/30',
	rock: 'bg-yellow-700/20 text-yellow-500 border-yellow-700/30',
	ghost: 'bg-violet-700/20 text-violet-400 border-violet-700/30',
	dragon: 'bg-indigo-700/20 text-indigo-400 border-indigo-700/30',
	dark: 'bg-stone-700/20 text-stone-400 border-stone-700/30',
	steel: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
	fairy: 'bg-pink-400/20 text-pink-300 border-pink-400/30',
};

export interface TurnResolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  previewActions: any[];
  chanceEvents: any[];
  dmOverrides: Record<string, any>;
  onOverrideChange: (key: string, value: any) => void;
  onExecute: () => Promise<void>;
  isExecuting: boolean;
}

export const TurnResolutionModal: React.FC<TurnResolutionModalProps> = ({
  isOpen,
  onClose,
  previewActions,
  chanceEvents,
  dmOverrides,
  onOverrideChange,
  onExecute,
  isExecuting
}) => {
  if (!isOpen) return null;

  // Exclude target-specific checks from the bottom list since they will be rendered inline inside target cards
  const globalChanceEvents = chanceEvents.filter(event => {
    const isTargetSpecific = event.type === 'Accuracy Check' || 
                             event.type === 'Critical Check' || 
                             (event.type === 'Ability Check' && event.targetId !== undefined && event.key.includes('_on_'));
    return !isTargetSpecific;
  });

  const groupedEvents = globalChanceEvents.reduce((acc: Record<string, any[]>, event) => {
    const type = event.type || 'General';
    if (!acc[type]) acc[type] = [];
    acc[type].push(event);
    return acc;
  }, {});

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="5xl"
      title={
        <Typography variant="h3" as="h2" className="text-amber-400 font-extrabold tracking-wide text-center">
          🔮 Round Turn Resolution Preview
        </Typography>
      }
    >
      <div className="space-y-6 text-[var(--text-core)] max-h-[75dvh] overflow-y-auto pr-2 custom-scrollbar">
        <Typography variant="body" color="subtle" className="text-xs">
          Review the estimated action outcomes below. You can physically roll real dice and toggle these overrides to force hits, misses, criticals, or status changes, then execute the round!
        </Typography>

        {/* 1. PREVIEWED ACTIONS TIMELINE */}
        <div className="space-y-4">
          <Typography variant="label" className="text-slate-400 uppercase tracking-widest text-[10px] font-bold border-b border-[var(--border-subtle)] pb-1.5 block">
            Action Order Timeline
          </Typography>

          {previewActions.length === 0 ? (
            <div className="text-center py-6 bg-[var(--bg-panel)]/50 rounded-xl border border-dashed border-[var(--border-subtle)] text-slate-500 italic text-sm">
              No actions currently queued. Close and select moves first!
            </div>
          ) : (
            <div className="space-y-3">
              {previewActions.map((action, idx) => (
                <div 
                  key={`preview-${action.pokemonId}-${idx}`}
                  className="p-4 bg-[var(--bg-panel)]/80 border border-[var(--border-subtle)] rounded-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="absolute top-0 left-0 w-1.5 h-full bg-amber-500"></div>

                  {/* Left Column: Actor & Move */}
                  <div className="space-y-2 pl-2 flex-1">
                    {/* Attacker title & Speed */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs bg-slate-800 text-amber-400 font-mono font-bold px-2 py-0.5 rounded shadow-inner">
                        #{idx + 1}
                      </span>
                      <Typography variant="h4" className="capitalize text-amber-200">
                        {action.pokemonName}
                      </Typography>
                      <span className="text-[10px] opacity-50 font-mono">Speed: {action.speed}</span>
                    </div>

                    {/* Attacker Action & Move badge */}
                    <div className="flex flex-col gap-1.5 pt-1">
                      {action.type === 'FIGHT' ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                              ⚔️ FIGHT
                            </span>
                            {action.moveType && (
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border tracking-widest ${TYPE_COLORS[action.moveType.toLowerCase()] || TYPE_COLORS.normal}`}>
                                {action.moveType}
                              </span>
                            )}
                          </div>
                          <Typography variant="body" className="text-sm font-bold capitalize">
                            Uses: <span className="text-red-400 font-black">{action.actionDetails.moveName?.replace(/-/g, ' ')}</span>
                          </Typography>
                        </div>
                      ) : action.type === 'SWITCH' ? (
                        <span className="text-blue-400 font-bold text-sm">🏃 Switch Out Action</span>
                      ) : (
                        <span className="text-emerald-400 font-bold text-sm">🎒 Sandbox Action ({action.type})</span>
                      )}
                      {action.resolutionText && (
                        <span className="text-red-400 italic text-xs animate-pulse">
                          {action.resolutionText}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Targets & Estimated Damages */}
                  <div className="space-y-2 shrink-0 w-full md:w-[480px]">
                    {action.targetResolutions?.map((res: any, rIdx: number) => {
                      const finalDamage = dmOverrides[`willHit_${action.pokemonId}_with_${action.actionDetails.moveName.replace(/ /g, '_')}_on_${res.targetId}`] === false 
                        ? 0 
                        : res.expectedDamage;
                      
                      const isFaint = res.resolutionText?.includes('FAINTED');

                      return (
                        <div 
                          key={`res-${res.targetId}-${rIdx}`}
                          className="flex flex-col gap-2 p-3 bg-[var(--bg-surface)]/60 rounded-xl border border-[var(--border-subtle)] text-xs w-full shadow-inner"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <span className="capitalize font-bold text-slate-300 text-sm">On {res.targetName}</span>
                            <div className="flex items-center gap-2">
                              {res.isStab && (
                                <span className="bg-amber-950/80 border border-amber-500/40 text-amber-300 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                  STAB
                                </span>
                              )}
                              {res.multiplier > 1 ? (
                                <span className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                  x{res.multiplier} Super Effective
                                </span>
                              ) : res.multiplier < 1 && res.multiplier > 0 ? (
                                <span className="bg-orange-950/80 border border-orange-500/40 text-orange-300 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                  x{res.multiplier} Not Effective
                                </span>
                              ) : res.multiplier === 0 ? (
                                <span className="bg-slate-900 border border-slate-700 text-slate-400 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                  Immune
                                </span>
                              ) : null}

                              {isFaint ? (
                                <span className="bg-red-950 text-red-400 border border-red-500/30 font-black rounded px-1.5 py-0.5 text-[10px] animate-pulse">
                                  FAINTED!
                                </span>
                              ) : (
                                <span className="font-mono font-bold text-orange-400 text-sm">
                                  {finalDamage} HP
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Target-Specific Overrides (Inline Checkboxes) */}
                          {res.chances && res.chances.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/45 mt-1.5">
                              {res.chances.map((event: any) => {
                                const isParentChecked = event.dependsOn ? (dmOverrides[event.dependsOn] !== false) : true;
                                if (!isParentChecked) return null;

                                return (
                                  <label 
                                    key={event.key} 
                                    className="flex items-center gap-2 px-2.5 py-1 bg-slate-900/60 hover:bg-slate-900/90 border border-slate-800 rounded-lg text-[10px] transition-colors cursor-pointer text-slate-300 hover:text-white font-sans"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={!!dmOverrides[event.key]}
                                      onChange={(e) => onOverrideChange(event.key, e.target.checked)}
                                      className="form-checkbox h-3.5 w-3.5 bg-slate-800 border-slate-700 rounded text-amber-500 focus:ring-amber-500 cursor-pointer"
                                    />
                                    <span className="capitalize leading-none font-bold">
                                      {event.type === 'Accuracy Check' ? 'Hit?' : event.type === 'Critical Check' ? 'Critical Hit?' : event.label.split('?')[0] + '?'}
                                      <span className="opacity-50 font-normal ml-1 font-mono">({event.chance}%)</span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. CHANCE RESOLUTIONS LIST WITH DUAL DISPLAY CHECKS */}
        {chanceEvents.length > 0 && (
          <div className="space-y-4">
            <Typography variant="label" className="text-slate-400 uppercase tracking-widest text-[10px] font-bold border-b border-[var(--border-subtle)] pb-1.5 block">
              DM Override Roll Resolution Checks
            </Typography>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.entries(groupedEvents).map(([type, events]) => (
                <div key={type} className="p-4 bg-[var(--bg-panel)]/50 border border-[var(--border-subtle)] rounded-xl space-y-3">
                  <Typography variant="h4" className="text-amber-300 font-bold border-b border-slate-800 pb-1 flex items-center gap-2">
                    {type === 'Status Check' ? '💫 Status Condition Checks' : type === 'Accuracy Check' ? '🎯 Move Accuracy Rolls' : type === 'Critical Check' ? '✨ Critical Hit Rolls' : '🎲 Procs & Events'}
                  </Typography>

                  <div className="space-y-2">
                    {events.map((event) => {
                      // Checkbox is hidden if its parent check (dependsOn) is overridden to unchecked
                      const isParentChecked = event.dependsOn ? (dmOverrides[event.dependsOn] !== false) : true;
                      if (!isParentChecked) return null; // HIDES DEPENDENT CHECKS DYNAMICALLY!

                      // Handles exclusive selections like snapping out of confusion vs self-damage
                      const otherCheckedInGroup = event.mutuallyExclusiveGroup &&
                        Object.entries(dmOverrides).some(([key, val]) => {
                          const other = chanceEvents.find(e => e.key === key);
                          return val === true && other?.mutuallyExclusiveGroup === event.mutuallyExclusiveGroup && other.key !== event.key;
                        });

                      const isGroupDisabled = otherCheckedInGroup;

                      return (
                        <label 
                          key={event.key} 
                          className={`flex items-center gap-3 p-2 bg-[var(--bg-surface)]/40 hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs transition-colors cursor-pointer ${
                            isGroupDisabled ? 'opacity-40 cursor-not-allowed' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={!!dmOverrides[event.key]}
                            disabled={!!isGroupDisabled}
                            onChange={(e) => onOverrideChange(event.key, e.target.checked)}
                            className="form-checkbox h-4 w-4 bg-slate-800 border-slate-700 rounded text-amber-500 focus:ring-amber-500 cursor-pointer disabled:cursor-not-allowed"
                          />
                          <span className="capitalize flex-1 leading-tight text-slate-200 font-sans">
                            {event.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. BUTTON CONTROLS FOOTER */}
      <div className="flex gap-4 pt-4 border-t border-[var(--border-subtle)] mt-6">
        <Button 
          variant="action" 
          onClick={onClose} 
          disabled={isExecuting}
          className="flex-1 py-3 text-sm cursor-pointer"
        >
          Cancel
        </Button>
        <Button 
          variant="primary" 
          onClick={onExecute} 
          disabled={isExecuting || previewActions.length === 0}
          className="flex-1 py-3 text-sm font-bold bg-gradient-to-r from-red-600 via-orange-500 to-red-600 border-none shadow-lg shadow-red-950/20 text-white cursor-pointer relative overflow-hidden flex items-center justify-center gap-2"
        >
          {isExecuting ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              Executing turn...
            </span>
          ) : (
            <span className="flex items-center gap-2 uppercase tracking-wider">
              Execute Round Actions ⚔️
            </span>
          )}
        </Button>
      </div>
    </Modal>
  );
};
