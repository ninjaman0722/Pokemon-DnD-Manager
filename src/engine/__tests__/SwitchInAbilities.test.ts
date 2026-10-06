// Wave 2 (b): switch-in abilities fire for the leads at battle start and for replacements after a faint
// (PS sim/battle.ts runAction 'start' -> switchIn for every lead; sim/battle-actions.ts runSwitch runs the
// SwitchIn / onStart handlers of everyone entering in one speed-sorted pass).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { resolveReplacement } from '../battleSetup';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [], moves_details: {}, ...extra
});
const idle = (ids: string[]) => ({ queued_actions: {}, active_pokemon_ids: ids, field_effects: {} });

describe('switch-in abilities (PS onStart)', () => {
  it('Intimidate fires once at battle start (PS data/abilities.ts intimidate onStart)', () => {
    const gyarados = mon('gyarados', 'player', { ability_id: 'intimidate' });
    const foe = mon('foe', 'opponent');
    const res = resolveTurn([gyarados, foe], [gyarados, foe], idle(['gyarados', 'foe']), {});
    expect(res.statStageUpdates.foe?.attack).toBe(-1);
    expect(res.statStageUpdates.gyarados).toBeUndefined();

    // Next turn both are on the field already: no second Intimidate
    const after = res.updatedCombatants!;
    const next = resolveTurn(after, after, idle(['gyarados', 'foe']), {});
    expect(next.statStageUpdates.foe).toBeUndefined();
  });

  it('Intimidate fires for a replacement sent in after a faint, and the foe\'s own switch-in rules stay quiet', () => {
    const fainted = mon('fainted', 'player', { current_hp: 0, turns_on_field: 2 });
    const replacement = mon('replacement', 'player', { ability_id: 'intimidate' });
    const foe = mon('foe', 'opponent', { ability_id: 'intimidate', turns_on_field: 2 });
    const session: any = { ...idle(['fainted', 'foe']), replacement_queue: [{ pokemonId: 'fainted', name: 'fainted', side: 'player' }] };
    Object.assign(session, resolveReplacement(session, 'replacement', [fainted, replacement, foe]));
    expect(session.active_pokemon_ids).toEqual(['replacement', 'foe']);

    const res = resolveTurn([replacement, foe], [fainted, replacement, foe], session, {});
    expect(res.statStageUpdates.foe?.attack).toBe(-1);
    expect(res.statStageUpdates.replacement).toBeUndefined(); // the foe's Intimidate doesn't fire again
  });

  it('Intimidate is tagged, so Guard Dog turns it into +1 Atk and Inner Focus blocks it (PS guarddog onTryBoost, innerfocus onTryBoost)', () => {
    const gyarados = mon('gyarados', 'player', { ability_id: 'intimidate' });
    const dog = mon('dog', 'opponent', { ability_id: 'guard-dog' });
    const focus = mon('focus', 'opponent', { ability_id: 'inner-focus' });
    const res = resolveTurn([gyarados, dog, focus], [gyarados, dog, focus], idle(['gyarados', 'dog', 'focus']), {});
    expect(res.statStageUpdates.dog?.attack).toBe(1);
    expect(res.statStageUpdates.focus?.attack || 0).toBe(0);
  });

  it('Download raises Attack when the foes\' Defense is lower than their Sp. Def (PS download onStart)', () => {
    const porygon = mon('porygon', 'player', { ability_id: 'download' });
    const foe = mon('foe', 'opponent', { base_stats: { ...mon('x', 'x').base_stats, 'special-defense': 120 } });
    const res = resolveTurn([porygon, foe], [porygon, foe], idle(['porygon', 'foe']), {});
    expect(res.statStageUpdates.porygon?.attack).toBe(1);
    expect(res.statStageUpdates.porygon?.['special-attack'] || 0).toBe(0);
  });

  it('Frisk reveals the foe\'s item at battle start (PS frisk onStart)', () => {
    const frisker = mon('frisker', 'player', { ability_id: 'frisk' });
    const foe = mon('foe', 'opponent', { held_item_id: 'leftovers' });
    const res = resolveTurn([frisker, foe], [frisker, foe], idle(['frisker', 'foe']), {});
    expect(res.logs.some(l => l.includes('frisked foe') && l.toLowerCase().includes('leftovers'))).toBe(true);
  });

  it('a homebrew switch-in ability (on_enter_field) fires the same way', () => {
    const custom = mon('custom', 'player', { ability_id: 'scary-face-aura', custom_ability: { name: 'Scary Face Aura', triggers: [
      { event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'all_enemies', stat: 'Speed', stages: -1 } }] }
    ] } });
    const foe = mon('foe', 'opponent');
    const res = resolveTurn([custom, foe], [custom, foe], idle(['custom', 'foe']), {});
    expect(res.statStageUpdates.foe?.speed).toBe(-1);
  });
});
