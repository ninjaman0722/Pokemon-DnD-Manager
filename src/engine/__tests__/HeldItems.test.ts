import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getPassiveStatMultiplier } from '../CombatantProperties';

describe('VTT Held Items Integration Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', heldItemId: string | null, extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    side,
    level: 50,
    types: ['normal'],
    ability_id: 'none',
    held_item_id: heldItemId,
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {
      'Thunderbolt': { 
        name: 'Thunderbolt', 
        type: 'electric', 
        category: 'special', 
        base_power: 90, 
        accuracy: 100,
        meta: { ailment: { name: 'paralysis' } }
      },
      'Water Pulse': { name: 'Water Pulse', type: 'water', category: 'special', base_power: 60, accuracy: 100 },
      'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, accuracy: 100 }
    },
    ...extra
  });

  describe('1. Leftovers Healing', () => {
    it('should heal 1/16th Max HP at turn end', () => {
      const pika = createMockPokemon('pika', 'player', 'leftovers', { current_hp: 80 });
      const session = { queued_actions: {}, active_pokemon_ids: ['pika'] };

      const res = resolveTurn([pika], [pika], session, {});
      expect(res.hpUpdates['pika']).toBe(86); // 80 + Math.max(1, 100/16) = 80 + 6 = 86
      expect(res.logs.some(l => l.includes("Leftovers restored HP"))).toBe(true);
    });
  });

  describe('2. Choice Band Stat Boost', () => {
    it('should multiply Attack stat by 1.5x passives', () => {
      const bandguy = createMockPokemon('bandguy', 'player', 'choice-band');
      // Set Choice Band triggers in local data/items/l.ts first or custom triggers
      bandguy.held_item = {
        triggers: [
          {
            event: { id: "passive", parameters: {} },
            conditions: [],
            actions: [
              {
                id: "multiply_stat",
                parameters: { stat: "Attack", multiplier: 1.5 }
              }
            ]
          }
        ]
      };

      const mult = getPassiveStatMultiplier(bandguy, {}, 'attack');
      expect(mult).toBe(1.5);
    });
  });

  describe('3. Berry Status Curing', () => {
    it('Chesto Berry should cure Sleep at turn start and consume item', () => {
      const sleepy = createMockPokemon('sleepy', 'player', 'chesto-berry');
      sleepy.status_conditions = [{ type: 'Asleep', turns_active: 0 }];

      const session = { queued_actions: {}, active_pokemon_ids: ['sleepy'] };
      const res = resolveTurn([sleepy], [sleepy], session, {});

      expect(res.statusUpdates['sleepy']).toEqual([]);
      const updatedSleepy = res.updatedCombatants!.find(c => c.id === 'sleepy');
      expect(updatedSleepy.held_item_id).toBeNull();
      expect(updatedSleepy.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes("cured of their status"))).toBe(true);
      expect(res.logs.some(l => l.includes("consumed their held chesto berry"))).toBe(true);
    });

    it('Cheri Berry should cure Paralysis at turn start and consume item', () => {
      const rigid = createMockPokemon('rigid', 'player', 'cheri-berry');
      rigid.status_conditions = [{ type: 'Paralyzed', turns_active: 0 }];

      const session = { queued_actions: {}, active_pokemon_ids: ['rigid'] };
      const res = resolveTurn([rigid], [rigid], session, {});

      expect(res.statusUpdates['rigid']).toEqual([]);
      const updatedRigid = res.updatedCombatants!.find(c => c.id === 'rigid');
      expect(updatedRigid.held_item_id).toBeNull();
      expect(updatedRigid.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes("cured of their status"))).toBe(true);
      expect(res.logs.some(l => l.includes("consumed their held cheri berry"))).toBe(true);
    });

    it('Lum Berry should cure any status at turn start and consume item', () => {
      const sick = createMockPokemon('sick', 'player', 'lum-berry');
      sick.status_conditions = [{ type: 'Burned', turns_active: 0 }];

      const session = { queued_actions: {}, active_pokemon_ids: ['sick'] };
      const res = resolveTurn([sick], [sick], session, {});

      expect(res.statusUpdates['sick']).toEqual([]);
      const updatedSick = res.updatedCombatants!.find(c => c.id === 'sick');
      expect(updatedSick.held_item_id).toBeNull();
      expect(updatedSick.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes("cured of their status"))).toBe(true);
      expect(res.logs.some(l => l.includes("consumed their held lum berry"))).toBe(true);
    });
  });

  describe('4. HP-triggered Berries', () => {
    it('Oran Berry should heal flat 10 HP when damage drops HP below 50%', () => {
      const fragile = createMockPokemon('fragile', 'player', 'oran-berry', { current_hp: 60 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['fragile'] }
        },
        active_pokemon_ids: ['fragile', 'attacker']
      };

      // Mock damage of 20: 60 -> 40 (which is <50% of 100) -> triggers Oran Berry -> heals 10 -> 50 HP!
      const overrides = {
        'expectedDamage_attacker_Slash_fragile': 20
      };

      const res = resolveTurn([fragile, attacker], [fragile, attacker], session, overrides);

      expect(res.hpUpdates['fragile']).toBe(50); // 60 - 20 + 10 = 50
      const updatedFragile = res.updatedCombatants!.find(c => c.id === 'fragile');
      expect(updatedFragile.held_item_id).toBeNull();
      expect(updatedFragile.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes("consumed their held oran berry"))).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes("restored 10 hp"))).toBe(true);
    });

    it('Sitrus Berry should heal 25% Max HP when damage drops HP below 50%', () => {
      const fragile = createMockPokemon('fragile', 'player', 'sitrus-berry', { current_hp: 60 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['fragile'] }
        },
        active_pokemon_ids: ['fragile', 'attacker']
      };

      // Mock damage of 20: 60 -> 40 (which is <50% of 100) -> triggers Sitrus Berry -> heals 25 -> 65 HP!
      const overrides = {
        'expectedDamage_attacker_Slash_fragile': 20
      };

      const res = resolveTurn([fragile, attacker], [fragile, attacker], session, overrides);

      expect(res.hpUpdates['fragile']).toBe(65); // 60 - 20 + 25 = 65
      const updatedFragile = res.updatedCombatants!.find(c => c.id === 'fragile');
      expect(updatedFragile.held_item_id).toBeNull();
      expect(updatedFragile.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes("consumed their held sitrus berry"))).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes("restored 25 hp"))).toBe(true);
    });
  });

});
