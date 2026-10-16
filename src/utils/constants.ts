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

// The 18 official types (each has a --color-type-* variable in index.css). Type pills are the TypeBadge atom,
// which computes a readable text colour; use this map only to ask "is this an official type?".
export const TYPE_COLORS: Record<string, string> = {
  normal: 'bg-type-normal',
  fire: 'bg-type-fire',
  water: 'bg-type-water',
  grass: 'bg-type-grass',
  electric: 'bg-type-electric',
  ice: 'bg-type-ice',
  fighting: 'bg-type-fighting',
  poison: 'bg-type-poison',
  ground: 'bg-type-ground',
  flying: 'bg-type-flying',
  psychic: 'bg-type-psychic',
  bug: 'bg-type-bug',
  rock: 'bg-type-rock',
  ghost: 'bg-type-ghost',
  dragon: 'bg-type-dragon',
  dark: 'bg-type-dark',
  steel: 'bg-type-steel',
  fairy: 'bg-type-fairy',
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
