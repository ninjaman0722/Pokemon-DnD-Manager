import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { Input } from '../../atoms/Input';
import { TypeBadge } from '../../atoms/TypeBadge';
import { SectionHeader } from '../../molecules/PageHeader';
import { ToggleChip } from '../../molecules/FormSection';
import { HitAllocator } from '../../molecules/HitAllocator';
import { SpreadTargetPicker } from '../../molecules/SpreadTargetPicker';

import { TYPE_COLORS } from '../../../utils/constants';
import { displayName, pokemonName } from '../../../utils/slug';
import { getCustomList } from '../../../firebase/db';
import { isAnswered, type Roll } from '../../../engine/rolls';
import type { PreviewAction } from '../../../engine/TurnResolver';
import { allocatedHits } from '../../../engine/battleSetup';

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

/** Engine text (roll labels, outcomes) uses names as stored ("charmeleon's scratch…"): start it with a capital. */
const SENTENCE = 'first-letter:uppercase';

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

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="5xl" title="Resolve round">
      <div className="flex flex-col gap-6 text-[var(--text-core)]">
        <Typography component="p" className="text-body text-[var(--text-subtle)]">
          Roll real dice at the table for each roll below and enter the result. Damage shows the range over the damage roll (85–100) until you enter it. The round executes once every roll is answered.
        </Typography>

        {/* 1. The actions in the order the resolver ran them */}
        <section>
          <SectionHeader title="Action order" count={previewActions.length > 0 ? `${previewActions.length} action${previewActions.length === 1 ? '' : 's'}` : undefined} divider />

          {previewActions.length === 0 ? (
            <Card variant="dashed" padding="md">
              <Typography component="p" className="text-body text-[var(--text-subtle)]">
                No actions queued yet. Close this and pick each Pokémon's action first.
              </Typography>
            </Card>
          ) : (
            <ol className="flex flex-col gap-3">
              {previewActions.map((action, idx) => {
                const moveType = action.moveType;
                const fallbackColor = moveType && !TYPE_COLORS[moveType.toLowerCase()]
                  ? (customTypeColors[moveType.toLowerCase()] || getCustomTypeColor(moveType))
                  : undefined;
                return (
                  <li key={`preview-${action.pokemonId}-${idx}`}>
                    <Card variant="panel" padding="md" className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      {/* Who acts, at what speed, and with what */}
                      <div className="flex-1 min-w-0 flex flex-col gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Tag className="tabular-nums" title="Order">#{idx + 1}</Tag>
                          <Typography component="h3" className="text-card text-[var(--text-core)] truncate">{pokemonName({ name: action.pokemonName })}</Typography>
                          <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">Speed {action.speed}</Typography>
                        </div>

                        {action.type === 'FIGHT' ? (
                          <div className="flex flex-col gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {moveType && <TypeBadge type={moveType} color={fallbackColor} />}
                              <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">
                                {displayName(action.actionDetails.moveName)}
                              </Typography>
                            </div>
                            {action.multiHit && action.multiHit.candidates.length > 1 && (
                              <HitAllocator
                                targets={action.multiHit.candidates}
                                allocation={dmOverrides[action.multiHit.key] ?? action.multiHit.allocation}
                                total={action.multiHit.hits}
                                onChange={next => onOverrideChange(action.multiHit.key, next)}
                              />
                            )}
                            {action.spread && action.spread.candidates.length > 1 && (
                              <SpreadTargetPicker
                                targets={action.spread.candidates}
                                selected={dmOverrides[action.spread.key] ?? action.spread.selected}
                                onChange={next => onOverrideChange(action.spread.key, next)}
                              />
                            )}
                          </div>
                        ) : action.type === 'SWITCH' ? (
                          <Typography component="p" className="text-body font-semibold text-[var(--text-core)]">Switches out</Typography>
                        ) : action.type === 'ITEM' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Tag>Item</Tag>
                            <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">
                              {displayName(String(action.actionDetails.itemKey || 'an item'))}
                              {action.actionDetails.itemMove && <> on {displayName(String(action.actionDetails.itemMove))}</>}
                            </Typography>
                          </div>
                        ) : (
                          <Typography component="p" className="text-body font-semibold text-[var(--text-core)]">Runs</Typography>
                        )}
                        {action.resolutionText && (
                          <Typography component="p" className={`text-meta ${SENTENCE} ${action.type === 'ITEM' ? 'text-[var(--text-subtle)]' : 'text-[var(--color-danger)]'}`}>
                            {action.resolutionText}
                          </Typography>
                        )}
                      </div>

                      {/* What it does to each target */}
                      {action.targetResolutions && action.targetResolutions.length > 0 && (
                        <ul className="flex flex-col gap-2 shrink-0 w-full md:w-1/2">
                          {action.targetResolutions.map((res, rIdx) => {
                            // the HP it takes (capped at the target's HP, like the log), and whether it knocks out
                            const damageText = res.minDamage !== undefined && res.minDamage !== res.expectedDamage
                              ? `${res.minDamage}–${res.expectedDamage} HP`
                              : `${res.expectedDamage} HP`;
                            const isFaint = !!res.ko || !!res.resolutionText?.includes('FAINTED');
                            return (
                              <li key={`res-${res.targetId}-${rIdx}`} className="flex flex-col justify-center gap-1 min-h-11 px-3 py-2.5 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">On {pokemonName({ name: res.targetName })}</Typography>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {res.isStab && <Tag>STAB</Tag>}
                                    {res.multiplier > 1 ? (
                                      <Tag className="text-[var(--color-success)]">x{res.multiplier} Super Effective</Tag>
                                    ) : res.multiplier < 1 && res.multiplier > 0 ? (
                                      <Tag>x{res.multiplier} Not Effective</Tag>
                                    ) : res.multiplier === 0 ? (
                                      <Tag>Immune</Tag>
                                    ) : null}
                                    {isFaint && (
                                      <Tag className="text-[var(--color-danger)]">{res.ko === 'possible' ? 'KO at high rolls' : 'KO'}</Tag>
                                    )}
                                    <Typography component="span" className="text-body font-semibold tabular-nums text-[var(--text-core)]">{damageText}</Typography>
                                  </div>
                                </div>
                                {res.resolutionText && !isFaint && (
                                  <Typography component="p" className={`text-meta text-[var(--text-subtle)] ${SENTENCE}`}>{res.resolutionText}</Typography>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* 2. Rolls the turn needs, in the order the resolver asks for them */}
        {rolls.length > 0 && (
          <section>
            <SectionHeader title="Rolls" count={`${rolls.length - unanswered} of ${rolls.length} answered`} divider />
            <ul className="flex flex-col gap-2">
              {rolls.map(roll => {
                const answer = dmOverrides[roll.key];
                const done = isAnswered(roll, answer);
                return (
                  <li
                    key={roll.key}
                    className={`flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2.5 rounded-control border bg-[var(--bg-surface)] ${done ? 'border-[var(--border-subtle)]' : 'border-[var(--color-warning)]'}`}
                  >
                    <Typography component="span" className={`flex-1 text-body text-[var(--text-core)] block ${SENTENCE}`}>
                      {roll.label}
                    </Typography>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={roll.label}>
                      {roll.choices ? (
                        roll.choices.map(choice => (
                          <ToggleChip key={choice.value} pressed={answer === choice.value} onClick={() => onOverrideChange(roll.key, choice.value)} className="min-w-11 !min-h-11">
                            {choice.label}
                          </ToggleChip>
                        ))
                      ) : roll.min !== undefined && roll.max !== undefined ? (
                        <Input
                          type="number"
                          fullWidth={false}
                          className="w-28"
                          min={roll.min}
                          max={roll.max}
                          placeholder={`${roll.min}–${roll.max}`}
                          aria-label={roll.label}
                          value={typeof answer === 'number' ? answer : ''}
                          onChange={e => {
                            const n = Number(e.target.value);
                            onOverrideChange(roll.key, e.target.value === '' || !Number.isInteger(n) ? undefined : n);
                          }}
                          slotProps={{
                            input: { className: `tabular-nums ${answer === undefined || done ? '' : '!border-[var(--color-danger)]'}` },
                            htmlInput: { inputMode: 'numeric', className: 'tabular-nums' },
                          }}
                        />
                      ) : (
                        <>
                          <ToggleChip pressed={answer === true} onClick={() => onOverrideChange(roll.key, true)} className="min-w-11 !min-h-11">Yes</ToggleChip>
                          <ToggleChip pressed={answer === false} onClick={() => onOverrideChange(roll.key, false)} className="min-w-11 !min-h-11">No</ToggleChip>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* 3. Footer: stays in view while the list scrolls */}
        <div className="sticky -bottom-4 sm:-bottom-6 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 sm:px-6 py-4 flex gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)]">
          <Button variant="action" onClick={onClose} disabled={isExecuting} className="flex-1">
            Cancel
          </Button>
          <Button variant="primary"
            onClick={onExecute}
            disabled={isExecuting || previewActions.length === 0 || unanswered > 0 || unsplit > 0}
            className="flex-1">
            {isExecuting ? (
              <>
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                Executing round…
              </>
            ) : unanswered > 0 ? (
              `Answer ${unanswered} roll${unanswered === 1 ? '' : 's'} first`
            ) : unsplit > 0 ? (
              'Assign every hit first'
            ) : (
              'Execute round'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
