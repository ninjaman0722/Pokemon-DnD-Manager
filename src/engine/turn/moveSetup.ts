// executeMoveAction: charge turns, self-destruct, recoil and Substitute before the hits (PS useMove).
import { blocksIndirectDamage, itemUsedUp } from '../rules/actions/shared';
import { effectiveWeather } from '../DamageCalculator';
import { isAbilitySuppressed, getPassiveActionParameters } from '../CombatantProperties';
import { weatherMatches, getStatStageValue, setStatStageValue, pivotPasses } from '../rules/ruleHelpers';
import { getMoveAction } from './TurnShared';
import type { MoveRun, MovePlan } from './moveRun';

/**
 * After the move starts, before it hits (PS useMove / tryMoveHit preparation): a two-turn move's charge turn, an
 * 'always' self-destruct, Mind Blown's recoil and a Substitute (Shed Tail's switch). `skipResolutions`: no target is hit.
 */
export function runMoveSetup(run: MoveRun, plan: MovePlan): { skipResolutions: boolean; faintsIfHit: boolean } {
  const { actor, moveName, activeStates, hpUpdates, statusUpdates, statStageUpdates, nextLogs, actorLogName,
    engineContext, loseHp, faintNow, addPendingPivot } = run;
  const { moveLower, moveData, titleMove } = plan;
  // 1. Two-Turn Charging Move Logic
  let skipResolutions = false;

  const chargeAction = getMoveAction(moveName, 'charge_move', moveData);
  const selfDestructAction = getMoveAction(moveName, 'self_destruct_move', moveData);
  const halfHpRecoilAction = getMoveAction(moveName, 'recoil_half_hp_move', moveData);
  const substituteAction = getMoveAction(moveName, 'substitute_move', moveData);
  const pivotAction = getMoveAction(moveName, 'pivot_move', moveData);

  if (chargeAction) {
    const chargeStatusType = `charging_${moveLower}`;
    const hasChargeStatus = actor.status_conditions?.some((s: any) => s.type === chargeStatusType);
    if (hasChargeStatus) {
      // Turn 2: Remove the charge and invul statuses
      actor.status_conditions = actor.status_conditions.filter((s: any) => 
        s.type !== chargeStatusType && !s.type.startsWith('semi_invulnerable_')
      );
      statusUpdates[actor.id] = actor.status_conditions;
    } else {
      // Turn 1. PS meteorbeam / electroshot / skullbash onTryMove: the charge boost comes before the Power Herb /
      // weather check, so it happens even when the move skips its charge turn
      const statBoost = chargeAction.parameters?.stat_boost;
      if (statBoost === 'special-attack' || statBoost === 'defense') {
        const stages = { ...(actor.stat_stages || {}) };
        setStatStageValue(stages, statBoost, Math.min(6, getStatStageValue(stages, statBoost) + 1));
        nextLogs.push(`📈 ${actorLogName}'s ${statBoost === 'defense' ? 'Defense' : 'Special Attack'} rose!`);
        actor.stat_stages = stages;
        statStageUpdates[actor.id] = stages;
      }

      // skip_charge_turn on the item or ability (PS powerherb.onChargeMove: useItem, so not under Klutz / Magic Room)
      const skipCharge = getPassiveActionParameters(actor, engineContext, 'skip_charge_turn')
        .find(p => p.source === 'item' || !isAbilitySuppressed(actor, engineContext));

      const bypassWeather = chargeAction.parameters?.bypass_weather;
      // PS electroshot onTryMove: attacker.effectiveWeather() (Cloud Nine / Air Lock suppress it); heavy rain counts as rain
      // (and the user's Utility Umbrella: PS solarbeam / electroshot read pokemon.effectiveWeather())
      let isBypassed = !!bypassWeather && weatherMatches(effectiveWeather(engineContext, undefined, actor) || 'Clear', bypassWeather);
      if (!isBypassed && skipCharge) {
        isBypassed = true;
        const p = skipCharge.parameters || {};
        nextLogs.push(String(p.log_text || '✨ [name] skipped its charge turn thanks to its [source]!')
          .replace(/\[name\]/g, actorLogName).replace(/\[source\]/g, skipCharge.sourceName || ''));
        if (skipCharge.source === 'item' && String(p.consume) !== 'false') {
          const herb = actor.held_item_id;
          actor.held_item_id = null;
          actor.held_item_consumed = true;
          actor.item_lost = true;
          nextLogs.push(...itemUsedUp(actor, herb, activeStates, engineContext));
        }
      }

      if (!isBypassed) {
        actor.status_conditions = actor.status_conditions || [];
        // PS conditions.ts twoturnmove: onLockMove forces the move next turn at the turn-1 slot (targetLoc), so the
        // charge locks the user in (lockingStatus: no other move, no switch, no PP on the second turn)
        actor.status_conditions.push({ type: chargeStatusType, turns_active: 0, is_volatile: true, move: moveName,
          ...(run.preview?.targetResolutions?.[0]?.targetId ? { target_id: run.preview.targetResolutions[0].targetId } : {}) });
        
        // Add invulnerability status
        const semiInvulnerable = chargeAction.parameters?.semi_invulnerable;
        if (semiInvulnerable) {
          actor.status_conditions.push({ type: `semi_invulnerable_${semiInvulnerable}`, turns_active: 0, is_volatile: true });
        }

        // Charging log
        const chargeMsg = chargeAction.parameters?.charge_message || 'is preparing an attack!';
        nextLogs.push(`💫 ${actorLogName} ${chargeMsg}`);
        statusUpdates[actor.id] = actor.status_conditions;
        skipResolutions = true;
      }
    }
  }

  // 2. Self-Destruct Move Logic: PS selfdestruct 'always' faints before the hit; 'ifHit' (Final Gambit, Memento,
  // Healing Wish) only once the move connects, after its damage (sim/battle-actions.ts spreadMoveHit)
  const faintsIfHit = selfDestructAction?.parameters?.when === 'ifHit';
  if (!skipResolutions && selfDestructAction && !faintsIfHit) {
    faintNow(actor, actorLogName, `💀 ${actorLogName} fainted from self-destructing!`);
  }

  // 3. Recoil Moves (Mind Blown, Steel Beam)
  // PS mindblown / steelbeam: damage(Math.round(maxhp / 2)) from a condition, so Magic Guard stops it
  if (!skipResolutions && halfHpRecoilAction && !blocksIndirectDamage(actor, engineContext)) {
    const recoilDmg = Math.round(actor.max_hp / 2);
    loseHp(actor, actorLogName, recoilDmg, `💥 ${actorLogName} took recoil! (-${recoilDmg} HP)`);
  }

  // 4. Substitute Setup Moves
  if (!skipResolutions && substituteAction) {
    // PS substitute: directDamage(maxhp / 4), the doll has floor(maxhp / 4); shedtail: costs ceil(maxhp / 2) (fails
    // at or below it), the doll still floor(maxhp / 4)
    const p = substituteAction.parameters || {};
    const hpCostPercent = p.hp_cost_percent ?? 25;
    const subCost = (p.cost_rounding === 'ceil' ? Math.ceil : Math.floor)(actor.max_hp * (hpCostPercent / 100));
    const subHp = p.sub_hp_percent !== undefined ? Math.floor(actor.max_hp * Number(p.sub_hp_percent) / 100) : subCost;
    if (actor.current_hp > subCost) {
      actor.current_hp -= subCost;
      hpUpdates[actor.id] = actor.current_hp;
      actor.substitute_hp = subHp;
      actor.status_conditions = actor.status_conditions || [];
      actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'substitute');
      actor.status_conditions.push({ type: 'Substitute', turns_active: 0, is_volatile: true });
      statusUpdates[actor.id] = actor.status_conditions;

      // A pivot that hands on its substitute switches out at once with the new one (PS shedtail.onHit)
      if (pivotAction && pivotPasses(pivotAction.parameters).substitute) {
        nextLogs.push(`🛡️ ${actorLogName} created a Substitute via ${titleMove}! (-${subCost} HP)`);
        addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, pivotAction.parameters, { ...actor.stat_stages }, subHp);
        skipResolutions = true; // Switch out happens immediately, skipping target hits.
      } else {
        nextLogs.push(`🛡️ ${actorLogName} set up a Substitute! (-${subCost} HP)`);
      }
    } else {
      nextLogs.push(`❌ But ${actorLogName} did not have enough HP to set up a Substitute!`);
      skipResolutions = true;
    }
  }
  return { skipResolutions, faintsIfHit };
}
