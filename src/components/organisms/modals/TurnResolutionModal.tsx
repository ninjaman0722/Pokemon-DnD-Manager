import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';

import { TYPE_COLORS } from '../../../utils/constants';
import { getCustomList } from '../../../firebase/db';
import { isAnswered, type Roll } from '../../../engine/rolls';
import type { PreviewAction } from '../../../engine/TurnResolver';
import { allocatedHits } from '../../../engine/battleSetup';
import { HitAllocator } from '../../molecules/HitAllocator';

// Helper to generate a consistent color for unknown types
function getCustomTypeColor(type: string): string {
	let hash = 0;
	for (let i = 0; i < type.length; i++) {
		hash = type.charCodeAt(i) + ((hash << 5) - hash);
	}
	const hue = Math.abs(hash) % 360;
	return `hsl(${hue}, 70%, 40%)`;
}

interface TurnResolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The turn as the resolver's dry run played it (previewTurn), in the order the actions ran */
  previewActions: PreviewAction[];
  /** Rolls the turn needs (from the same dry run), in the order the resolver asks for them */
  rolls: Roll[];
  dmOverrides: Record<string, any>;
  onOverrideChange: (key: string, value: any) => void;
  onExecute: () => Promise<void>;
  isExecuting: boolean;
}

export const TurnResolutionModal: React.FC<TurnResolutionModalProps> = ({
  isOpen,
  onClose,
  previewActions,
  rolls,
  dmOverrides,
  onOverrideChange,
  onExecute,
  isExecuting
}) => {
  const { roomId } = useParams<{ roomId: string }>();
  const [customTypeColors, setCustomTypeColors] = useState<Record<string, string>>({});

  useEffect(() => {
    let isMounted = true;
    const loadCampaignData = async () => {
      if (roomId && isOpen) {
        try {
          const customTypes = await getCustomList(roomId, 'types');
          if (!isMounted) return;
          const colorMap: Record<string, string> = {};
          for (const ct of customTypes) {
            if (ct.color_hex) {
              colorMap[ct.name.toLowerCase()] = ct.color_hex;
            }
          }
          if (isMounted) {
            setCustomTypeColors(colorMap);
          }
        } catch (e) {
          if (isMounted) {
            console.warn("Failed to load custom types", e);
          }
        }
      }
    };
    loadCampaignData();
    return () => {
      isMounted = false;
    };
  }, [roomId, isOpen]);

  if (!isOpen) return null;

  const unanswered = rolls.filter(r => !isAnswered(r, dmOverrides[r.key])).length;
  // A multi-hit move the DM re-split here must hand out exactly its hit count (Magic Missile rule)
  const unsplit = previewActions.filter(a => a.multiHit && dmOverrides[a.multiHit.key] && allocatedHits(dmOverrides[a.multiHit.key]) !== a.multiHit.hits).length;
  const pick = (selected: boolean) =>
    `min-h-[44px] min-w-[44px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
      selected
        ? 'bg-[var(--color-warning)] border-[var(--color-warning)] text-[var(--color-on-condition)]'
        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)] hover:bg-[var(--bg-panel)]'
    }`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="5xl"
      title={
        <Typography component="span" className="text-highlight-400 font-extrabold tracking-wide text-center block w-full">
          🔮 Round Turn Resolution Preview
        </Typography>
      }
    >
      <div className="space-y-6 text-[var(--text-core)] max-h-[75dvh] overflow-y-auto pr-2 custom-scrollbar">
        <Typography variant="body" color="subtle" className="text-xs">
          Roll real dice at the table for each roll below and enter the result. Damage shows the range over the damage roll (85–100) until you enter it. The round executes once every roll is answered.
        </Typography>

        {/* 1. PREVIEWED ACTIONS TIMELINE */}
        <div className="space-y-4">
          <Typography variant="label" className="text-[var(--text-core)] uppercase tracking-widest text-[10px] font-bold border-b border-[var(--border-subtle)] pb-1.5 block">
            Action Order Timeline
          </Typography>

          {previewActions.length === 0 ? (
            <div className="text-center py-6 bg-[var(--bg-panel)]/50 rounded-xl border border-dashed border-[var(--border-subtle)] text-[var(--text-core)] italic text-sm">
              No actions currently queued. Close and select moves first!
            </div>
          ) : (
            <div className="space-y-3">
              {previewActions.map((action, idx) => {
                return (
                  <div 
                    key={`preview-${action.pokemonId}-${idx}`}
                    className="p-4 rounded-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-300 bg-gradient-to-r from-[var(--bg-panel)] to-[var(--bg-surface)] border border-highlight-500/10"
                  >
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-highlight-500 shadow-[var(--shadow-card)]"></div>

                    {/* Left Column: Actor & Move */}
                    <div className="space-y-2 pl-2 flex-1">
                      {/* Attacker title & Speed */}
                      <div className="flex items-center gap-2">
                        <Typography component="span" className="text-xs bg-[var(--bg-surface)] text-highlight-400 font-mono font-bold px-2 py-0.5 rounded shadow-inner">
                          #{idx + 1}
                        </Typography>
                        <Typography variant="h4" className="capitalize text-highlight-200">
                          {action.pokemonName}
                        </Typography>
                        <Typography component="span" className="text-[10px] opacity-50 font-mono">Speed: {action.speed}</Typography>
                      </div>

                      {/* Attacker Action & Move badge */}
                      <div className="flex flex-col gap-1.5 pt-1">
                        {action.type === 'FIGHT' ? (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <Typography component="span" className="text-[10px] font-black text-[var(--text-core)] uppercase tracking-widest block">
                                ⚔️ FIGHT
                              </Typography>
                              {action.moveType && (() => {
                                const knownColorClasses = TYPE_COLORS[action.moveType.toLowerCase()];
                                const fallbackColor = !knownColorClasses ? (customTypeColors[action.moveType.toLowerCase()] || getCustomTypeColor(action.moveType)) : null;
                                return (
                                  <Typography component="span" className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border tracking-widest ${knownColorClasses || 'text-white shadow-inner'}`}
                                    style={fallbackColor ? { backgroundColor: fallbackColor, borderColor: fallbackColor } : undefined}>
                                    {action.moveType}
                                  </Typography>
                                );
                              })()}
                            </div>
                            <Typography variant="body" className="text-sm font-bold capitalize">
                              Uses: <strong className="text-[var(--color-danger)] font-black">{action.actionDetails.moveName?.replace(/-/g, ' ')}</strong>
                            </Typography>
                            {action.multiHit && action.multiHit.candidates.length > 1 && (
                              <HitAllocator
                                targets={action.multiHit.candidates}
                                allocation={dmOverrides[action.multiHit.key] ?? action.multiHit.allocation}
                                total={action.multiHit.hits}
                                onChange={next => onOverrideChange(action.multiHit.key, next)}
                              />
                            )}
                          </div>
                        ) : action.type === 'SWITCH' ? (
                          <Typography component="span" className="text-[var(--color-primary)] font-bold text-sm">🏃 Switch Out Action</Typography>
                        ) : action.type === 'ITEM' ? (
                          <Typography variant="body" className="text-sm font-bold capitalize">
                            🎒 Uses: <strong className="text-[var(--text-core)] font-black">{String(action.actionDetails.itemKey || 'an item').replace(/-/g, ' ')}</strong>
                            {action.actionDetails.itemMove && <> on <strong className="text-[var(--text-core)] font-black">{String(action.actionDetails.itemMove).replace(/-/g, ' ')}</strong></>}
                          </Typography>
                        ) : (
                          <Typography component="span" className="text-[var(--color-success)] font-bold text-sm">🏃 Run</Typography>
                        )}
                        {action.resolutionText && action.type === 'ITEM' && (
                          <Typography component="span" className="text-[var(--text-core)] text-xs">
                            {action.resolutionText}
                          </Typography>
                        )}
                        {action.resolutionText && action.type !== 'ITEM' && (
                          <Typography component="span" className="text-[var(--color-danger)] italic text-xs animate-pulse">
                            {action.resolutionText}
                          </Typography>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Targets & Estimated Damages */}
                    <div className="space-y-2 shrink-0 w-full md:w-[30rem]">
                      {action.targetResolutions?.map((res, rIdx) => {
                        const damageText = res.minDamage !== undefined && res.minDamage !== res.expectedDamage
                          ? `${res.minDamage}–${res.expectedDamage} HP`
                          : `${res.expectedDamage} HP`;
                        const isFaint = res.resolutionText?.includes('FAINTED');

                        return (
                          <div 
                            key={`res-${res.targetId}-${rIdx}`}
                            className="flex flex-col gap-2 p-3 bg-[var(--bg-surface)]/60 rounded-xl border border-[var(--border-subtle)] text-xs w-full shadow-inner"
                          >
                            <div className="flex items-center justify-between gap-4">
                              <Typography component="span" className="capitalize font-bold text-[var(--text-core)] text-sm">On {res.targetName}</Typography>
                              <div className="flex items-center gap-2">
                                {res.isStab && (
                                  <Typography component="span" className="bg-highlight-950/80 border border-highlight-500/40 text-highlight-300 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                    STAB
                                  </Typography>
                                )}
                                {res.multiplier > 1 ? (
                                  <Typography component="span" className="bg-[var(--color-success)]/80 border border-[var(--color-success)]/40 text-[var(--color-success)] font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                    x{res.multiplier} Super Effective
                                  </Typography>
                                ) : res.multiplier < 1 && res.multiplier > 0 ? (
                                  <Typography component="span" className="bg-ember-950/80 border border-ember-500/40 text-ember-300 font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                    x{res.multiplier} Not Effective
                                  </Typography>
                                ) : res.multiplier === 0 ? (
                                  <Typography component="span" className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)] font-black rounded px-1.5 py-0.5 text-[9px] tracking-wide">
                                    Immune
                                  </Typography>
                                ) : null}

                                {isFaint ? (
                                  <Typography component="span" className="bg-[var(--color-danger)]/15 text-[var(--color-danger)] border border-[var(--color-danger)]/30 font-black rounded px-1.5 py-0.5 text-[10px] animate-pulse">
                                    FAINTED!
                                  </Typography>
                                ) : (
                                  <Typography component="span" className="font-mono font-bold text-ember-400 text-sm">
                                    {damageText}
                                  </Typography>
                                )}
                              </div>
                            </div>
                            {res.resolutionText && !isFaint && (
                              <Typography component="span" className="text-[var(--text-subtle)] italic text-xs">{res.resolutionText}</Typography>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. ROLLS THE TURN NEEDS */}
        {rolls.length > 0 && (
          <div className="space-y-3">
            <Typography variant="label" className="text-[var(--text-core)] uppercase tracking-widest text-[10px] font-bold border-b border-[var(--border-subtle)] pb-1.5 block">
              🎲 Roll for these ({rolls.length - unanswered}/{rolls.length} answered)
            </Typography>
            <ul className="space-y-2">
              {rolls.map(roll => {
                const answer = dmOverrides[roll.key];
                const done = isAnswered(roll, answer);
                return (
                  <li
                    key={roll.key}
                    className={`flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl border bg-[var(--bg-surface)]/60 ${done ? 'border-[var(--border-subtle)]' : 'border-[var(--color-warning)]'}`}
                  >
                    <Typography component="span" className="flex-1 text-sm text-[var(--text-core)] leading-snug">
                      {roll.label}
                    </Typography>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={roll.label}>
                      {roll.choices ? (
                        roll.choices.map(choice => (
                          <button key={choice.value} type="button" aria-pressed={answer === choice.value}
                            className={pick(answer === choice.value)} onClick={() => onOverrideChange(roll.key, choice.value)}>
                            {choice.label}
                          </button>
                        ))
                      ) : roll.min !== undefined && roll.max !== undefined ? (
                        <input
                          type="number"
                          inputMode="numeric"
                          min={roll.min}
                          max={roll.max}
                          placeholder={`${roll.min}–${roll.max}`}
                          aria-label={roll.label}
                          value={typeof answer === 'number' ? answer : ''}
                          onChange={e => {
                            const n = Number(e.target.value);
                            onOverrideChange(roll.key, e.target.value === '' || !Number.isInteger(n) ? undefined : n);
                          }}
                          className={`min-h-[44px] w-28 px-3 rounded-lg border bg-[var(--bg-surface)] text-[var(--text-core)] font-mono text-sm ${
                            answer === undefined || done ? 'border-[var(--border-subtle)]' : 'border-[var(--color-danger)]'
                          }`}
                        />
                      ) : (
                        <>
                          <button type="button" aria-pressed={answer === true} className={pick(answer === true)} onClick={() => onOverrideChange(roll.key, true)}>Yes</button>
                          <button type="button" aria-pressed={answer === false} className={pick(answer === false)} onClick={() => onOverrideChange(roll.key, false)}>No</button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* 3. BUTTON CONTROLS FOOTER */}
      <div className="flex gap-4 pt-4 border-t border-[var(--border-subtle)] mt-6">
        <Button variant="action" 
          onClick={onClose} 
          disabled={isExecuting}
          className="flex-grow py-3 text-sm cursor-pointer p-3">
          Cancel
        </Button>
        
        <Button variant="primary" 
          onClick={onExecute} 
          disabled={isExecuting || previewActions.length === 0 || unanswered > 0 || unsplit > 0}
          className="flex-grow py-3 text-sm font-bold bg-gradient-to-r from-alert-600 via-ember-500 to-alert-600 border-none shadow-lg shadow-[var(--shadow-card)]/20 text-white cursor-pointer relative overflow-hidden flex items-center justify-center gap-2 p-3">
          {isExecuting ? (
            <Typography component="span" className="flex items-center gap-2">
              <strong className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></strong>
              Executing turn...
            </Typography>
          ) : unanswered > 0 ? (
            <Typography component="span" className="flex items-center gap-2 uppercase tracking-wider">
              Answer {unanswered} roll{unanswered === 1 ? '' : 's'} first
            </Typography>
          ) : unsplit > 0 ? (
            <Typography component="span" className="flex items-center gap-2 uppercase tracking-wider">
              Assign every hit first
            </Typography>
          ) : (
            <Typography component="span" className="flex items-center gap-2 uppercase tracking-wider">
              Execute Round Actions ⚔️
            </Typography>
          )}
        </Button>
      </div>
    </Modal>
  );
};
