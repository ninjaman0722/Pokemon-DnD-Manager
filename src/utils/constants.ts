export const NATURE_MODIFIERS: Record<string, { up: string, down: string }> = {
  Hardy: { up: 'none', down: 'none' },
  Lonely: { up: 'attack', down: 'defense' },
  Brave: { up: 'attack', down: 'speed' },
  Adamant: { up: 'attack', down: 'special-attack' },
  Naughty: { up: 'attack', down: 'special-defense' },
  Bold: { up: 'defense', down: 'attack' },
  Docile: { up: 'none', down: 'none' },
  Relaxed: { up: 'defense', down: 'speed' },
  Impish: { up: 'defense', down: 'special-attack' },
  Lax: { up: 'defense', down: 'special-defense' },
  Timid: { up: 'speed', down: 'attack' },
  Hasty: { up: 'speed', down: 'defense' },
  Serious: { up: 'none', down: 'none' },
  Jolly: { up: 'speed', down: 'special-attack' },
  Naive: { up: 'speed', down: 'special-defense' },
  Modest: { up: 'special-attack', down: 'attack' },
  Mild: { up: 'special-attack', down: 'defense' },
  Quiet: { up: 'special-attack', down: 'speed' },
  Bashful: { up: 'none', down: 'none' },
  Rash: { up: 'special-attack', down: 'special-defense' },
  Calm: { up: 'special-defense', down: 'attack' },
  Gentle: { up: 'special-defense', down: 'defense' },
  Sassy: { up: 'special-defense', down: 'speed' },
  Careful: { up: 'special-defense', down: 'special-attack' },
  Quirky: { up: 'none', down: 'none' }
};

export const TYPE_COLORS: Record<string, string> = {
  normal: '!bg-type-normal !text-white !border-type-normal/30 shadow-sm shadow-type-normal/25',
  fire: '!bg-type-fire !text-white !border-type-fire/30 shadow-sm shadow-type-fire/25',
  water: '!bg-type-water !text-white !border-type-water/30 shadow-sm shadow-type-water/25',
  grass: '!bg-type-grass !text-white !border-type-grass/30 shadow-sm shadow-type-grass/25',
  electric: '!bg-type-electric !text-white !border-type-electric/30 shadow-sm shadow-type-electric/25',
  ice: '!bg-type-ice !text-white !border-type-ice/30 shadow-sm shadow-type-ice/25',
  fighting: '!bg-type-fighting !text-white !border-type-fighting/30 shadow-sm shadow-type-fighting/25',
  poison: '!bg-type-poison !text-white !border-type-poison/30 shadow-sm shadow-type-poison/25',
  ground: '!bg-type-ground !text-white !border-type-ground/30 shadow-sm shadow-type-ground/25',
  flying: '!bg-type-flying !text-white !border-type-flying/30 shadow-sm shadow-type-flying/25',
  psychic: '!bg-type-psychic !text-white !border-type-psychic/30 shadow-sm shadow-type-psychic/25',
  bug: '!bg-type-bug !text-white !border-type-bug/30 shadow-sm shadow-type-bug/25',
  rock: '!bg-type-rock !text-white !border-type-rock/30 shadow-sm shadow-type-rock/25',
  ghost: '!bg-type-ghost !text-white !border-type-ghost/30 shadow-sm shadow-type-ghost/25',
  dragon: '!bg-type-dragon !text-white !border-type-dragon/30 shadow-sm shadow-type-dragon/25',
  dark: '!bg-type-dark !text-white !border-type-dark/30 shadow-sm shadow-type-dark/25',
  steel: '!bg-type-steel !text-white !border-type-steel/30 shadow-sm shadow-type-steel/25',
  fairy: '!bg-type-fairy !text-white !border-type-fairy/30 shadow-sm shadow-type-fairy/25',
};

// CSS colour for a type, from the --color-type-* variables in index.css. Pass a percentage for a
// translucent tint. Only the 18 official types have a variable; check TYPE_COLORS[type] first.
export const typeColor = (type: string, percent = 100) => {
  const color = `var(--color-type-${type.toLowerCase()})`;
  return percent === 100 ? color : `color-mix(in srgb, ${color} ${percent}%, transparent)`;
};

export const STATUS_COLORS: Record<string, string> = {
  fainted: '!bg-status-fnt !text-white !border-status-fnt/50',
  paralysis: '!bg-status-prz !text-white !border-status-prz/50',
  asleep: '!bg-status-slp !text-white !border-status-slp/50',
  frozen: '!bg-status-frz !text-white !border-status-frz/50',
  burned: '!bg-status-brn !text-white !border-status-brn/50',
  poisoned: '!bg-status-psn !text-white !border-status-psn/50',
  toxic: '!bg-status-tox !text-white !border-status-tox/50',
};
