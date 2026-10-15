import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getPassiveStatMultiplier, getDamageModifiers } from '../damageModifiers';
import { checkDynamicProperty } from '../CombatantProperties';
import { ItemMechanics } from '../data/items';

// Every damage-step multiplier of one hit multiplied together (getDamageModifiers per PS step)
const getPassiveDamageMultiplier = (a: any, d: any, m: any, s: any, t = 1, c = false) =>
  (['base_power', 'attack', 'defense', 'damage'] as const).flatMap(step => getDamageModifiers(a, d, m, s, step, t, c)).reduce((x, y) => x * y, 1);



describe('Held Items Backlog Integration Tests', () => {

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
        accuracy: 100
      },
      'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90, accuracy: 100 },
      'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, accuracy: 100 },
      'Leer': {
        name: 'Leer',
        type: 'normal',
        category: 'status',
        power: 0,
        base_power: 0,
        accuracy: 100,
        target: { name: 'selected-pokemon' },
        stat_changes: [{ stat: { name: 'defense' }, change: -1 }],
        meta: { stat_chance: 100 }
      }
    },
    ...extra
  });

  describe('1. Focus Sash Survival', () => {
    it('should survive a fatal hit from 100% HP and consume Focus Sash', () => {
      const defender = createMockPokemon('defender', 'player', 'focus-sash', { current_hp: 100, max_hp: 100 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock massive damage: 150 (would easily faint the defender with 100 HP)
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 150
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      // Should hang on with 1 HP
      expect(res.hpUpdates['defender']).toBe(1);
      const updatedDefender = res.updatedCombatants!.find(c => c.id === 'defender');
      expect(updatedDefender.held_item_id).toBeNull();
      expect(updatedDefender.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes("hung on using its focus sash"))).toBe(true);
    });

    it('should not survive a fatal hit if HP is not 100%', () => {
      const defender = createMockPokemon('defender', 'player', 'focus-sash', { current_hp: 99, max_hp: 100 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock damage of 100
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 100
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      // Should faint (0 HP)
      expect(res.hpUpdates['defender']).toBe(0);
      expect(res.logs.some(l => l.includes("fainted"))).toBe(true);
    });
  });

  describe('2. Choice Specs, Scarf, and Band Multipliers', () => {
    it('Choice Specs should boost Sp. Atk by 1.5x passives', () => {
      const specsUser = createMockPokemon('specs', 'player', 'choice-specs');
      const mult = getPassiveStatMultiplier(specsUser, {}, 'special-attack');
      expect(mult).toBe(1.5);
    });

    it('Choice Scarf should boost Speed by 1.5x passives', () => {
      const scarfUser = createMockPokemon('scarf', 'player', 'choice-scarf');
      const mult = getPassiveStatMultiplier(scarfUser, {}, 'speed');
      expect(mult).toBe(1.5);
    });

    it('Choice Band should boost Attack by 1.5x passives', () => {
      const bandUser = createMockPokemon('band', 'player', 'choice-band');
      const mult = getPassiveStatMultiplier(bandUser, {}, 'attack');
      expect(mult).toBe(1.5);
    });
  });

  describe('3. Pinch Berries with Gluttony & Ripen & Cheek Pouch', () => {
    it('Liechi Berry should trigger at <= 25% HP, boost Attack by +1, and consume', () => {
      const defender = createMockPokemon('defender', 'player', 'liechi-berry', { current_hp: 30, max_hp: 100 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock damage of 10: 30 -> 20 HP (which is <= 25% of 100) -> triggers Liechi Berry
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 10
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      expect(res.hpUpdates['defender']).toBe(20);
      expect(res.statStageUpdates['defender']?.attack).toBe(1);
      const updatedDefender = res.updatedCombatants!.find(c => c.id === 'defender');
      expect(updatedDefender.held_item_id).toBeNull();
      expect(updatedDefender.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes("consumed their held liechi berry"))).toBe(true);
    });

    it('Liechi Berry should trigger at <= 50% HP if user has Gluttony', () => {
      const defender = createMockPokemon('defender', 'player', 'liechi-berry', { 
        current_hp: 60, 
        max_hp: 100,
        ability_id: 'gluttony'
      });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock damage of 20: 60 -> 40 HP (which is <= 50% of 100) -> triggers Liechi Berry due to Gluttony
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 20
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      expect(res.hpUpdates['defender']).toBe(40);
      expect(res.statStageUpdates['defender']?.attack).toBe(1);
      const updatedDefender = res.updatedCombatants!.find(c => c.id === 'defender');
      expect(updatedDefender.held_item_id).toBeNull();
      expect(updatedDefender.held_item_consumed).toBe(true);
    });

    it('Liechi Berry should boost Attack by +2 stages if user has Ripen', () => {
      const defender = createMockPokemon('defender', 'player', 'liechi-berry', { 
        current_hp: 30, 
        max_hp: 100,
        ability_id: 'ripen'
      });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock damage of 10: 30 -> 20 HP (which is <= 25% of 100) -> triggers Liechi Berry -> boosts by 2 due to Ripen
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 10
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      expect(res.hpUpdates['defender']).toBe(20);
      expect(res.statStageUpdates['defender']?.attack).toBe(2);
    });

    it('should restore additional 33% max HP if user has Cheek Pouch when consuming any berry', () => {
      const defender = createMockPokemon('defender', 'player', 'liechi-berry', { 
        current_hp: 30, 
        max_hp: 100,
        ability_id: 'cheek-pouch'
      });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      // Mock damage of 10: 30 -> 20 HP (which is <= 25% of 100) -> triggers Liechi Berry -> Cheek Pouch heals 33 HP -> 53 HP
      const overrides = {
        'expectedDamage_attacker_Slash_defender': 10
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, overrides);

      expect(res.hpUpdates['defender']).toBe(53); // 20 + 33 = 53
      expect(res.logs.some(l => l.includes("Cheek Pouch restored additional HP"))).toBe(true);
    });
  });

  describe('4. Type-boosting Plates & Type-reduction Berries', () => {
    it('Flame Plate boosts the holder\'s Fire moves\' base power by 4915/4096 (PS data/items.ts flameplate onBasePower)', () => {
      const attacker = createMockPokemon('attacker', 'player', 'flame-plate');
      const move = { name: 'Flamethrower', type: 'fire', category: 'special' };
      expect(getDamageModifiers(attacker, null, move, {}, 'base_power')).toEqual([4915 / 4096]);
    });

    it('Flame Plate should not boost Non-Fire moves', () => {
      const attacker = createMockPokemon('attacker', 'player', 'flame-plate');
      const move = { name: 'Thunderbolt', type: 'electric', category: 'special' };
      const mult = getPassiveDamageMultiplier(attacker, null, move, {});
      expect(mult).toBe(1.0);
    });

    it('Occa Berry should halve Super-Effective Fire damage passives', () => {
      const defender = createMockPokemon('defender', 'player', 'occa-berry');
      const move = { name: 'Flamethrower', type: 'fire', category: 'special' };
      // occa berry triggers if move is fire and type effectiveness is super effective (typeMultiplier > 1)
      const mult = getPassiveDamageMultiplier(null, defender, move, {}, 2.0);
      expect(mult).toBe(0.5);
    });
  });

  describe('5. Macho Brace Speed Halving', () => {
    it('should halve Speed stat via passive multipliers', () => {
      const machoUser = createMockPokemon('macho', 'player', 'macho-brace');
      const mult = getPassiveStatMultiplier(machoUser, {}, 'speed');
      expect(mult).toBe(0.5);
    });
  });

  describe('5b. Scope Lens & Clamperl Stats & Lagging Tail & Shed Shell & Shell Bell & Kee/Maranga Berries & Custap & Jaboca/Rowap & Herb Items', () => {
    it('Scope Lens and Razor Claw should boost critical stage passively', () => {
      const lensUser = createMockPokemon('lens', 'player', 'scope-lens');
      expect(checkDynamicProperty(lensUser, {}, 'boost_critical_stage')).toBe(true);
      const clawUser = createMockPokemon('claw', 'player', 'razor-claw');
      expect(checkDynamicProperty(clawUser, {}, 'boost_critical_stage')).toBe(true);
    });

    it('Clamperl Sp. Def should double with Deep Sea Scale and Sp. Atk with Deep Sea Tooth', () => {
      const clamperlScale = createMockPokemon('clamperlScale', 'player', 'deep-sea-scale', { species_id: 'clamperl' });
      const multDef = getPassiveStatMultiplier(clamperlScale, {}, 'special-defense');
      expect(multDef).toBe(2.0);

      const clamperlTooth = createMockPokemon('clamperlTooth', 'player', 'deep-sea-tooth', { species_id: 'clamperl' });
      const multAtk = getPassiveStatMultiplier(clamperlTooth, {}, 'special-attack');
      expect(multAtk).toBe(2.0);
    });

    it('Lagging Tail and Full Incense should grant moves_last property passively', () => {
      const tailUser = createMockPokemon('tail', 'player', 'lagging-tail');
      expect(checkDynamicProperty(tailUser, {}, 'moves_last')).toBe(true);

      const incenseUser = createMockPokemon('incense', 'player', 'full-incense');
      expect(checkDynamicProperty(incenseUser, {}, 'moves_last')).toBe(true);
    });

    it('Shed Shell should allow switching out even under Shadow Tag', () => {
      const trapped = createMockPokemon('trapped', 'player', 'shed-shell');
      const trapper = createMockPokemon('trapper', 'opponent', 'none', { ability_id: 'shadow-tag' });

      const session = {
        queued_actions: {
          'trapped': { pokemonId: 'trapped', type: 'SWITCH' as const, actionDetails: { newPokemonId: 'bench' } }
        },
        active_pokemon_ids: ['trapped', 'trapper']
      };

      const bench = createMockPokemon('bench', 'player', 'none');
      const res = resolveTurn([trapped, trapper], [trapped, trapper, bench], session, {});

      expect(res.logs.some(l => l.includes("cannot switch"))).toBe(false);
      expect(res.logs.some(l => l.includes("switched out for BENCH"))).toBe(true);
    });

    it('Shell Bell should heal holder by 1/8 of damage dealt on hit', () => {
      const attacker = createMockPokemon('attacker', 'player', 'shell-bell', { current_hp: 50, max_hp: 100 });
      const defender = createMockPokemon('defender', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['attacker', 'defender']
      };

      const overrides = {
        'expectedDamage_attacker_Slash_defender': 80
      };

      const res = resolveTurn([attacker, defender], [attacker, defender], session, overrides);

      console.log("SHELL BELL LOGS:", res.logs);
      console.log("SHELL BELL HP UPDATES:", res.hpUpdates);

      expect(res.hpUpdates['attacker']).toBe(60);
      expect(res.logs.some(l => l.includes("restored 10 HP"))).toBe(true);
    });

    it('Kee Berry should raise Defense on physical hit and Maranga Berry Sp. Def on special hit', () => {
      const defenderKee = createMockPokemon('defenderKee', 'player', 'kee-berry', { stat_stages: { defense: 0 } });
      const attackerPhys = createMockPokemon('attackerPhys', 'opponent', 'none');
      let session: any = {
        queued_actions: {
          'attackerPhys': { pokemonId: 'attackerPhys', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defenderKee'] }
        },
        active_pokemon_ids: ['defenderKee', 'attackerPhys']
      };
      let overrides: any = {
        'expectedDamage_attackerPhys_Slash_defenderKee': 10
      };

      let res = resolveTurn([defenderKee, attackerPhys], [defenderKee, attackerPhys], session, overrides);
      expect(res.statStageUpdates['defenderKee']?.defense).toBe(1);

      const defenderMaranga = createMockPokemon('defenderMaranga', 'player', 'maranga-berry', { stat_stages: { 'special-defense': 0 } });
      const attackerSpec = createMockPokemon('attackerSpec', 'opponent', 'none');
      session = {
        queued_actions: {
          'attackerSpec': { pokemonId: 'attackerSpec', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['defenderMaranga'] }
        },
        active_pokemon_ids: ['defenderMaranga', 'attackerSpec']
      };
      overrides = {
        'expectedDamage_attackerSpec_Thunderbolt_defenderMaranga': 10
      };

      res = resolveTurn([defenderMaranga, attackerSpec], [defenderMaranga, attackerSpec], session, overrides);
      expect(res.statStageUpdates['defenderMaranga']?.['special-defense']).toBe(1);
    });

    // PS custapberry.onFractionalPriority: eaten when the holder's move is queued (not at the end of the turn)
    it('Custap Berry should grant moves_first_in_bracket and consume at low HP', () => {
      const defender = createMockPokemon('defender', 'player', 'custap-berry', { current_hp: 20, max_hp: 100 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      expect(checkDynamicProperty(defender, {}, 'moves_first_in_bracket')).toBe(true);

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] },
          'defender': { pokemonId: 'defender', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['attacker'] }
        },
        active_pokemon_ids: ['defender', 'attacker']
      };

      const res = resolveTurn([defender, attacker], [defender, attacker], session, {
        'expectedDamage_attacker_Slash_defender': 5
      });
      const updatedDefender = res.updatedCombatants!.find(c => c.id === 'defender');
      expect(updatedDefender.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes('let it move first'))).toBe(true);
    });

    it('Jaboca Berry should damage attacker on physical hit and Rowap Berry on special hit', () => {
      const defenderKee = createMockPokemon('defenderKee', 'player', 'jaboca-berry');
      const attackerPhys = createMockPokemon('attackerPhys', 'opponent', 'none', { current_hp: 100, max_hp: 100 });
      let session: any = {
        queued_actions: {
          'attackerPhys': { pokemonId: 'attackerPhys', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defenderKee'] }
        },
        active_pokemon_ids: ['defenderKee', 'attackerPhys']
      };
      let overrides: any = {
        'expectedDamage_attackerPhys_Slash_defenderKee': 10
      };

      let res = resolveTurn([defenderKee, attackerPhys], [defenderKee, attackerPhys], session, overrides);
      expect(res.hpUpdates['attackerPhys']).toBe(88);

      const defenderMaranga = createMockPokemon('defenderMaranga', 'player', 'rowap-berry');
      const attackerSpec = createMockPokemon('attackerSpec', 'opponent', 'none', { current_hp: 100, max_hp: 100 });
      session = {
        queued_actions: {
          'attackerSpec': { pokemonId: 'attackerSpec', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['defenderMaranga'] }
        },
        active_pokemon_ids: ['defenderMaranga', 'attackerSpec']
      };
      overrides = {
        'expectedDamage_attackerSpec_Thunderbolt_defenderMaranga': 10
      };

      res = resolveTurn([defenderMaranga, attackerSpec], [defenderMaranga, attackerSpec], session, overrides);
      expect(res.hpUpdates['attackerSpec']).toBe(88);
    });

    it('White Herb should restore lowered stat stages to 0', () => {
      const holder = createMockPokemon('holder', 'player', 'white-herb');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Leer', targetIds: ['holder'] }
        },
        active_pokemon_ids: ['holder', 'attacker']
      };
      
      const res = resolveTurn([holder, attacker], [holder, attacker], session, {});
      const updatedHolder = res.updatedCombatants!.find(c => c.id === 'holder');
      expect(updatedHolder.stat_stages.defense).toBe(0);
      expect(updatedHolder.held_item_id).toBeNull();
      expect(updatedHolder.held_item_consumed).toBe(true);
    });

    it('Mental Herb cures Taunted but not Confused (PS data/items.ts mentalherb: attract, taunt, encore, torment, disable, healblock)', () => {
      const holder = createMockPokemon('holder', 'player', 'mental-herb', { 
        status_conditions: [{ type: 'taunted', turns_active: 1 }, { type: 'confused', turns_active: 2 }]
      });
      const session = {
        queued_actions: {},
        active_pokemon_ids: ['holder']
      };
      
      const res = resolveTurn([holder], [holder], session, {});
      const updatedHolder = res.updatedCombatants!.find(c => c.id === 'holder');
      expect(updatedHolder.status_conditions.map((s: any) => s.type)).toEqual(['confused']);
      expect(updatedHolder.held_item_id).toBeNull();
      expect(updatedHolder.held_item_consumed).toBe(true);
    });
  });

  describe('6. Backlog Completeness', () => {
    it('should have all 181 backlog items registered in ItemMechanics', () => {
      const backlog = [
        "adamant-orb", "aguav-berry", "apicot-berry", "babiri-berry", "beast-ball", "belue-berry", "berry-juice", "big-root", "black-belt", "black-glasses", "black-sludge", "bluk-berry", "bright-powder", "charcoal", "charti-berry", "cherish-ball", "chilan-berry", "choice-scarf", "choice-specs", "chople-berry", "coba-berry", "colbur-berry", "cornn-berry", "custap-berry", "damp-rock", "deep-sea-scale", "deep-sea-tooth", "destiny-knot", "dive-ball", "draco-plate", "dragon-fang", "dread-plate", "dream-ball", "durin-berry", "dusk-ball", "earth-plate", "enigma-berry", "expert-belt", "fast-ball", "figy-berry", "fist-plate", "flame-orb", "flame-plate", "focus-band", "focus-sash", "friend-ball", "full-incense", "ganlon-berry", "great-ball", "grepa-berry", "grip-claw", "haban-berry", "hard-stone", "heal-ball", "heat-rock", "heavy-ball", "hondew-berry", "iapapa-berry", "icicle-plate", "icy-rock", "insect-plate", "iron-ball", "iron-plate", "jaboca-berry", "kasib-berry", "kebia-berry", "kee-berry", "kelpsy-berry", "kings-rock", "lagging-tail", "lansat-berry", "lax-incense", "leppa-berry", "level-ball", "liechi-berry", "light-ball", "light-clay", "love-ball", "lucky-punch", "lure-ball", "lustrous-orb", "luxury-ball", "macho-brace", "magnet", "mago-berry", "magost-berry", "maranga-berry", "master-ball", "meadow-plate", "mental-herb", "metal-coat", "metal-powder", "metronome", "micle-berry", "mind-plate", "miracle-seed", "moon-ball", "muscle-band", "mystic-water", "nanab-berry", "nest-ball", "net-ball", "never-melt-ice", "nomel-berry", "occa-berry", "odd-incense", "pamtre-berry", "park-ball", "passho-berry", "payapa-berry", "persim-berry", "petaya-berry", "pinap-berry", "poison-barb", "poke-ball", "pomeg-berry", "power-anklet", "power-band", "power-belt", "power-bracer", "power-herb", "power-lens", "power-weight", "premier-ball", "qualot-berry", "quick-ball", "quick-claw", "quick-powder", "rabuta-berry", "razor-claw", "razor-fang", "razz-berry", "repeat-ball", "rindo-berry", "rock-incense", "rose-incense", "roseli-berry", "rowap-berry", "safari-ball", "salac-berry", "scope-lens", "sea-incense", "sharp-beak", "shed-shell", "shell-bell", "shuca-berry", "silk-scarf", "silver-powder", "sky-plate", "smooth-rock", "soft-sand", "soul-dew", "spell-tag", "spelon-berry", "splash-plate", "spooky-plate", "sport-ball", "starf-berry", "stick", "sticky-barb", "stone-plate", "tamato-berry", "tanga-berry", "thick-club", "timer-ball", "toxic-orb", "toxic-plate", "twisted-spoon", "ultra-ball", "wacan-berry", "watmel-berry", "wave-incense", "wepear-berry", "white-herb", "wide-lens", "wiki-berry", "wise-glasses", "yache-berry", "zap-plate", "zoom-lens"
      ];
      const missing = backlog.filter(item => !(item in ItemMechanics));
      expect(missing).toEqual([]);
    });
  });

});
