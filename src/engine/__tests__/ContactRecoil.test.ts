// Wave 2 (h): contact recoil follows PS sim/battle.ts checkMoveMakesContact (Long Reach, Protective Pads) and the
// attacker's Magic Guard (magicguard onDamage: effectType !== 'Move' -> no damage). Rough Skin: damage(baseMaxhp / 8).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 };
const mindBlown = { name: 'Mind Blown', type: 'fire', category: 'special', power: 150, accuracy: 100 };
const hit = (attacker: any, target: any, move: any = tackle) => {
  attacker.moves_details = { [move.name]: move };
  const session: any = { queued_actions: { [attacker.id]: { pokemonId: attacker.id, type: 'FIGHT', moveName: move.name, targetIds: [target.id] } }, active_pokemon_ids: [attacker.id, target.id], field_effects: {} };
  const res = resolveTurn([attacker, target], [attacker, target], session, {});
  return { res, a: res.updatedCombatants!.find((c: any) => c.id === attacker.id) };
};

describe('contact recoil exemptions (PS roughskin onDamagingHit: checkMoveMakesContact)', () => {
  it('Rough Skin: a contact hit costs the attacker floor(200 / 8) = 25', () => {
    expect(hit(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'rough-skin' })).a.current_hp).toBe(175);
  });

  it('Magic Guard takes no Rough Skin recoil (magicguard onDamage)', () => {
    expect(hit(mon('a', 'player', { ability_id: 'magic-guard' }), mon('t', 'opponent', { ability_id: 'rough-skin' })).a.current_hp).toBe(200);
  });

  it('Long Reach makes no contact (longreach onModifyMove delete flags.contact)', () => {
    expect(hit(mon('a', 'player', { ability_id: 'long-reach' }), mon('t', 'opponent', { ability_id: 'iron-barbs' })).a.current_hp).toBe(200);
  });

  it('Protective Pads: no contact effects (checkMoveMakesContact: attacker.hasItem("protectivepads"))', () => {
    expect(hit(mon('a', 'player', { held_item_id: 'protective-pads' }), mon('t', 'opponent', { ability_id: 'rough-skin' })).a.current_hp).toBe(200);
  });

  it('Long Reach: Static is never even rolled for (staticability onDamagingHit: checkMoveMakesContact)', () => {
    const asked = (attacker: any) => JSON.stringify(hit(attacker, mon('t', 'opponent', { ability_id: 'static' })).res.rolls || []).toLowerCase().includes('static');
    expect(asked(mon('a', 'player'))).toBe(true);
    expect(asked(mon('a', 'player', { ability_id: 'long-reach' }))).toBe(false);
  });

  it('Mind Blown costs Math.round(maxhp / 2), and nothing with Magic Guard (mindblown: damage from a condition)', () => {
    // round(201 / 2) = round(100.5) = 101
    expect(hit(mon('a', 'player', { current_hp: 201, max_hp: 201 }), mon('t', 'opponent'), mindBlown).a.current_hp).toBe(100);
    expect(hit(mon('a', 'player', { ability_id: 'magic-guard' }), mon('t', 'opponent'), mindBlown).a.current_hp).toBe(200);
  });
});

describe('homebrew contact exemptions take the same path', () => {
  it('a homebrew ability with "Moves Make No Contact" avoids Rough Skin', () => {
    const custom = mon('a', 'player', { ability_id: 'reach', custom_ability: { name: 'Reach', triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'prevents_contact', parameters: {} }] }] } });
    expect(hit(custom, mon('t', 'opponent', { ability_id: 'rough-skin' })).a.current_hp).toBe(200);
  });
});
