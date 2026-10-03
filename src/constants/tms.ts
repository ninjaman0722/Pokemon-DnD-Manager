export const TM_DICTIONARY = Array.from(new Set([
  "mega-punch", "razor-wind", "swords-dance", "whirlwind", "mega-kick", "toxic", "horn-drill", "body-slam",
  "take-down", "double-edge", "bubble-beam", "water-gun", "ice-beam", "blizzard", "hyper-beam", "pay-day",
  "submission", "seismic-toss", "dragon-rage", "solar-beam", "thunderbolt", "thunder", "earthquake", "fissure",
  "dig", "psychic", "teleport", "mimic", "double-team", "bide", "metronome", "self-destruct", "egg-bomb",
  "fire-blast", "swift", "skull-bash", "soft-boiled", "dream-eater", "sky-attack", "rest", "thunder-wave",
  "psywave", "explosion", "rock-slide", "tri-attack", "substitute", "dynamic-punch", "headbutt", "curse",
  "rollout", "roar", "zap-cannon", "sweet-scent", "snore", "sludge-bomb", "icy-wind", "protect", "rain-dance",
  "giga-drain", "endure", "frustration", "iron-tail", "dragon-breath", "return", "shadow-ball", "mud-slap",
  "ice-punch", "swagger", "sleep-talk", "sandstorm", "defense-curl", "thunder-punch", "fire-punch", "fury-cutter",
  "nightmare", "focus-punch", "water-pulse", "calm-mind", "hail", "bulk-up", "bullet-seed", "hidden-power",
  "sunny-day", "taunt", "light-screen", "safeguard", "brick-break", "reflect", "shock-wave", "flamethrower",
  "rock-tomb", "aerial-ace", "torment", "facade", "secret-power", "attract", "thief", "steel-wing", "skill-swap",
  "snatch", "overheat", "roost", "focus-blast", "energy-ball", "false-swipe", "brine", "fling", "charge-beam",
  "dragon-pulse", "drain-punch", "will-o-wisp", "silver-wind", "embargo", "payback", "recycle", "giga-impact",
  "rock-polish", "flash", "stone-edge", "avalanche", "gyro-ball", "stealth-rock", "psych-up", "captivate",
  "dark-pulse", "x-scissor", "natural-gift", "poison-jab", "grass-knot", "pluck", "u-turn", "flash-cannon",
  "trick-room", "psyshock", "venoshock", "sludge-wave", "smack-down", "flame-charge", "low-sweep", "round",
  "echoed-voice", "scald", "quash", "acrobatics", "retaliate", "volt-switch", "struggle-bug", "bulldoze",
  "frost-breath", "dragon-tail", "work-up", "wild-charge", "snarl", "hone-claws", "sky-drop", "incinerate",
  "infestation", "nature-power", "power-up-punch", "dazzling-gleam", "confide"
]));

export const isTM = (moveName: string) => TM_DICTIONARY.includes(moveName);
