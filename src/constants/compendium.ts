import { 
  Sun, CloudRain, Wind, Snowflake, Zap, Sparkles, Eye, ShieldAlert, AlertTriangle 
} from 'lucide-react';

export const STATIC_CONDITIONS = [
  { id: 'burn', name: 'Burn', abbr: 'BRN', color: '#f97316', isVolatile: false, cure: 'Medicine / Full Heal', catchModifier: -2, desc: 'Halves physical Attack damage. Deals 1/16th of maximum HP at the end of each combat round.' },
  { id: 'freeze', name: 'Freeze', abbr: 'FRZ', color: '#38bdf8', isVolatile: false, cure: 'Fire move / Start of turn (20% check)', catchModifier: -4, desc: 'Target is completely incapacitated. 20% chance to thaw each round. Applying fire moves to the frozen Pokémon instantly cures it.' },
  { id: 'paralysis', name: 'Paralysis', abbr: 'PAR', color: '#eab308', isVolatile: false, cure: 'Cheri Berry / Paralyze Heal', catchModifier: -2, desc: 'Decreases Speed by 50%. 25% chance each turn to be "fully paralyzed" and lose the ability to move.' },
  { id: 'poison', name: 'Poison', abbr: 'PSN', color: '#a855f7', isVolatile: false, cure: 'Pecha Berry / Antidote', catchModifier: -2, desc: 'Deals 1/8th of maximum HP at the end of each combat round.' },
  { id: 'toxic', name: 'Toxic Poison', abbr: 'TOX', color: '#c084fc', isVolatile: false, cure: 'Full Restore / Antidote', catchModifier: -3, desc: 'Deals escalating poison damage at the end of each round (1/16th max HP, then 2/16th, 3/16th...).' },
  { id: 'sleep', name: 'Sleep', abbr: 'SLP', color: '#94a3b8', isVolatile: false, cure: 'Chesto Berry / Awakening', catchModifier: -5, desc: 'Target is completely incapacitated. Rolls a d3/d4 on sleep entry to determine duration. Cured upon wake up.' },
  { id: 'confusion', name: 'Confusion', abbr: 'CNF', color: '#fb7185', isVolatile: true, cure: 'Switch out / Persim Berry', catchModifier: 0, desc: 'At the start of its turn, 33% chance to hit self instead, dealing 40 BP physical neutral damage. Clears upon switching.' },
  { id: 'infatuation', name: 'Infatuation', abbr: 'INF', color: '#ec4899', isVolatile: true, cure: 'Switch out / Mental Herb', catchModifier: 0, desc: '50% chance to fail to attack an opponent of the opposite gender. Clears upon switching.' },
  { id: 'flinch', name: 'Flinch', abbr: 'FLN', color: '#cbd5e1', isVolatile: true, cure: 'End of current round', catchModifier: 0, desc: 'Target cannot perform any actions this turn. Only occurs if the attacker acts before the target.' }
];

export const ENVIRONMENTS = [
  { id: 'clear', category: 'weather', name: 'Clear Sky', icon: Sun, color: 'from-amber-400/20 to-orange-500/10', desc: 'No active battlefield modifications. Default conditions.' },
  { id: 'sunny', category: 'weather', name: 'Harsh Sunlight', icon: Sun, color: 'from-orange-500/30 to-red-600/10', desc: 'Boosts Fire-type moves by 50%. Weakens Water-type moves by 50%. Solar Beam charges instantly. Synthesis heals 2/3 maximum HP. Prevents Freeze.' },
  { id: 'rain', category: 'weather', name: 'Heavy Rain', icon: CloudRain, color: 'from-blue-500/30 to-indigo-600/10', desc: 'Boosts Water-type moves by 50%. Weakens Fire-type moves by 50%. Thunder and Hurricane never miss.' },
  { id: 'sandstorm', category: 'weather', name: 'Sandstorm', icon: Wind, color: 'from-yellow-600/30 to-amber-700/10', desc: 'Deals 1/16th max HP damage at the end of each round to non-Rock/Ground/Steel Pokémon. Boosts Special Defense of Rock Pokémon by 50%. Shore Up heals 2/3 HP.' },
  { id: 'snow', category: 'weather', name: 'Snow / Hail', icon: Snowflake, color: 'from-sky-300/30 to-blue-400/10', desc: 'Boosts Defense of Ice-type Pokémon by 50%. Blizzard never misses. Allows the activation of Aurora Veil.' },
  { id: 'fog', category: 'weather', name: 'Thick Fog', icon: Wind, color: 'from-slate-500/30 to-zinc-600/10', desc: 'Reduces accuracy of all Pokémon moves.' },
  
  { id: 'electric-terrain', category: 'terrain', name: 'Electric Terrain', icon: Zap, color: 'from-yellow-400/30 to-yellow-600/10', desc: 'Boosts Electric moves by 30% for ground-bound Pokémon. Prevents ground-bound Pokémon from falling asleep. Rest fails. Triggers Quark Drive.' },
  { id: 'grassy-terrain', category: 'terrain', name: 'Grassy Terrain', icon: Sparkles, color: 'from-green-500/30 to-emerald-600/10', desc: 'Boosts Grass moves by 30% for ground-bound Pokémon. Ground-bound Pokémon heal 1/16th max HP at the end of each round. Halves Earthquake/Magnmagnitude damage.' },
  { id: 'misty-terrain', category: 'terrain', name: 'Misty Terrain', icon: Wind, color: 'from-pink-400/30 to-purple-500/10', desc: 'Halves Dragon-type damage. Ground-bound Pokémon are immune to status conditions and confusion.' },
  { id: 'psychic-terrain', category: 'terrain', name: 'Psychic Terrain', icon: Eye, color: 'from-purple-500/30 to-pink-500/10', desc: 'Boosts Psychic moves by 30% for ground-bound Pokémon. Ground-bound Pokémon become immune to priority moves (e.g. Quick Attack). Boosts Expanding Force.' },

  { id: 'stealth-rock', category: 'hazard', name: 'Stealth Rock', icon: ShieldAlert, color: 'from-stone-500/30 to-stone-700/10', desc: 'Deals entry damage to switching-in Pokémon based on their weakness to the Rock type. Ranges from 3.125% to 50% max HP.' },
  { id: 'spikes', category: 'hazard', name: 'Spikes', icon: AlertTriangle, color: 'from-red-500/30 to-red-700/10', desc: 'Deals fixed entry damage to ground-bound Pokémon (1 layer: 12.5%, 2 layers: 16.6%, 3 layers: 25% max HP).' },
  { id: 'toxic-spikes', category: 'hazard', name: 'Toxic Spikes', icon: Zap, color: 'from-purple-500/30 to-purple-700/10', desc: 'Poisons ground-bound Pokémon upon entering. 1 layer causes normal Poison; 2 layers cause Badly Poisoned (Toxic).' },
  { id: 'sticky-web', category: 'hazard', name: 'Sticky Web', icon: Wind, color: 'from-amber-500/30 to-amber-700/10', desc: 'Decreases the Speed of all entering ground-bound Pokémon by 1 stage.' }
];

export const TYPE_LIST = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

export const TYPE_COLORS: Record<string, string> = {
  Normal: '#a8a878', Fire: '#f08030', Water: '#6890f0', Electric: '#f8d030', Grass: '#78c850', Ice: '#98d8d8',
  Fighting: '#c03028', Poison: '#a040a0', Ground: '#e0c068', Flying: '#a890f0', Psychic: '#f85888', Bug: '#a8b820',
  Rock: '#b8a038', Ghost: '#705898', Dragon: '#7038f8', Dark: '#705848', Steel: '#b8b8d0', Fairy: '#ee99ac'
};

export const MATCHUPS: Record<string, { double_to: string[], half_to: string[], zero_to: string[] }> = {
  Normal: { double_to: [], half_to: ['Rock', 'Steel'], zero_to: ['Ghost'] },
  Fire: { double_to: ['Grass', 'Ice', 'Bug', 'Steel'], half_to: ['Fire', 'Water', 'Rock', 'Dragon'], zero_to: [] },
  Water: { double_to: ['Fire', 'Ground', 'Rock'], half_to: ['Water', 'Grass', 'Dragon'], zero_to: [] },
  Electric: { double_to: ['Water', 'Flying'], half_to: ['Electric', 'Grass', 'Dragon'], zero_to: ['Ground'] },
  Grass: { double_to: ['Water', 'Ground', 'Rock'], half_to: ['Fire', 'Grass', 'Poison', 'Flying', 'Bug', 'Dragon', 'Steel'], zero_to: [] },
  Ice: { double_to: ['Grass', 'Ground', 'Flying', 'Dragon'], half_to: ['Fire', 'Water', 'Ice', 'Steel'], zero_to: [] },
  Fighting: { double_to: ['Normal', 'Ice', 'Rock', 'Dark', 'Steel'], half_to: ['Poison', 'Flying', 'Psychic', 'Bug', 'Fairy'], zero_to: ['Ghost'] },
  Poison: { double_to: ['Grass', 'Fairy'], half_to: ['Poison', 'Ground', 'Rock', 'Ghost'], zero_to: ['Steel'] },
  Ground: { double_to: ['Fire', 'Electric', 'Poison', 'Rock', 'Steel'], half_to: ['Grass', 'Bug'], zero_to: ['Flying'] },
  Flying: { double_to: ['Grass', 'Fighting', 'Bug'], half_to: ['Electric', 'Rock', 'Steel'], zero_to: [] },
  Psychic: { double_to: ['Fighting', 'Poison'], half_to: ['Psychic', 'Steel'], zero_to: ['Dark'] },
  Bug: { double_to: ['Grass', 'Psychic', 'Dark'], half_to: ['Fire', 'Fighting', 'Poison', 'Flying', 'Ghost', 'Steel', 'Fairy'], zero_to: [] },
  Rock: { double_to: ['Fire', 'Ice', 'Flying', 'Bug'], half_to: ['Fighting', 'Ground', 'Steel'], zero_to: [] },
  Ghost: { double_to: ['Psychic', 'Ghost'], half_to: ['Dark'], zero_to: ['Normal'] },
  Dragon: { double_to: ['Dragon'], half_to: ['Steel'], zero_to: ['Fairy'] },
  Dark: { double_to: ['Psychic', 'Ghost'], half_to: ['Fighting', 'Dark', 'Fairy'], zero_to: [] },
  Steel: { double_to: ['Ice', 'Rock', 'Fairy'], half_to: ['Fire', 'Water', 'Electric', 'Steel'], zero_to: [] },
  Fairy: { double_to: ['Fighting', 'Dragon', 'Dark'], half_to: ['Fire', 'Poison', 'Steel'], zero_to: [] }
};
