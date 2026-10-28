import React, { useState } from 'react';
import { Minus, Plus, Pencil } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Button } from '../atoms/Button';
import { NumberInput } from '../atoms/NumberInput';
import { Select } from '../atoms/Select';
import { Typography } from '../atoms/Typography';
import { SectionHeader } from '../molecules/PageHeader';
import {
  ABILITIES, STANDARD_ARRAY, POINT_BUY_BUDGET, POINT_BUY_COSTS, POINT_BUY_MIN, POINT_BUY_MAX, MIN_SCORE, MAX_SCORE,
  abilityModifier, formatModifier, readAbilityScores, pointBuyCost, isPointBuyValid, isStandardArrayValid, areScoresValid,
  type AbilityKey, type AbilityScores, type AbilityScoreMethod,
} from '../../utils/abilityScores';

interface AbilityScoresCardProps {
  /** The trainer's stored `ability_scores` (missing fields read as 10). */
  scores?: Partial<Record<string, unknown>> | null;
  /** The campaign's creation method. */
  method: AbilityScoreMethod;
  /** 'free' = number inputs whatever the method (the DM); 'method' = follow the campaign method; 'none' = view only. */
  editMode: 'free' | 'method' | 'none';
  /** Shown instead of the Edit button when editing is off (e.g. "Your DM sets these"). */
  lockedNote?: string;
  onSave: (scores: AbilityScores) => Promise<void> | void;
  className?: string;
}

type Draft = Record<AbilityKey, number | null>;

const METHOD_LABEL: Record<AbilityScoreMethod, string> = {
  manual: 'Manual',
  standard_array: 'Standard array',
  point_buy: 'Point buy',
};

const startDraft = (current: AbilityScores, editor: AbilityScoreMethod): Draft => {
  if (editor === 'standard_array') {
    return isStandardArrayValid(current) ? { ...current }
      : Object.fromEntries(ABILITIES.map(a => [a.key, null])) as Draft;
  }
  if (editor === 'point_buy') {
    return isPointBuyValid(current) ? { ...current }
      : Object.fromEntries(ABILITIES.map(a => [a.key, POINT_BUY_MIN])) as Draft;
  }
  return { ...current };
};

/** Trainer sheet: six ability tiles with score and modifier (CONVERSION_DRAFT §1). Display only; the app never rolls. */
export const AbilityScoresCard: React.FC<AbilityScoresCardProps> = ({ scores, method, editMode, lockedNote, onSave, className = '' }) => {
  const current = readAbilityScores(scores);
  const editor: AbilityScoreMethod = editMode === 'free' ? 'manual' : method;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const complete = draft && ABILITIES.every(a => draft[a.key] !== null) ? draft as AbilityScores : null;
  const spent = draft && editor === 'point_buy' && complete ? pointBuyCost(complete) : null;
  const pointsLeft = spent === null ? null : POINT_BUY_BUDGET - spent;
  const valid = !!complete && areScoresValid(complete, editor);

  const set = (key: AbilityKey, value: number | null) => setDraft(d => (d ? { ...d, [key]: value } : d));

  const save = async () => {
    if (!complete || !valid) return;
    setSaving(true);
    try {
      await onSave(complete);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const headerCount = draft
    ? (editor === 'point_buy' ? `${pointsLeft ?? 0} of ${POINT_BUY_BUDGET} points left`
      : editMode === 'free' ? 'Any scores (DM)' : METHOD_LABEL[editor])
    : METHOD_LABEL[method];

  const actions = draft ? (
    <>
      <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={saving}>Cancel</Button>
      <Button variant="primary" size="sm" onClick={save} disabled={!valid || saving}>Save</Button>
    </>
  ) : editMode !== 'none' ? (
    <Button variant="action" size="sm" onClick={() => setDraft(startDraft(current, editor))} aria-label="Edit ability scores">
      <Pencil size={14} /> Edit
    </Button>
  ) : undefined;

  const editorFor = (key: AbilityKey, label: string, value: number | null) => {
    if (editor === 'standard_array') {
      const usedElsewhere = new Set(ABILITIES.filter(a => a.key !== key).map(a => draft![a.key]));
      return (
        <Select
          value={value === null ? '' : String(value)}
          onChange={(e) => set(key, e.target.value === '' ? null : Number(e.target.value))}
          aria-label={`${label} score`}
          className="tabular-nums"
        >
          <option value="">–</option>
          {STANDARD_ARRAY.map(v => (
            <option key={v} value={v} disabled={usedElsewhere.has(v)}>{v}</option>
          ))}
        </Select>
      );
    }
    if (editor === 'point_buy') {
      const v = value ?? POINT_BUY_MIN;
      const nextCost = v < POINT_BUY_MAX ? POINT_BUY_COSTS[v + 1] - POINT_BUY_COSTS[v] : Infinity;
      return (
        <div className="flex items-center justify-between gap-1">
          <Button variant="ghost" className="w-11 min-w-11 h-11 p-0" onClick={() => set(key, v - 1)} disabled={v <= POINT_BUY_MIN} aria-label={`Lower ${label}`}>
            <Minus size={16} />
          </Button>
          <Typography component="span" className="text-section tabular-nums text-[var(--text-core)]">{v}</Typography>
          <Button variant="ghost" className="w-11 min-w-11 h-11 p-0" onClick={() => set(key, v + 1)} disabled={nextCost > (pointsLeft ?? 0)} aria-label={`Raise ${label}`}>
            <Plus size={16} />
          </Button>
        </div>
      );
    }
    return (
      <NumberInput
        value={value ?? 10}
        min={MIN_SCORE}
        max={MAX_SCORE}
        onChange={(n) => set(key, n)}
        aria-label={`${label} score`}
        className="tabular-nums"
      />
    );
  };

  return (
    <section aria-label="Ability scores" className={className}>
      <SectionHeader as="h3" title="Ability scores" count={headerCount} actions={actions} />
      {/* Editing needs room for − score + (2 × 44px buttons), so the editor uses wider tiles */}
      <div className={`grid gap-2 ${draft ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'}`}>
        {ABILITIES.map(({ key, short, label }) => {
          const value = draft ? draft[key] : current[key];
          const mod = value === null ? null : formatModifier(abilityModifier(value));
          return (
            <Card
              key={key}
              variant="well"
              padding="sm"
              className="flex flex-col items-center gap-1 text-center min-w-0"
              aria-label={draft ? undefined : `${label} ${value}, modifier ${mod}`}
              role={draft ? undefined : 'group'}
            >
              <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]" title={label}>{short}</Typography>
              {draft ? (
                <div className="w-full">{editorFor(key, label, value)}</div>
              ) : (
                <Typography component="span" className="text-title tabular-nums text-[var(--text-core)]" data-testid={`ability-${key}`}>{value}</Typography>
              )}
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]" data-testid={`ability-${key}-mod`}>
                {mod ?? '–'}
              </Typography>
            </Card>
          );
        })}
      </div>
      {!draft && editMode === 'none' && lockedNote && (
        <Typography component="p" className="mt-2 text-meta text-[var(--text-subtle)]">{lockedNote}</Typography>
      )}
      {draft && editor === 'standard_array' && !complete && (
        <Typography component="p" className="mt-2 text-meta text-[var(--text-subtle)]">Use each of 15, 14, 13, 12, 10 and 8 once.</Typography>
      )}
    </section>
  );
};
