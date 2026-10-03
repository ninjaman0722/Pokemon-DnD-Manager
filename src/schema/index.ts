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

export const SlotDesignSchema = z.object({
  color: z.string(),
  texture: z.string(),
  style: z.string(),
  badge: z.string().optional(),
});

export const WallpaperDesignSchema = z.object({
  color: z.string(),
  texture: z.string(),
  style: z.string(),
  slots: z.record(z.string(), SlotDesignSchema).optional(),
});

export const PCBoxSchema = z.object({
  boxID: z.string(),
  boxName: z.string(),
  pokemon: z.array(z.string().nullable()).max(30),
  wallpaper: WallpaperDesignSchema.optional(),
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
  })).optional(),
  spawnRarities: z.record(z.string(), z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])).optional(),
  biomeOverrides: z.record(z.string(), z.array(z.string())).optional(),
  itemEconomics: z.record(z.string(), z.object({ cost: z.number(), availability: z.enum(['purchasable', 'loot-only', 'unobtainable']) })).optional(),
  moveRestraints: z.record(z.string(), z.object({ restricted: z.boolean(), specialTraining: z.boolean() })).optional()
});

export type BaseStats = z.infer<typeof BaseStatsSchema>;
export type StatusCondition = z.infer<typeof StatusConditionSchema>;
export type PokemonInstance = z.infer<typeof PokemonInstanceSchema>;
export type InventoryItem = z.infer<typeof InventoryItemSchema>;
export type PCBox = z.infer<typeof PCBoxSchema>;
export type SlotDesign = z.infer<typeof SlotDesignSchema>;
export type WallpaperDesign = z.infer<typeof WallpaperDesignSchema>;
export type Trainer = z.infer<typeof TrainerSchema>;
export type Campaign = z.infer<typeof CampaignSchema>;

export const MoveDataSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  category: z.enum(['physical', 'special', 'status']),
  power: z.number().nullable(),
  base_power: z.number().nullable().optional(),
  accuracy: z.number().nullable(),
  pp: z.number(),
  priority: z.number(),
  effect_text: z.string(),
  description: z.string().optional(),
  target: z.string().optional(),
  tabletop_mechanics: z.object({
    range_type: z.string(),
    range_distance: z.number(),
    is_aoe: z.boolean(),
    aoe_shape: z.string(),
    aoe_size: z.number()
  }).optional(),
  triggers: z.array(z.any()).optional()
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
  triggers: z.array(z.any()).default([])
});

export type ItemData = z.infer<typeof ItemDataSchema>;

export const CustomAbilitySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  triggers: z.array(z.any()).default([]),
  // Dynamic properties for engine support
  status_immunities: z.array(z.string()).optional(),
  suppresses_weather: z.boolean().optional(),
  accuracy_multiplier: z.number().optional(),
  weather_evasion: z.record(z.string(), z.number()).optional(),
  critical_immunity: z.boolean().optional(),
  heal_on_type: z.array(z.string()).optional(),
  power_up_on_type: z.record(z.string(), z.string()).optional(),
  wonder_guard_shield: z.boolean().optional(),
  sturdy_survival: z.boolean().optional(),
  contact_recoil_percent: z.number().optional(),
  shield_dust_effect: z.boolean().optional(),
  stat_drop_immunity: z.union([z.boolean(), z.array(z.string())]).optional(),
  intimidate_boost: z.string().optional(),
  block_intimidate: z.boolean().optional(),
  shadow_tag_trap: z.boolean().optional(),
  suction_cups_anchored: z.boolean().optional(),
  damp_explosion_block: z.boolean().optional(),
  levitate_ground_immune: z.boolean().optional(),
  sandstorm_immune: z.boolean().optional(),
  magic_guard: z.boolean().optional(),
  status_move_immunity: z.boolean().optional(),
  powder_immunity: z.boolean().optional(),
  priority_immunity: z.boolean().optional(),
  type_change_on_move_use: z.boolean().optional(),
  skip_every_other_turn: z.boolean().optional(),
  comatose_status_treatment: z.boolean().optional(),
  multi_hit_parental_bond: z.boolean().optional(),
  perish_body_contact_trigger: z.boolean().optional(),
  illusion_on_entry: z.boolean().optional(),
  type_changes_with_terrain: z.boolean().optional(),
  copy_ally_stat_stages: z.boolean().optional(),
  copy_ability_on_ally_faint: z.boolean().optional(),
  friend_guard_active: z.boolean().optional(),
  invert_stat_changes: z.boolean().optional(),
  double_stat_changes: z.boolean().optional(),
  halve_burn_damage: z.boolean().optional(),
  poison_heal: z.boolean().optional(),
  regenerator_heal: z.boolean().optional(),
  shed_skin_cure: z.boolean().optional(),
  soundproof_immunity: z.boolean().optional(),
  sweet_veil_active: z.boolean().optional(),
  ignore_target_stat_stages: z.boolean().optional(),
  water_veil_active: z.boolean().optional(),
  color_change_on_hit: z.boolean().optional(),
  bulletproof_immunity: z.boolean().optional(),
  bullet_move_immunity: z.boolean().optional(),
  ball_move_immunity: z.boolean().optional(),
  bomb_move_immunity: z.boolean().optional(),
  corrosion_active: z.boolean().optional(),
  beads_of_ruin_active: z.boolean().optional(),
  tablets_of_ruin_active: z.boolean().optional(),
  sword_of_ruin_active: z.boolean().optional(),
  vessel_of_ruin_active: z.boolean().optional(),
  cheek_pouch_active: z.boolean().optional(),
  cud_chew_active: z.boolean().optional(),
  dancer_active: z.boolean().optional(),
  disguise_active: z.boolean().optional(),
  block_forced_switch: z.boolean().optional(),
  bypass_abilities: z.boolean().optional(),
  ignore_status_effect: z.boolean().optional(),
  multiply_stat_stages: z.boolean().optional(),
  modify_status_damage: z.boolean().optional(),
  modify_stab_multiplier: z.boolean().optional(),
  block_berry_consumption: z.boolean().optional(),
  apply_aura: z.boolean().optional(),
  aura_break: z.boolean().optional(),
  no_guard_active: z.boolean().optional(),
  stat_aura: z.boolean().optional(),
  has_duration_condition: z.boolean().optional(),
  choice_lock_active: z.boolean().optional(),
  early_bird_active: z.boolean().optional(),
  electromorphosis_active: z.boolean().optional(),
  emergency_exit_active: z.boolean().optional(),
  flower_gift_active: z.boolean().optional(),
  flower_veil_active: z.boolean().optional(),
  good_as_gold_active: z.boolean().optional(),
  harvest_active: z.boolean().optional(),
  healer_active: z.boolean().optional(),
  gale_wings_active: z.boolean().optional(),
  guard_dog_active: z.boolean().optional(),
  dry_skin_active: z.boolean().optional(),
  convert_move_type: z.object({ from_type: z.string(), to_type: z.string() }).optional(),
  custom_logs: z.record(z.string(), z.string()).optional()
});

export type CustomAbility = z.infer<typeof CustomAbilitySchema>;