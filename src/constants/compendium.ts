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
  Normal: 'var(--color-type-normal)', Fire: 'var(--color-type-fire)', Water: 'var(--color-type-water)', Electric: 'var(--color-type-electric)', Grass: 'var(--color-type-grass)', Ice: 'var(--type-ice)',
  Fighting: 'var(--color-type-fighting)', Poison: 'var(--color-type-poison)', Ground: 'var(--color-type-ground)', Flying: 'var(--color-type-flying)', Psychic: 'var(--color-type-psychic)', Bug: 'var(--color-type-bug)',
  Rock: 'var(--color-type-rock)', Ghost: 'var(--color-type-ghost)', Dragon: 'var(--color-type-dragon)', Dark: 'var(--color-type-dark)', Steel: 'var(--color-type-steel)', Fairy: 'var(--color-type-fairy)'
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

export const TYPE_BG_GRADIENTS: Record<string, string> = {
  grass: 'from-[#a3be8c] to-[#2e3440]', fire: 'from-[#bf616a] to-[#2e3440]',
  water: 'from-[#5e81ac] to-[#2e3440]', electric: 'from-[#ebcb8b] to-[#2e3440]',
  ground: 'from-[#d08770] to-[#2e3440]', fighting: 'from-[#bf616a] to-[#2e3440]',
  psychic: 'from-[#b48ead] to-[#2e3440]', dark: 'from-[#2e3440] to-[#3b4252]',
  ghost: 'from-[#3b4252] to-[#b48ead]', normal: 'from-[#4c566a] to-[#2e3440]',
  poison: 'from-[#b48ead] to-[#2e3440]', bug: 'from-[#a3be8c] to-[#4c566a]',
  ice: 'from-[#8fbcbb] to-[#2e3440]', rock: 'from-[#d8dee9] to-[#3b4252]',
  dragon: 'from-[#5e81ac] to-[#3b4252]', steel: 'from-[#4c566a] to-[#2e3440]',
  fairy: 'from-[#b48ead] to-[#3b4252]', flying: 'from-[#81a1c1] to-[#2e3440]'
};

export const TYPE_BADGE_STYLES: Record<string, string> = {
  normal: 'bg-[#4c566a] text-[#eceff4]', fire: 'bg-[#bf616a] text-[#eceff4]',
  water: 'bg-[#5e81ac] text-[#eceff4]', electric: 'bg-[#ebcb8b] text-[#2e3440]',
  grass: 'bg-[#a3be8c] text-[#2e3440]', ice: 'bg-[#8fbcbb] text-[#2e3440]',
  fighting: 'bg-[#bf616a] border border-[#2e3440] text-[#eceff4]', poison: 'bg-[#b48ead] text-[#2e3440]',
  ground: 'bg-[#d08770] text-[#2e3440]', flying: 'bg-[#81a1c1] text-[#2e3440]',
  psychic: 'bg-[#b48ead] text-[#eceff4]', bug: 'bg-[#a3be8c] border border-[#2e3440] text-[#2e3440]',
  rock: 'bg-[#d8dee9] text-[#2e3440]', ghost: 'bg-[#3b4252] border border-[#b48ead] text-[#eceff4]',
  dragon: 'bg-[#5e81ac] border border-[#81a1c1] text-[#eceff4]', dark: 'bg-[#2e3440] border border-[#4c566a] text-[#eceff4]',
  steel: 'bg-[#4c566a] text-[#eceff4]', fairy: 'bg-[#b48ead] border border-[#eceff4] text-[#2e3440]',
};
