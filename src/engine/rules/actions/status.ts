// Rule actions: inflicting and curing statuses (evaluateRuleBlock dispatches here by action id).

import { type ActionHandler, engineState, fillLog, moveOf, nameOf, norm, slug } from '../ruleBasics';
import { abilityLabel, checkDynamicProperty, getAbilityStatusOverrideKey } from '../../CombatantProperties';
import { chanceApplies, layerBoostsOf } from './shared';
import { evaluateFormula } from '../formula';
import { isMajorStatus, moveHasFlag, statusId, statusMatches } from '../ruleHelpers';
import { rollFor } from '../../rolls';
import { toPsId } from '../../psMoves';

export const STATUS_ACTIONS: Record<string, ActionHandler> = {
  apply_status: ({ params, targets, user, userName, context, result }) => {
    // status_choices: one of several, the table picks (PS triattack / direclaw secondary.onHit: this.random(3))
    const choices = String(params.status_choices || '').split(',').map((s: string) => s.trim()).filter(Boolean);
    const status = params.status_name || choices.join(' / ');
    if (!status) return;
    const fromMove = moveOf(context);
    for (const t of targets) {
      // PS soundproof.onTryHit: a sound move's effects don't reach the holder (Perish Song hits the whole field)
      if (fromMove && t.id !== user.id && moveHasFlag(fromMove, 'sound') && checkDynamicProperty(t, { ...engineState(context), attacker: user }, 'soundproof_immunity')) continue;
      const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, t, context, true);
      let overrideKey: string | undefined;
      const userAbility = user.ability_id || user.custom_ability?.name || user.ability?.name || '';
      // Contact abilities (Static) and other non-move effects are keyed by ability; a move's secondary effect by move
      if (userAbility) {
        // An ability's own on-hit status (Static on the attacker; Poison Touch / Toxic Chain on the target) gets an
        // ability key, so it never shares a roll with the move's secondary
        if (context.eventId === 'on_attack_hit' && (params.target === 'attacker' || (context.ownedRule && params.is_secondary === true))) {
          overrideKey = getAbilityStatusOverrideKey(userAbility, status, user.id, t.id);
        } else if (params.is_secondary !== true) {
          const cleanAb = toPsId(userAbility);
          const cleanStatus = toPsId(status);
          overrideKey = `willTriggerAbilityStatus_${cleanAb}_${cleanStatus}_${user.id}`;
        }
      }
      if (chanceApplies(params, chance, user, t, context, result, `${status} on ${nameOf(t)}`, overrideKey)) {
        // source_is_target: the event's target caused it (PS jawlock: the user is trapped by the target)
        const by = params.source_is_target === true || norm(params.source_is_target) === 'true' ? (context.target || context.defender || user) : user;
        const picked = choices.length > 1
          ? String(rollFor(`statusPick_${user.id}_on_${t.id}`, `Which status does ${userName}'s move inflict on ${nameOf(t)}?`, { choices: choices.map(s => ({ value: s, label: s })) }, context.dmOverrides))
          : choices[0] || status;
        // moveCaused: the move's own rule, not an ability / item reacting to it (PS effect.effectType === 'Move')
        result.statusApplications.push({ targetId: t.id, status: picked, sourceId: by.id, params, moveCaused: !!fromMove && !context.ownedRule });
      }
    }
  },

  cure_status: ({ params, targets, user, result }) => {
    // 'major' = the one major status (PS cureStatus: Lum Berry, Natural Cure); 'any' = everything
    const statusToCure = norm(params.status_name) || 'any';
    // PS healbell.onHit: an ally (not the user) with Soundproof / Good as Gold keeps its status
    const exceptAbilities = String(params.except_abilities || '').split(',').map(slug).filter(Boolean);
    for (const t of targets) {
      if (!t.status_conditions) continue;
      if (t.id !== user.id && exceptAbilities.includes(slug(t.ability_id))) continue;
      const before = t.status_conditions.length;
      const kept = statusToCure === 'any' || statusToCure === 'all'
        ? []
        : t.status_conditions.filter((sc: any) => statusToCure === 'major' ? !isMajorStatus(sc.type) : !statusMatches(sc.type, statusToCure));
      // PS stockpile.condition.onEnd: boost back by the layers that changed each stat (an older entry without the
      // count: one stage per layer)
      for (const gone of t.status_conditions.filter((sc: any) => !kept.includes(sc)) as any[]) {
        const perLayer = layerBoostsOf(gone.type, gone);
        for (const stat of Object.keys(perLayer)) {
          const back = gone.boosted ? Number(gone.boosted[stat]) || 0 : (Number(gone.layers) || 1) * perLayer[stat];
          if (back) result.statModifications.push({ targetId: t.id, stat, stages: -back, sourceId: t.id });
        }
      }
      const curedTypes = t.status_conditions.filter((sc: any) => !kept.includes(sc)).map((sc: any) => sc.type);
      t.status_conditions = kept;
      if (t.status_conditions.length < before) {
        // A Substitute lives in substitute_hp too (PS removeVolatile('substitute'): Tidy Up)
        if (t.substitute_hp && !t.status_conditions.some((sc: any) => statusId(sc.type) === 'substitute')) delete t.substitute_hp;
        result.badges.push(fillLog(params.log_text || `✨ ${nameOf(t)} was cured of their status!`, {
          '[name]': nameOf(t), '[ability]': abilityLabel(user), '[user]': nameOf(user), '[status]': curedTypes.join(', ')
        }));
      }
    }
  }
};
