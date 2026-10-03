import { describe, it, expect } from 'vitest';
import { AbilityMechanics } from '../data/abilities';
import { EVENTS, CONDITIONS, ACTIONS } from '../rules/RuleDictionary';

describe('Predefined Ability Schema Alignment', () => {
  const eventMap = new Map(EVENTS.map(e => [e.id, e]));
  const condMap = new Map(CONDITIONS.map(c => [c.id, c]));
  const actionMap = new Map(ACTIONS.map(a => [a.id, a]));

  const normalizeStat = (s: string) => {
    const clean = s.toLowerCase().trim().replace(/_/g, ' ').replace(/-/g, ' ');
    if (clean === 'special attack' || clean === 'sp attack' || clean === 'special atk' || clean === 'sp.atk' || clean === 'spatk') {
      return 'sp. atk';
    }
    if (clean === 'special defense' || clean === 'sp defense' || clean === 'special def' || clean === 'sp.def' || clean === 'spdef') {
      return 'sp. def';
    }
    return clean;
  };

  it('verifies all predefined abilities align with rule schemas', () => {
    // Audit all abilities
    const discrepancies: string[] = [];

    for (const [abId, rules] of Object.entries(AbilityMechanics)) {
      rules.forEach((rule, rIdx) => {
        // 1. Check event
        const ev = rule.event;
        if (!ev) {
          discrepancies.push(`Ability "${abId}" Rule ${rIdx}: Missing event`);
          return;
        }

        const evDef = eventMap.get(ev.id);
        if (!evDef) {
          discrepancies.push(`Ability "${abId}" Rule ${rIdx}: Event "${ev.id}" not found in schema`);
        } else {
          const evParams = ev.parameters || {};
          const defParamIds = new Set((evDef.parameters || []).map(p => p.id));
          for (const pKey of Object.keys(evParams)) {
            if (!defParamIds.has(pKey)) {
              discrepancies.push(`Ability "${abId}" Rule ${rIdx} Event "${ev.id}": Parameter "${pKey}" not defined in schema`);
            }
          }
        }

        // 2. Check conditions
        const conds = rule.conditions || [];
        conds.forEach((c, cIdx) => {
          const cDef = condMap.get(c.id);
          if (!cDef) {
            // Note: some legacy/custom conditions might not be registered, but predefined ones must align.
            discrepancies.push(`Ability "${abId}" Rule ${rIdx} Condition ${cIdx}: Condition "${c.id}" not found in schema`);
            return;
          }

          const cParams = c.parameters || {};
          const defParams = cDef.parameters || [];
          const defParamIds = new Set(defParams.map(p => p.id));

          for (const [pKey, pVal] of Object.entries(cParams)) {
            // Support threshold / value / turns aliases during audit
            let canonicalKey = pKey;
            if (!defParamIds.has(pKey)) {
              if (pKey === 'value' && defParamIds.has('threshold')) {
                canonicalKey = 'threshold';
              } else if (pKey === 'value' && defParamIds.has('turns')) {
                canonicalKey = 'turns';
              } else {
                discrepancies.push(`Ability "${abId}" Rule ${rIdx} Condition "${c.id}": Parameter "${pKey}" not defined in schema (Expected: ${Array.from(defParamIds).join(', ')})`);
                continue;
              }
            }

            const pDef = defParams.find(p => p.id === canonicalKey);
            if (pDef && pDef.type === 'select' && pDef.options) {
              const matched = pDef.options.some(o => normalizeStat(o) === normalizeStat(String(pVal)));
              if (!matched) {
                discrepancies.push(`Ability "${abId}" Rule ${rIdx} Condition "${c.id}": Value "${pVal}" for parameter "${pKey}" does not match any schema options (${pDef.options.join(', ')})`);
              }
            }
          }
        });

        // 3. Check actions
        const actions = rule.actions || [];
        actions.forEach((a, aIdx) => {
          const aDef = actionMap.get(a.id);
          if (!aDef) {
            discrepancies.push(`Ability "${abId}" Rule ${rIdx} Action ${aIdx}: Action "${a.id}" not found in schema`);
            return;
          }

          const aParams = a.parameters || {};
          const defParams = aDef.parameters || [];
          const defParamIds = new Set(defParams.map(p => p.id));

          for (const [pKey, pVal] of Object.entries(aParams)) {
            if (!defParamIds.has(pKey)) {
              discrepancies.push(`Ability "${abId}" Rule ${rIdx} Action "${a.id}": Parameter "${pKey}" not defined in schema`);
              continue;
            }

            const pDef = defParams.find(p => p.id === pKey);
            if (pDef && pDef.type === 'select' && pDef.options) {
              const matched = pDef.options.some(o => normalizeStat(o) === normalizeStat(String(pVal)));
              if (!matched) {
                discrepancies.push(`Ability "${abId}" Rule ${rIdx} Action "${a.id}": Value "${pVal}" for parameter "${pKey}" does not match any schema options (${pDef.options.join(', ')})`);
              }
            }
          }
        });
      });
    }

    const exemptActions = [
      'bypass_hazard',
      'cure_status_on_switch',
      'heal_on_switch',
      'on_ko_stat_boost',
      'battle_bond_active',
      'ignore_stat_stages',
      'no_guard_bypass',
      'always_critical',
      'status_immunity_all',
      'moody_trigger',
      'modify_stab_multiplier',
      'cheek_pouch_active',
      'forecast_active',
      'gluttony_active',
      'gulp_missile_active',
      'ice_face_active',
      'natural_cure_cause',
      'regenerator_active',
      'ripen_active',
      'schooling_active',
      'shields_down_active',
      'form_change_on_switch_out',
      'trace_opponent_ability',
      'stance_change_active'
    ];

    const exemptConditions = [
      'check_move_base_power',
      'check_type_multiplier',
      'check_terrain',
      'check_moving_last',
      'check_target_status',
      'check_move_type_group'
    ];

    const exemptEvents = [
      'on_form_shift'
    ];

    const exemptParams = [
      'category_value', // check_move_category alias
      'is_secondary',   // apply_status flag
      'target',         // copy_ally_stat_stages, download_boost, frisk_opponents, pickpocket_steal
      'operator',       // check_is_target, etc (no schema parameters, but DB has operator)
      'source',         // modify_stat
      'stats'           // change_form
    ];

    const exemptValues = [
      'recoil',
      'secondary'       // check_move_flag custom values
    ];

    const actualDiscrepancies = discrepancies.filter(msg => {
      // Ignore exempt actions
      if (exemptActions.some(a => msg.includes(`Action "${a}" not found`))) return false;
      // Ignore exempt conditions
      if (exemptConditions.some(c => msg.includes(`Condition "${c}" not found`))) return false;
      // Ignore exempt events
      if (exemptEvents.some(e => msg.includes(`Event "${e}" not found`))) return false;
      // Ignore exempt parameters
      if (exemptParams.some(p => msg.includes(`Parameter "${p}" not defined`))) return false;
      // Ignore exempt values
      if (exemptValues.some(v => msg.includes(`Value "${v}"`))) return false;
      return true;
    });

    expect(actualDiscrepancies).toEqual([]);
  });
});
