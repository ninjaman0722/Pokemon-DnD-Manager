import { z } from 'zod';

export const BaseStatsSchema = z.object({
  hp: z.number().min(1),
  attack: z.number().min(1),
  defense: z.number().min(1),
  "special-attack": z.number().min(1),
  "special-defense": z.number().min(1),
  speed: z.number().min(1),
});

export const StatusConditionSchema = z.object({
  type: z.enum(['None', 'Burned', 'Paralyzed', 'Poisoned', 'Badly Poisoned', 'Asleep', 'Frozen', 'Confused']),
  turns_active: z.number().default(0),
});

export const AbilitySchema = z.object({
  name: z.string(),
  is_hidden: z.boolean()
});

export const PokemonInstanceSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  campaign_id: z.string(),
  nickname: z.string().optional(),
  species_id: z.string(),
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
  pokeball: z.string().optional(),
  friendship: z.number().optional(),
  original_trainer: z.string().optional(),
  height: z.number().optional(),
  weight: z.number().optional(),
});

export const TrainerCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  order: z.number(),
  campaign_id: z.string(),
});

export type TrainerCategory = z.infer<typeof TrainerCategorySchema>;

export const InventoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().min(0),
  category: z.string(),
  sprite_url: z.string(),
  effect_text: z.string(),
});

export const PCBoxSchema = z.object({
  boxID: z.string(),
  boxName: z.string(),
  pokemon: z.array(z.string().nullable()).max(30),
});

export const TrainerSchema = z.object({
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
});

export const CampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  dm_id: z.string(),
  player_ids: z.array(z.string()),
  permissions: z.object({
    canOrganizeBox: z.boolean().default(true)
  }).default({ canOrganizeBox: true }),
  blacklist: z.record(z.string(), z.object({
    teamBlocked: z.boolean().default(false),
    wildBlocked: z.boolean().default(false)
  })).optional()
});

export type BaseStats = z.infer<typeof BaseStatsSchema>;
export type StatusCondition = z.infer<typeof StatusConditionSchema>;
export type PokemonInstance = z.infer<typeof PokemonInstanceSchema>;
export type InventoryItem = z.infer<typeof InventoryItemSchema>;
export type PCBox = z.infer<typeof PCBoxSchema>;
export type Trainer = z.infer<typeof TrainerSchema>;
export type Campaign = z.infer<typeof CampaignSchema>;

export const MoveDataSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  category: z.enum(['physical', 'special', 'status']),
  power: z.number().nullable(),
  accuracy: z.number().nullable(),
  pp: z.number(),
  priority: z.number(),
  effect_text: z.string(),
  target: z.string().optional()
});

export type MoveData = z.infer<typeof MoveDataSchema>;

export const ItemDataSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  sprite_url: z.string(),
  effect_text: z.string(),
  modifiers: z.object({
    stat_target: z.string(),
    multiplier: z.number()
  }).optional(),
  triggers: z.array(z.any()).optional()
});

export type ItemData = z.infer<typeof ItemDataSchema>;