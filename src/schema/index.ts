import { z } from 'zod';

const BaseStatsSchema = z.object({
  hp: z.number().min(1),
  attack: z.number().min(1),
  defense: z.number().min(1),
  "special-attack": z.number().min(1),
  "special-defense": z.number().min(1),
  speed: z.number().min(1),
});

const StatusConditionSchema = z.object({
  type: z.enum(['None', 'Burned', 'Paralyzed', 'Poisoned', 'Badly Poisoned', 'Asleep', 'Frozen', 'Confused']),
  turns_active: z.number().default(0),
});

const AbilitySchema = z.object({
  name: z.string(),
  is_hidden: z.boolean(),
  /** PokéAPI's ability slot: 1, 2, or 3 (hidden). Evolution keeps it (EvolutionWizardModal sameAbilitySlot). */
  slot: z.number().optional()
});

const PokemonInstanceSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  campaign_id: z.string(),
  nickname: z.string().optional(),
  /** The species id: the PokéAPI slug ('raichu-alola') for official species, `hb-…` for homebrew. Never a dex number. */
  species_id: z.string(),
  /** The National Dex number, a label only (Pokédex #). */
  dex_number: z.number().nullable().optional(),
  /** A homebrew form's base species id (official forms get theirs from PokéAPI: officialBaseOf). */
  base_species_id: z.string().nullable().optional(),
  name: z.string(),
  sprite_url: z.string().url(),
  sprites: z.object({
    front_default: z.string().optional(),
    front_shiny: z.string().optional(),
    front_female: z.string().optional(),
    front_shiny_female: z.string().optional(),
  }).optional(),
  level: z.number().min(1).max(100),
  types: z.array(z.string()),
  base_stats: BaseStatsSchema,
  current_hp: z.number().min(0),
  max_hp: z.number().min(1),
  status_conditions: z.array(StatusConditionSchema).default([]),
  stat_stages: z.record(z.string(), z.number().min(-6).max(6)).default({}),
  available_abilities: z.array(AbilitySchema).default([]),
  ability_id: z.string(),
  held_item_id: z.string().nullable(),
  moveset: z.array(z.string().nullable()).max(4),
  learned_moves: z.array(z.string()),
  used_items: z.array(z.string()),
  gender: z.enum(['Male', 'Female', 'Genderless']).optional(),
  is_shiny: z.boolean().default(false),
  nature: z.string().optional(),
  /** A mint's nature (Gen 8+): stats use it, while `nature` stays the Pokémon's own (Bulbapedia "Mint"). */
  stat_nature: z.string().nullable().optional(),
  /** PP Ups used per move id (0-3; PP Max = 3): max PP = base + base/5 each (utils/ppUps.ts). */
  pp_ups: z.record(z.string(), z.number()).optional(),
  pokeball: z.string().optional(),
  friendship: z.number().optional(),
  original_trainer: z.string().optional(),
  height: z.number().optional(),
  weight: z.number().optional(),
  /** A homebrew species' own special transformations (engine/transformations.ts Transformation), copied from its species */
  transformations: z.array(z.object({
    kind: z.enum(['mega', 'primal', 'signature', 'item']),
    label: z.string(),
    species: z.string().optional(),
    item: z.string().optional(),
    move: z.string().optional(),
    into: z.string(),
    moves: z.record(z.string(), z.string()).optional(),
  })).nullable().optional(),
  /** A homebrew species that can still evolve (PS species.nfe: Eviolite), set from its species' evolutions */
  nfe: z.boolean().optional(),
  /** Species tags (PS pokedex tags such as ultrabeast, or a homebrew species' own): check_species_tag */
  tags: z.array(z.string()).optional(),
  /** Experience points (XP levelling mode; the level follows its growth rate: utils/experience.ts). */
  experience: z.number().min(0).optional(),
  /** The species' PokéAPI growth rate (pokemon-species.growth_rate), stored with the first experience. */
  growth_rate: z.string().optional(),
  /** A level gain waiting for the level-up dialog (utils/levelUp.ts levelUpWrite / resolveLevelUp). */
  pending_level_up: z.object({ from: z.number(), to: z.number(), moves: z.array(z.string()) }).nullable().optional(),
  /** Engine-set state for the current battle only (engine/battleSetup.ts battleStateOf); cleared at battle launch. */
  battle_state: z.record(z.string(), z.any()).nullable().optional(),
});

const TrainerCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  order: z.number(),
  campaign_id: z.string(),
});

export type TrainerCategory = z.infer<typeof TrainerCategorySchema>;

const InventoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().min(0),
  category: z.string(),
  sprite_url: z.string(),
  effect_text: z.string(),
});

const SlotDesignSchema = z.object({
  color: z.string(),
  texture: z.string(),
  style: z.string(),
  badge: z.string().optional(),
});

const WallpaperDesignSchema = z.object({
  color: z.string(),
  texture: z.string(),
  style: z.string(),
  slots: z.record(z.string(), SlotDesignSchema).optional(),
});

const PCBoxSchema = z.object({
  boxID: z.string(),
  boxName: z.string(),
  pokemon: z.array(z.string().nullable()).max(30),
  wallpaper: WallpaperDesignSchema.optional(),
});

/** Trainer ability scores (utils/abilityScores.ts); a missing field reads as 10. */
const AbilityScoresSchema = z.object({
  str: z.number().int().default(10),
  dex: z.number().int().default(10),
  con: z.number().int().default(10),
  int: z.number().int().default(10),
  wis: z.number().int().default(10),
  cha: z.number().int().default(10),
});

const TrainerSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  role: z.string(),
  categoryId: z.string(),
  campaign_id: z.string(),
  user_id: z.string().optional(),
  is_dm: z.boolean().default(false),
  money: z.number().min(0),
  inventory: z.record(z.string(), InventoryItemSchema).default({}),
  active_party: z.array(z.string().nullable()).max(6),
  pc_boxes: z.array(PCBoxSchema).default([]),
  active_perks: z.array(z.string()).default([]),
  /** Homebrew ids this trainer's player has seen in battle (utils/discovery.ts; DM-written) */
  discovered: z.record(z.string(), z.boolean()).optional(),
  /** Str/Dex/Con/Int/Wis/Cha; players write it only while the campaign allows (firestore.rules) */
  ability_scores: AbilityScoresSchema.optional(),
  /** NPC only: the team keeps its damage after a battle instead of healing (TARGET Decision 15; engine/battleSetup battleEndUpdates) */
  keep_damage_after_battle: z.boolean().optional(),
});

const CampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  dm_id: z.string(),
  player_ids: z.array(z.string()),
  permissions: z.object({
    canOrganizeBox: z.boolean().default(true)
  }).default({ canOrganizeBox: true }),
  /** How players create ability scores (utils/abilityScores.ts); firestore.rules checks player writes against it */
  ability_score_method: z.enum(['standard_array', 'point_buy', 'manual']).default('manual'),
  /** false = only the DM edits trainers' ability scores (enforced in firestore.rules) */
  players_edit_ability_scores: z.boolean().default(true),
  /** Bans per kind (`blacklist.<kind>.<id>`, utils/policy.ts; campaign data_version 5) */
  blacklist: z.record(z.string(), z.record(z.string(), z.object({
    teamBlocked: z.boolean().default(false),
    wildBlocked: z.boolean().default(false)
  }))).optional(),
  spawnRarities: z.record(z.string(), z.enum(['common', 'uncommon', 'rare', 'very_rare', 'epic', 'legendary'])).optional(),
  /** Encounter table weight per rarity tier (utils/encounters.ts rarityWeightsOf; default 40/20/8/3/1) */
  encounter_rarity_weights: z.record(z.string(), z.number()).optional(),
  biomeOverrides: z.record(z.string(), z.array(z.string())).optional(),
  itemEconomics: z.record(z.string(), z.object({ cost: z.number(), availability: z.enum(['purchasable', 'loot-only', 'unobtainable']) })).optional(),
  moveRestraints: z.record(z.string(), z.object({ restricted: z.boolean(), specialTraining: z.boolean() })).optional(),
  /** Per homebrew entry: 'listed' (players always see it) or 'hidden' (never); none = once discovered (utils/discovery.ts) */
  homebrew_visibility: z.record(z.string(), z.enum(['listed', 'hidden'])).optional(),
  /** Levelling (utils/levelling.ts levellingOf; TARGET Decisions 10, 20): milestone (default), party_level or xp */
  levelling_mode: z.enum(['xp', 'milestone', 'party_level']).optional(),
  /** The shared party level in party_level mode */
  party_level: z.number().min(1).max(100).optional(),
  /** XP mode: Gen VI+ Exp. Share (non-participants get half) */
  exp_share: z.boolean().optional()
});

export type BaseStats = z.infer<typeof BaseStatsSchema>;
export type StatusCondition = z.infer<typeof StatusConditionSchema>;
export type PokemonInstance = z.infer<typeof PokemonInstanceSchema>;
export type InventoryItem = z.infer<typeof InventoryItemSchema>;
export type PCBox = z.infer<typeof PCBoxSchema>;
export type WallpaperDesign = z.infer<typeof WallpaperDesignSchema>;
export type Trainer = z.infer<typeof TrainerSchema>;
export type Campaign = z.infer<typeof CampaignSchema>;
export type TrainerAbilityScores = z.infer<typeof AbilityScoresSchema>;

export const CustomAbilitySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  triggers: z.array(z.any()).default([]),
  // Engine properties come from the triggers' passive rules; flags saved by older versions are dropped on parse
  custom_logs: z.record(z.string(), z.string()).optional()
});