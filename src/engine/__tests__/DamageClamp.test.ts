// The damage a hit deals is the HP the target actually lost (PS sim/pokemon.ts damage(): `this.hp -= d; if (this.hp <= 0)
// d += this.hp`, and sim/battle.ts spreadDamage logs `-damage` and returns that clamped number). Everything that reads
// "damage dealt" in PS reads it: drain (spreadDamage `Math.round(targetDamage * drain)`), recoil and Shell Bell
// (move.totalDamage, summed from spreadDamage's results), Counter / Metal Burst (attackedBy / DamagingHit damage),
// Innards Out (onDamagingHit damage), and DamagingHit itself (homebrew on_damage_taken's [damage_taken]).
// Hand numbers: L50, every stat 120 (homebrewE2E instance), foe at 10 HP; damage = floor(22 * BP / 50) + 2 before mods.
import { describe, it, expect, afterEach } from 'vitest';
import { openCampaign, instance, runBattle, officialMove, type Campaign } from './helpers/homebrewE2E';

let campaign: Campaign | undefined;
afterEach(() => { campaign?.close(); campaign = undefined; });

const official = {
  'giga-drain': officialMove('Giga Drain', 'grass', 'special', 75),
  'double-edge': officialMove('Double-Edge', 'normal', 'physical', 120),
  tackle: officialMove('Tackle', 'normal', 'physical', 40),
};
const hitLowFoe = (move: string, attacker: Record<string, any> = {}, foe: Record<string, any> = {}) => {
  campaign = campaign ?? openCampaign({});
  return runBattle(campaign, {
    player: [instance('a', 'p1', { types: ['water'], moveset: [move], ...attacker })],
    opponent: [instance('f', 'p2', { current_hp: 10, ...foe })], official, actions: { a: move },
  });
};
const logs = (res: any): string[] => res.logs || [];

describe('damage dealt = HP actually lost (PS spreadDamage / pokemon.damage clamp)', () => {
  it('the log says the HP the target lost: Tackle (19) on a 10 HP foe "took 10 damage", not 19', () => {
    const res = hitLowFoe('tackle');
    expect(res.hp('f')).toBe(0);
    expect(logs(res).some(l => l.includes('f took 10 damage.'))).toBe(true);
    expect(logs(res).some(l => l.includes('took 19 damage'))).toBe(false);
  });

  it('drain heals half the HP lost: Giga Drain (35) on 10 HP heals round(10 / 2) = 5', () => {
    expect(hitLowFoe('giga-drain', { current_hp: 100 }).hp('a')).toBe(105);
  });

  it('recoil is a third of the HP lost: Double-Edge on 10 HP costs round(10 * 33 / 100) = 3', () => {
    expect(hitLowFoe('double-edge').hp('a')).toBe(197);
  });

  it('Shell Bell heals an eighth of the HP lost: floor(10 / 8) = 1', () => {
    expect(hitLowFoe('tackle', { current_hp: 100, held_item_id: 'shell-bell' }).hp('a')).toBe(101);
  });

  it('Innards Out hits back for the HP its holder lost (10), not the hit (19)', () => {
    expect(hitLowFoe('tackle', {}, { ability_id: 'innards-out' }).hp('a')).toBe(190);
  });

  it('homebrew: an on_damage_taken rule reads [damage_taken] as the HP lost (10), like PS DamagingHit', () => {
    campaign = openCampaign({ abilities: [{ name: 'Spite Shell', description: '', triggers: [{
      event: { id: 'on_damage_taken', parameters: { damage_type: 'Any' } }, conditions: [],
      actions: [{ id: 'deal_damage', parameters: { target: 'attacker', damage_type: 'Flat HP', amount: '[damage_taken]' } }],
    }] }] });
    expect(hitLowFoe('tackle', {}, { ability_id: 'spite-shell' }).hp('a')).toBe(190);
  });

  it('a hit that does not KO is unchanged: Tackle on a full foe takes 19', () => {
    const res = hitLowFoe('tackle', {}, { current_hp: 200 });
    expect(res.hp('f')).toBe(181);
    expect(logs(res).some(l => l.includes('f took 19 damage.'))).toBe(true);
  });
});
