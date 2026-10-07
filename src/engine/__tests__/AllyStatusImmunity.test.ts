// Wave 2 (e): a status immunity protects its holder only (PS onSetStatus / onTryAddVolatile), except the PS ally
// effects that say protects_allies: Aroma Veil (onAllyTryAddVolatile), Sweet Veil and Pastel Veil (onAllySetStatus).
// Flower Veil keeps its own Grass-ally check.
import { describe, it, expect } from 'vitest';
import { isImmuneToStatus } from '../CombatantProperties';
import { resolveTurn } from '../TurnResolver';
import { runRules } from '../rules/RuleEvaluator';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const field = (...combatants: any[]) => ({ battleEngine: { combatants } });

describe('ally status immunities (PS data/abilities.ts)', () => {
  it('Immunity, Insomnia and Purifying Salt protect only their holder (immunity/insomnia/purifyingsalt onSetStatus, no onAlly)', () => {
    for (const [ability, status] of [['immunity', 'Poisoned'], ['insomnia', 'Asleep'], ['purifying-salt', 'Burned']]) {
      const holder = mon('holder', 'player', { ability_id: ability });
      const partner = mon('partner', 'player');
      const state = field(holder, partner);
      expect(isImmuneToStatus(holder, status, state)).toBe(true);
      expect(isImmuneToStatus(partner, status, state)).toBe(false);
    }
  });

  it('Aroma Veil keeps attract, disable, encore, heal block, taunt and torment off its allies, not confusion (aromaveil onAllyTryAddVolatile)', () => {
    const holder = mon('holder', 'player', { ability_id: 'aroma-veil' });
    const partner = mon('partner', 'player');
    const foe = mon('foe', 'opponent');
    const state = field(holder, partner, foe);
    for (const s of ['infatuated', 'disabled', 'encore', 'heal block', 'taunted', 'torment']) {
      expect(isImmuneToStatus(partner, s, state)).toBe(true);
      expect(isImmuneToStatus(holder, s, state)).toBe(true);
      expect(isImmuneToStatus(foe, s, state)).toBe(false);
    }
    expect(isImmuneToStatus(partner, 'confused', state)).toBe(false);
  });

  it('Aroma Veil stops Cursed Body\'s Disable on its side (cursedbody onDamagingHit addVolatile disable -> aromaveil)', () => {
    const cursed = mon('cursed', 'opponent');
    const attacker = mon('attacker', 'player');
    const veil = mon('veil', 'player', { ability_id: 'aroma-veil' });
    const disable = [{ event: { id: 'on_damage_taken', parameters: {} }, conditions: [], actions: [{ id: 'disable_move', parameters: { target: 'target' } }] }];
    runRules('on_damage_taken', disable as any, { attacker: cursed, target: attacker, move: { name: 'Tackle' }, activeCombatants: [cursed, attacker, veil], session: {} });
    expect(attacker.status_conditions).toEqual([]);
    const lone = mon('lone', 'player');
    runRules('on_damage_taken', disable as any, { attacker: cursed, target: lone, move: { name: 'Tackle' }, activeCombatants: [cursed, lone], session: {} });
    expect(lone.status_conditions.map((s: any) => s.type)).toEqual(['disabled']);
  });

  it('Sweet Veil keeps sleep off its allies (sweetveil onAllySetStatus slp)', () => {
    const holder = mon('holder', 'player', { ability_id: 'sweet-veil' });
    const partner = mon('partner', 'player');
    const state = field(holder, partner);
    expect(isImmuneToStatus(partner, 'sleep', state)).toBe(true);
    expect(isImmuneToStatus(partner, 'Paralyzed', state)).toBe(false);
  });

  it('Pastel Veil keeps poison and bad poison off its allies and cures a poisoned ally (pastelveil onAllySetStatus, onStart)', () => {
    const holder = mon('holder', 'player', { ability_id: 'pastel-veil' });
    const partner = mon('partner', 'player', { status_conditions: [{ type: 'Badly Poisoned', turns_active: 1 }] });
    expect(isImmuneToStatus(mon('p2', 'player'), 'Badly Poisoned', field(holder, partner))).toBe(true);
    const session: any = { queued_actions: {}, active_pokemon_ids: ['holder', 'partner', 'foe'], field_effects: {} };
    const res = resolveTurn([holder, partner, mon('foe', 'opponent')], [holder, partner], session, {});
    const after = res.updatedCombatants!.find((c: any) => c.id === 'partner');
    expect(after.status_conditions).toEqual([]);
    // cured at turn start, so no toxic damage at the end
    expect(after.current_hp).toBe(200);
  });
});

describe('homebrew ally immunities take the same path', () => {
  const ward = (protects: boolean) => ({ name: 'Ward', triggers: [{
    event: { id: 'passive', parameters: {} }, conditions: [],
    actions: [{ id: 'block_status', parameters: { status: 'burn', protects_allies: protects } }]
  }] });

  it('a homebrew Block Status protects allies only when "Also protects allies" is ticked', () => {
    const partner = mon('partner', 'player');
    const shared = mon('holder', 'player', { ability_id: 'ward', custom_ability: ward(true) });
    expect(isImmuneToStatus(partner, 'Burned', field(shared, partner))).toBe(true);
    const own = mon('holder', 'player', { ability_id: 'ward', custom_ability: ward(false) });
    expect(isImmuneToStatus(own, 'Burned', field(own, partner))).toBe(true);
    expect(isImmuneToStatus(partner, 'Burned', field(own, partner))).toBe(false);
  });
});
