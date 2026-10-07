// Wave 5 root causes X5 and X6 (DOCS/ps-audit/abilities-a-l.md):
// X5: ability check_weather sees no weather while Cloud Nine / Air Lock is out (PS pokemon.effectiveWeather,
//     field.suppressingWeather); X6: stat-drop immunities only stop drops another Pokémon causes (PS clearbody /
//     hypercutter / bigpecks / keeneye / whitesmoke / fullmetalbody .onTryBoost: `if (source && target === source) return;`).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getEffectiveStat } from '../DamageCalculator';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves = {
  'Close Combat': { name: 'Close Combat', type: 'fighting', category: 'physical', power: 120, accuracy: 100 },
  Growl: { name: 'Growl', type: 'normal', category: 'status', power: 0, accuracy: 100 },
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 300, max_hp: 300, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { ...moves }, ...extra
});
const turn = (active: any[], queued: Record<string, [string, string]>, weather?: string) => {
  const queued_actions = Object.fromEntries(Object.entries(queued).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const session: any = { field_effects: weather ? { weather, weather_turns: 5 } : {}, active_pokemon_ids: active.map(c => c.id), queued_actions };
  const res = resolveTurn(active, active, session, {});
  return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
};

describe('X5: Cloud Nine / Air Lock hide the weather from abilities', () => {
  it('Chlorophyll doubles Speed in sun (120 -> 240), not while Cloud Nine is out (chlorophyll uses effectiveWeather)', () => {
    const c = mon('venusaur', 'player', { ability_id: 'chlorophyll' });
    expect(getEffectiveStat(c, 'speed', { battleEngine: { weather: 'Sunshine', combatants: [c] } })).toBe(240);
    const golduck = mon('golduck', 'opponent', { ability_id: 'cloud-nine' });
    expect(getEffectiveStat(c, 'speed', { battleEngine: { weather: 'Sunshine', combatants: [c, golduck] } })).toBe(120);
    const rayquaza = mon('rayquaza', 'opponent', { ability_id: 'air-lock' });
    expect(getEffectiveStat(c, 'speed', { battleEngine: { weather: 'Sunshine', combatants: [c, rayquaza] } })).toBe(120);
  });

  it('Dry Skin heals 1/8 in rain (300 -> 237 from 200), not under Air Lock', () => {
    const hurt = () => mon('toxicroak', 'player', { ability_id: 'dry-skin', current_hp: 200 });
    expect(turn([hurt(), mon('b', 'opponent')], {}, 'Rain')('toxicroak').current_hp).toBe(237);
    expect(turn([hurt(), mon('b', 'opponent', { ability_id: 'air-lock' })], {}, 'Rain')('toxicroak').current_hp).toBe(200);
  });

  it('homebrew: a custom weather-gated ability is hidden by a homebrew suppress_weather ability too', () => {
    const c = mon('c', 'player', { ability_id: 'chlorophyll' });
    const fog = mon('f', 'opponent', { ability_id: 'homebrew', custom_ability: { id: 'homebrew', name: 'Fog', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'suppress_weather', parameters: {} }] }] } });
    expect(getEffectiveStat(c, 'speed', { battleEngine: { weather: 'Sunshine', combatants: [c, fog] } })).toBe(120);
  });
});

describe('X6: stat-drop immunities only block drops from others', () => {
  it("Clear Body doesn't stop Close Combat's own Def / SpD drop, but blocks a foe's Growl", () => {
    const own = turn([mon('a', 'player', { ability_id: 'clear-body' }), mon('b', 'opponent')], { a: ['Close Combat', 'b'] })('a');
    expect([own.stat_stages.defense, own.stat_stages['special-defense']]).toEqual([-1, -1]);
    const growled = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'clear-body' })], { a: ['Growl', 'b'] })('b');
    expect(growled.stat_stages.attack ?? 0).toBe(0);
    const hyper = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'hyper-cutter' })], { a: ['Growl', 'b'] })('b');
    expect(hyper.stat_stages.attack ?? 0).toBe(0);
  });

  it("Gooey's drop on a contact attacker counts as foe-caused, so Defiant answers it (+2 Atk; PS defiant.onAfterEachBoost source)", () => {
    const a = turn([mon('a', 'player', { ability_id: 'defiant' }), mon('b', 'opponent', { ability_id: 'gooey' })], { a: ['Tackle', 'b'] })('a');
    expect([a.stat_stages.speed, a.stat_stages.attack]).toEqual([-1, 2]);
  });

  it('homebrew: a custom ability with only a stat-drop immunity lets its own move lower its stats', () => {
    const wall = { id: 'homebrew', name: 'Wall', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'immunity', parameters: { immunity_type: 'Stat Changes', stat: 'all' } }] }] };
    const own = turn([mon('a', 'player', { ability_id: 'homebrew', custom_ability: wall }), mon('b', 'opponent')], { a: ['Close Combat', 'b'] })('a');
    expect(own.stat_stages.defense).toBe(-1);
    const growled = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'homebrew', custom_ability: wall })], { a: ['Growl', 'b'] })('b');
    expect(growled.stat_stages.attack ?? 0).toBe(0);
  });
});
