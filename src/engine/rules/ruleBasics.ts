// The rule engine's shared vocabulary: the Rule schema, the evaluation context and result, and the small helpers
// every part of it (conditions, formulas, actions, RuleEvaluator) uses.

import { type FormChange } from '../formChange';

/** Stat stages run from -6 to +6 (PS sim/pokemon.ts boostBy). */
export const MAX_STAGE = 6;

export interface Rule {
  event: { id: string; parameters?: any };
  conditions?: Array<{ id: string; parameters?: any; group?: number }>;
  actions: Array<{ id: string; parameters?: any }>;
  /** Fires at most once per battle for each combatant (e.g. Anger Shell). */
  once?: boolean;
}

export interface CombatantState {
  id: string;
  name: string;
  level: number;
  types: string[];
  current_hp: number;
  max_hp: number;
  base_stats: {
    hp: number;
    attack: number;
    defense: number;
    "special-attack": number;
    "special-defense": number;
    speed: number;
    [key: string]: number;
  };
  status_conditions: Array<{ type: string; turns_active?: number; is_volatile?: boolean }>;
  stat_stages: Record<string, number>;
  side?: 'player' | 'opponent';
  ability_id?: string;
  held_item_id?: string | null;
  [key: string]: any;
}

export const numberOps = ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'];

export interface EvaluationContext {
  battleEngine: any; // Field snapshot: { weather, terrain?, room?, combatants } (active combatants on the field)
  attacker?: CombatantState;
  target?: CombatantState;
  defender?: CombatantState;
  move?: any;
  damage_dealt?: number;
  damage_taken?: number;
  dmOverrides?: Record<string, any>;
  [key: string]: any;
}

export interface RuleExecutionResult {
  badges: string[];
  damageDealt: Array<{ targetId: string; amount: number; isFlat: boolean }>;
  healingApplied: Array<{ targetId: string; amount: number }>;
  statModifications: Array<{ targetId: string; stat: string; stages: number; source?: string; sourceId?: string; foeCaused?: boolean; countIn?: any; logText?: string }>;
  statusApplications: Array<{ targetId: string; status: string; sourceId?: string; params?: Record<string, any>; moveCaused?: boolean }>;
  formChanges?: Array<FormChange & { targetId: string; logText?: string }>;
  blockMove?: boolean;
  skipTurn?: boolean;
}

export const norm = (s: unknown) => String(s ?? '').toLowerCase().trim();

export const slug = (s: unknown) => norm(s).replace(/[\s_]+/g, '-');
/** A multi-`ref` parameter's ids (RuleDictionary `multiple`): a list, never a comma string (campaign data_version 5). */
export const idList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x).map(String) : []);

export const nameOf = (c: any) => c?.name || c?.species_id || '';

export const isTrue = (v: unknown) => v === true || String(v).toLowerCase() === 'true';

/** The move an event is about, wherever the caller put it. */
export const moveOf = (context: EvaluationContext): any => context.move || context.actionDetails?.move || context.session?.active_move || null;

export const combatantsOf = (context: EvaluationContext): any[] =>
  context.battleEngine?.combatants || context.combatants || context.activeCombatants || [];

export const eventTargetOf = (context: EvaluationContext) => context.target || context.defender;

export const engineState = (context: EvaluationContext) => ({ session: context.session, battleEngine: context.battleEngine });

/**
 * Resolves targets based on the selected targets ID.
 */
export function resolveTargets(targetId: string, user: CombatantState, context: EvaluationContext): CombatantState[] {
  switch (targetId) {
    case 'self':
      return [user];
    case 'target':
    case 'defender':
      return context.target ? [context.target] : (context.defender ? [context.defender] : []);
    case 'attacker':
      return context.attacker ? [context.attacker] : [];
    default: {
      const combatants = combatantsOf(context);
      if (combatants.length === 0) {
        if (targetId === 'opponent' || targetId === 'opponents' || targetId === 'all_enemies') return [];
        return [user];
      }
      const userSide = user.side || 'player';
      if (targetId === 'all_allies') return combatants.filter((c: CombatantState) => (c.side || 'player') === userSide);
      // The whole party: the active allies plus the bench (context.party; PS healbell / aromatherapy side.pokemon)
      if (targetId === 'ally_party') {
        const active = combatants.filter((c: CombatantState) => (c.side || 'player') === userSide);
        return [...active, ...(context.party || []).filter((c: any) => (c.side || 'player') === userSide && !active.some((a: any) => a.id === c.id))];
      }
      // PS pokemon.allies(): the holder's side without the holder (Plus / Minus)
      if (targetId === 'other_allies') return combatants.filter((c: CombatantState) => (c.side || 'player') === userSide && c.id !== user.id);
      if (targetId === 'all_enemies' || targetId === 'opponent' || targetId === 'opponents') {
        return combatants.filter((c: CombatantState) => (c.side || 'player') !== userSide);
      }
      if (targetId === 'everyone_except_self' || targetId === 'all_others') return combatants.filter((c: CombatantState) => c.id !== user.id);
      if (targetId === 'everyone') return combatants;
      return [user];
    }
  }
}

export const fillLog = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.split(k).join(v), text);

export const optionalNumber = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v));

/** Runs one rule (evaluateRuleBlock); handed to the actions that run other rules (eating a Berry). */
export type BlockEvaluator = (rule: Rule, user: CombatantState, context: EvaluationContext) => RuleExecutionResult;

/** What an action handler gets: the action, its parameters, its resolved targets, the rule's owner, the context, and
 * the result it adds to. */
export interface ActionArgs {
  action: { id: string; parameters?: Record<string, any> };
  params: Record<string, any>;
  targets: CombatantState[];
  user: CombatantState;
  userName: string;
  context: EvaluationContext;
  result: RuleExecutionResult;
  evaluateRuleBlock: BlockEvaluator;
}

export type ActionHandler = (a: ActionArgs) => void;
