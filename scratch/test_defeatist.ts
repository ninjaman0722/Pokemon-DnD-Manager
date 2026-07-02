import { calculateBaseRawDamage } from '../src/engine/DamageCalculator';
import { getPassiveDamageMultiplier } from '../src/engine/AbilityProperties';

const defeatistAttacker = {
  id: 'defeatist',
  name: 'DEFEATIST',
  side: 'player',
  level: 50,
  types: ['normal'],
  ability_id: 'defeatist',
  current_hp: 20,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [],
  moves_details: {}
};

const defender = {
  id: 'defender',
  name: 'DEFENDER',
  side: 'opponent',
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 100,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [],
  moves_details: {}
};

const fireMove = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };

const mult = getPassiveDamageMultiplier(defeatistAttacker, defender, fireMove, {});
console.log("MULTIPLIER:", mult);

const dmg = calculateBaseRawDamage(defeatistAttacker, defender, fireMove, 1, 1, 'clear', false, {});
console.log("CALCULATED DAMAGE:", dmg);
