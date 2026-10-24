import {
  Sun, CloudRain, Wind, Snowflake, Zap, Sparkles, Eye, ShieldAlert, AlertTriangle
} from 'lucide-react';
import { TypeEffectiveness, getTypeMultiplier } from '../engine/TypeDictionary';
import { isHomebrewId } from '../utils/slug';

export const STATIC_CONDITIONS = [
  { id: 'burn', name: 'Burn', abbr: 'BRN', color: 'var(--color-condition-burn)', isVolatile: false, cure: 'Medicine / Full Heal', catchModifier: -2, desc: 'Halves physical Attack damage. Deals 1/16th of maximum HP at the end of each combat round.' },
  { id: 'freeze', name: 'Freeze', abbr: 'FRZ', color: 'var(--color-condition-freeze)', isVolatile: false, cure: 'Fire move / Start of turn (20% check)', catchModifier: -4, desc: 'Target is completely incapacitated. 20% chance to thaw each round. Applying fire moves to the frozen Pokémon instantly cures it.' },
  { id: 'paralysis', name: 'Paralysis', abbr: 'PAR', color: 'var(--color-condition-paralysis)', isVolatile: false, cure: 'Cheri Berry / Paralyze Heal', catchModifier: -2, desc: 'Decreases Speed by 50%. 25% chance each turn to be "fully paralyzed" and lose the ability to move.' },
  { id: 'poison', name: 'Poison', abbr: 'PSN', color: 'var(--color-condition-poison)', isVolatile: false, cure: 'Pecha Berry / Antidote', catchModifier: -2, desc: 'Deals 1/8th of maximum HP at the end of each combat round.' },
  { id: 'toxic', name: 'Toxic Poison', abbr: 'TOX', color: 'var(--color-condition-toxic)', isVolatile: false, cure: 'Full Restore / Antidote', catchModifier: -3, desc: 'Deals escalating poison damage at the end of each round (1/16th max HP, then 2/16th, 3/16th...).' },
  { id: 'sleep', name: 'Sleep', abbr: 'SLP', color: 'var(--color-condition-sleep)', isVolatile: false, cure: 'Chesto Berry / Awakening', catchModifier: -5, desc: 'Target is completely incapacitated. Rolls a d3/d4 on sleep entry to determine duration. Cured upon wake up.' },
  { id: 'confusion', name: 'Confusion', abbr: 'CNF', color: 'var(--color-condition-confusion)', isVolatile: true, cure: 'Switch out / Persim Berry', catchModifier: 0, desc: 'At the start of its turn, 33% chance to hit self instead, dealing 40 BP physical neutral damage. Clears upon switching.' },
  { id: 'infatuation', name: 'Infatuation', abbr: 'INF', color: 'var(--color-condition-infatuation)', isVolatile: true, cure: 'Switch out / Mental Herb', catchModifier: 0, desc: '50% chance to fail to attack an opponent of the opposite gender. Clears upon switching.' },
  { id: 'flinch', name: 'Flinch', abbr: 'FLN', color: 'var(--color-condition-flinch)', isVolatile: true, cure: 'End of current round', catchModifier: 0, desc: 'Target cannot perform any actions this turn. Only occurs if the attacker acts before the target.' }
];

export const ENVIRONMENTS = [
  { id: 'clear', category: 'weather', name: 'Clear Sky', icon: Sun, color: 'from-highlight-400/20 to-ember-500/10', desc: 'No active battlefield modifications. Default conditions.' },
  { id: 'sunny', category: 'weather', name: 'Harsh Sunlight', icon: Sun, color: 'from-ember-500/30 to-alert-600/10', desc: 'Boosts Fire-type moves by 50%. Weakens Water-type moves by 50%. Solar Beam charges instantly. Synthesis heals 2/3 maximum HP. Prevents Freeze.' },
  { id: 'rain', category: 'weather', name: 'Heavy Rain', icon: CloudRain, color: 'from-ocean-500/30 to-dusk-600/10', desc: 'Boosts Water-type moves by 50%. Weakens Fire-type moves by 50%. Thunder and Hurricane never miss.' },
  { id: 'sandstorm', category: 'weather', name: 'Sandstorm', icon: Wind, color: 'from-star-600/30 to-highlight-700/10', desc: 'Deals 1/16th max HP damage at the end of each round to non-Rock/Ground/Steel Pokémon. Boosts Special Defense of Rock Pokémon by 50%. Shore Up heals 2/3 HP.' },
  { id: 'snow', category: 'weather', name: 'Snow / Hail', icon: Snowflake, color: 'from-mist-300/30 to-ocean-400/10', desc: 'Boosts Defense of Ice-type Pokémon by 50%. Blizzard never misses. Allows the activation of Aurora Veil.' },
  { id: 'fog', category: 'weather', name: 'Thick Fog', icon: Wind, color: 'from-steel-500/30 to-ash-600/10', desc: 'Reduces accuracy of all Pokémon moves.' },

  { id: 'electric-terrain', category: 'terrain', name: 'Electric Terrain', icon: Zap, color: 'from-star-400/30 to-star-600/10', desc: 'Boosts Electric moves by 30% for ground-bound Pokémon. Prevents ground-bound Pokémon from falling asleep. Rest fails. Triggers Quark Drive.' },
  { id: 'grassy-terrain', category: 'terrain', name: 'Grassy Terrain', icon: Sparkles, color: 'from-leaf-500/30 to-jade-600/10', desc: 'Boosts Grass moves by 30% for ground-bound Pokémon. Ground-bound Pokémon heal 1/16th max HP at the end of each round. Halves Earthquake/Magnmagnitude damage.' },
  { id: 'misty-terrain', category: 'terrain', name: 'Misty Terrain', icon: Wind, color: 'from-blossom-400/30 to-arcane-500/10', desc: 'Halves Dragon-type damage. Ground-bound Pokémon are immune to status conditions and confusion.' },
  { id: 'psychic-terrain', category: 'terrain', name: 'Psychic Terrain', icon: Eye, color: 'from-arcane-500/30 to-blossom-500/10', desc: 'Boosts Psychic moves by 30% for ground-bound Pokémon. Ground-bound Pokémon become immune to priority moves (e.g. Quick Attack). Boosts Expanding Force.' },

  { id: 'stealth-rock', category: 'hazard', name: 'Stealth Rock', icon: ShieldAlert, color: 'from-rock-500/30 to-rock-700/10', desc: 'Deals entry damage to switching-in Pokémon based on their weakness to the Rock type. Ranges from 3.125% to 50% max HP.' },
  { id: 'spikes', category: 'hazard', name: 'Spikes', icon: AlertTriangle, color: 'from-alert-500/30 to-alert-700/10', desc: 'Deals fixed entry damage to ground-bound Pokémon (1 layer: 12.5%, 2 layers: 16.6%, 3 layers: 25% max HP).' },
  { id: 'toxic-spikes', category: 'hazard', name: 'Toxic Spikes', icon: Zap, color: 'from-arcane-500/30 to-arcane-700/10', desc: 'Poisons ground-bound Pokémon upon entering. 1 layer causes normal Poison; 2 layers cause Badly Poisoned (Toxic).' },
  { id: 'sticky-web', category: 'hazard', name: 'Sticky Web', icon: Wind, color: 'from-highlight-500/30 to-highlight-700/10', desc: 'Decreases the Speed of all entering ground-bound Pokémon by 1 stage.' }
];

// Every type the engine knows (official plus any synced custom types), TitleCased for display.
// A homebrew type keeps its 'hb-…' id (show it with displayName).
export const getTypeList = () => Object.keys(TypeEffectiveness).map(t => (isHomebrewId(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)));

// What one attacking type does to each single defending type, read from the engine's type chart.
export const getMatchups = (attackType: string) => {
  const matchups = { double_to: [] as string[], half_to: [] as string[], zero_to: [] as string[] };
  for (const defender of getTypeList()) {
    const mult = getTypeMultiplier(attackType, [defender]);
    if (mult === 2) matchups.double_to.push(defender);
    else if (mult === 0.5) matchups.half_to.push(defender);
    else if (mult === 0) matchups.zero_to.push(defender);
  }
  return matchups;
};
