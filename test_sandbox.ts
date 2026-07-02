import { getModifiedMovePriority, isTargetImmuneToPriority } from './src/engine/CombatantProperties';
import { broadcastBattleEvent } from './src/engine/rules/RuleEvaluator';
import { AbilityMechanics } from './src/engine/data/abilities';

const createMockPokemon = (id: string, side: 'player' | 'opponent', abilityId: string, extra = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: abilityId,
  current_hp: 100,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 },
  status_conditions: [] as any[],
  moves_details: {
    'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90, flags: ['protect', 'mirror'] },
    'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact', 'slice'] },
    'Thunderbolt': { name: 'Thunderbolt', type: 'electric', category: 'special', base_power: 90, flags: ['protect'] }
  } as Record<string, any>,
  custom_ability: undefined as any,
  ...extra
});

const bruxish = createMockPokemon('bruxish', 'player', 'dazzling');
const opponent = createMockPokemon('opp', 'opponent', 'none');

opponent.moves_details = {
  'Grassy Glide': { name: 'Grassy Glide', type: 'grass', category: 'physical', priority: 0 }
};

const sessionGrassy = {
  field_effects: { terrain: 'grassy' },
  active_pokemon_ids: ['opp', 'bruxish'],
  combatants: [opponent, bruxish]
};

const grassyPrio = getModifiedMovePriority(opponent, opponent.moves_details['Grassy Glide'], sessionGrassy);
console.log('Grassy Prio:', grassyPrio);

const engine = sessionGrassy;
const combatants = [opponent, bruxish];
const mockEngine = {
  ...engine,
  combatants
};

console.log('Bruxish ability_id:', bruxish.ability_id);
console.log('dazzling rules:', JSON.stringify(AbilityMechanics['dazzling'], null, 2));

const beforeMoveResults = broadcastBattleEvent(mockEngine, 'on_before_move_execution', {
  attacker: opponent,
  target: bruxish,
  defender: bruxish,
  move: opponent.moves_details['Grassy Glide']
});

console.log('Before Move Results:', JSON.stringify(beforeMoveResults, null, 2));
console.log('Immune to priority:', isTargetImmuneToPriority(opponent, bruxish, opponent.moves_details['Grassy Glide'], sessionGrassy));
