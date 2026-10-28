// Game XP (TARGET Decision 10): PokéAPI growth rates and the Gen VII+ scaled formula (Bulbapedia "Experience")
import { describe, it, expect } from 'vitest';
import { isLevelItem, experienceForLevel, levelForExperience, xpGain, xpAwards, xpBattleOf, xpProgress, experienceOf } from '../experience';

describe('growth rates (PokéAPI /growth-rate levels[])', () => {
  it('match PokéAPI: medium-slow L2 9 / L100 1,059,860; fast L100 800,000; erratic 600,000; fluctuating 1,640,000', () => {
    expect(experienceForLevel('medium-slow', 2)).toBe(9);
    expect(experienceForLevel('medium-slow', 100)).toBe(1059860);
    expect(experienceForLevel('fast', 100)).toBe(800000);
    expect(experienceForLevel('slow-then-very-fast', 100)).toBe(600000);
    expect(experienceForLevel('fast-then-very-slow', 100)).toBe(1640000);
    expect(experienceForLevel('medium', 10)).toBe(1000); // medium fast = n^3
  });
  it('the level is the highest threshold reached', () => {
    expect(levelForExperience('medium', 999)).toBe(9);
    expect(levelForExperience('medium', 1000)).toBe(10);
    expect(levelForExperience('medium', 5_000_000)).toBe(100);
    expect(experienceOf({ level: 10, growth_rate: 'medium' })).toBe(1000);
    expect(xpProgress({ level: 10, experience: 1100, growth_rate: 'medium' })).toEqual({ into: 100, span: 331, toNext: 231 });
  });
});

describe('xpGain: Gen VII+ (b·L/5 · 1/s · ((2L+10)/(L+Lp+10))^2.5 + 1) · e · f', () => {
  // b = 112 (PokéAPI pikachu base_experience), foe level 10
  it('same level: floor(112·10/5) + 1 = 225', () => {
    expect(xpGain({ baseExp: 112, foeLevel: 10, level: 10 })).toBe(225);
  });
  it('a lower-level winner gets more: (30/25)^2.5 = 1.5774 -> floor(224·1.5774) + 1 = 354', () => {
    expect(xpGain({ baseExp: 112, foeLevel: 10, level: 5 })).toBe(354);
  });
  it('Lucky Egg ×1.5 (337.5 rounds down at .5 -> 337); 220+ friendship ×4915/4096 (-> 404)', () => {
    expect(xpGain({ baseExp: 112, foeLevel: 10, level: 10, heldItem: 'lucky-egg' })).toBe(337);
    expect(xpGain({ baseExp: 112, foeLevel: 10, level: 10, heldItem: 'lucky-egg', friendship: 220 })).toBe(404);
  });
  it('Exp. Share (s = 2): half the base, floor(224/2) + 1 = 113; no trainer-battle bonus in Gen VII+', () => {
    expect(xpGain({ baseExp: 112, foeLevel: 10, level: 10, participated: false })).toBe(113);
  });
});

describe('the End-battle award (xpBattleOf, xpAwards)', () => {
  const pokemon: any[] = [
    { id: 'a1', name: 'pikachu', species_id: 'pikachu', level: 10, current_hp: 20 },
    { id: 'a2', name: 'eevee', species_id: 'eevee', level: 10, current_hp: 0 },
    { id: 'a3', name: 'onix', species_id: 'onix', level: 10, current_hp: 30 },
    { id: 'n1', name: 'rattata', species_id: 'rattata', level: 10, current_hp: 0 },
    { id: 'n2', name: 'pidgey', species_id: 'pidgey', level: 10, current_hp: 5 },
  ];
  const trainers: any[] = [{ id: 'ash', name: 'Ash', role: 'Player', categoryId: 'p', user_id: 'u', active_party: ['a1', 'a2', 'a3'] }];
  const session = { playerTeamIds: ['a1', 'a2'], playerTrainerIds: ['ash'], opponentTeamIds: ['n1', 'n2'], customOpponents: [{ id: 'w1', name: 'zubat', species_id: 'zubat', level: 8, current_hp: 0 }] };
  it('foes = the fainted ones (stored and wild); recipients = who battled, plus the party with Exp. Share', () => {
    const b = xpBattleOf(session, pokemon, trainers, true);
    expect(b.foes.map(f => f.id)).toEqual(['n1', 'w1']);
    expect(b.recipients.map(r => [r.id, r.participated, r.fainted])).toEqual([['a1', true, false], ['a2', true, true], ['a3', false, false]]);
    expect(xpBattleOf(session, pokemon, trainers, false).recipients.map(r => r.id)).toEqual(['a1', 'a2']);
  });
  it('sums every foe at the pre-battle level; fainted get none; Exp. Share gets the s = 2 share', () => {
    const b = xpBattleOf(session, pokemon, trainers, true);
    const awards = xpAwards([{ level: 10, baseExp: 112 }, { level: 10, baseExp: 112 }], b.recipients);
    expect(awards).toEqual({ a1: 450, a2: 0, a3: 226 });
  });
});

describe('isLevelItem (players can\'t change levels: firestore.rules ownerKeepsLevel)', () => {
  it('Rare Candy and every Exp. Candy are DM-only; other items are not', () => {
    expect(['rare-candy', 'exp-candy-xs', 'exp-candy-xl'].every(isLevelItem)).toBe(true);
    expect(isLevelItem('potion')).toBe(false);
  });
});
