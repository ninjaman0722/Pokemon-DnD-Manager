// Derives the flat engine properties (critical_immunity, magic_guard, ...) that a custom
// ability's passive rules imply. Used by the Ability Forge before saving to Firestore.

const ALL_STATS = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];

/** Passive actions that just switch one property on: { actionId: propertyName }. */
const FLAG_ACTIONS: Record<string, string> = {
  magic_guard: 'magic_guard',
  survive_fatal_hit: 'sturdy_survival',
  sturdy_survival: 'sturdy_survival',
  critical_immunity: 'critical_immunity',
  wonder_guard_shield: 'wonder_guard_shield',
  shield_dust_effect: 'shield_dust_effect',
  shadow_tag_trap: 'shadow_tag_trap',
  suction_cups_anchored: 'suction_cups_anchored',
  damp_explosion_block: 'damp_explosion_block',
  suppress_weather: 'suppresses_weather',
  suppresses_weather: 'suppresses_weather',
  levitate_ground_immune: 'levitate_ground_immune',
  sandstorm_immune: 'sandstorm_immune',
  status_move_immunity: 'status_move_immunity',
  powder_immunity: 'powder_immunity',
  priority_immunity: 'priority_immunity',
  type_change_on_move_use: 'type_change_on_move_use',
  skip_every_other_turn: 'skip_every_other_turn',
  comatose_status_treatment: 'comatose_status_treatment',
  multi_hit_parental_bond: 'multi_hit_parental_bond',
  perish_body_contact_trigger: 'perish_body_contact_trigger',
  illusion_on_entry: 'illusion_on_entry',
  type_changes_with_terrain: 'type_changes_with_terrain',
  copy_ally_stat_stages: 'copy_ally_stat_stages',
  copy_ability_on_ally_faint: 'copy_ability_on_ally_faint',
  friend_guard_active: 'friend_guard_active',
  invert_stat_changes: 'invert_stat_changes',
  double_stat_changes: 'double_stat_changes',
  halve_burn_damage: 'halve_burn_damage',
  poison_heal: 'poison_heal',
  regenerator_heal: 'regenerator_heal',
  shed_skin_cure: 'shed_skin_cure',
  soundproof_immunity: 'soundproof_immunity',
  sweet_veil_active: 'sweet_veil_active',
  ignore_target_stat_stages: 'ignore_target_stat_stages',
  water_veil_active: 'water_veil_active',
  color_change_on_hit: 'color_change_on_hit',
  bulletproof_immunity: 'bulletproof_immunity',
  corrosion_active: 'corrosion_active',
  corrosion: 'corrosion_active',
  beads_of_ruin_active: 'beads_of_ruin_active',
  beads_of_ruin: 'beads_of_ruin_active',
  tablets_of_ruin_active: 'tablets_of_ruin_active',
  tablets_of_ruin: 'tablets_of_ruin_active',
  sword_of_ruin_active: 'sword_of_ruin_active',
  sword_of_ruin: 'sword_of_ruin_active',
  vessel_of_ruin_active: 'vessel_of_ruin_active',
  vessel_of_ruin: 'vessel_of_ruin_active',
  cheek_pouch_active: 'cheek_pouch_active',
  cheek_pouch: 'cheek_pouch_active',
  cud_chew_active: 'cud_chew_active',
  cud_chew: 'cud_chew_active',
  dancer_active: 'dancer_active',
  dancer: 'dancer_active',
  disguise_active: 'disguise_active',
  disguise: 'disguise_active',
  block_forced_switch: 'block_forced_switch',
  bypass_abilities: 'bypass_abilities',
  ignore_status_effect: 'ignore_status_effect',
  multiply_stat_stages: 'multiply_stat_stages',
  modify_status_damage: 'modify_status_damage',
  modify_stab_multiplier: 'modify_stab_multiplier',
  block_berry_consumption: 'block_berry_consumption',
  apply_aura: 'apply_aura',
  aura_break: 'aura_break',
  no_guard_active: 'no_guard_active',
  choice_lock: 'choice_lock_active',
  early_bird_active: 'early_bird_active',
  electromorphosis_active: 'electromorphosis_active',
  emergency_exit_active: 'emergency_exit_active',
  flower_gift_active: 'flower_gift_active',
  flower_veil_active: 'flower_veil_active',
  good_as_gold_active: 'good_as_gold_active',
  harvest_active: 'harvest_active',
  healer_active: 'healer_active',
  gale_wings_active: 'gale_wings_active',
  guard_dog_active: 'guard_dog_active',
  dry_skin_active: 'dry_skin_active',
  block_intimidate: 'block_intimidate',
};

/** `immunity` action: immunity_type (lowercase) -> property. */
const IMMUNITY_TYPES: Record<string, string> = {
  'critical hits': 'critical_immunity',
  'indirect/passive damage': 'magic_guard',
  'opponent status moves': 'status_move_immunity',
  'powder moves': 'powder_immunity',
  'ground moves': 'levitate_ground_immune',
  'sandstorm damage': 'sandstorm_immune',
  'explosions': 'damp_explosion_block',
  'intimidate': 'block_intimidate',
  'bulletproof': 'bulletproof_immunity',
};

/** `immunity` action with immunity_type "move attribute": attribute (lowercase) -> property. */
const IMMUNE_ATTRIBUTES: Record<string, string> = {
  'powder moves': 'powder_immunity',
  'explosions': 'damp_explosion_block',
  'bullet, ball, and bomb moves': 'bulletproof_immunity',
  'bullet/ball/bomb moves': 'bulletproof_immunity',
  'bulletproof': 'bulletproof_immunity',
  'bullet moves': 'bullet_move_immunity',
  'ball moves': 'ball_move_immunity',
  'bomb moves': 'bomb_move_immunity',
};

/** stat_aura with multiplier 0.75: normalised stat -> Ruin property. */
const RUIN_STATS: Record<string, string> = {
  specialdefense: 'beads_of_ruin_active',
  spdef: 'beads_of_ruin_active',
  defense: 'sword_of_ruin_active',
  attack: 'tablets_of_ruin_active',
  specialattack: 'vessel_of_ruin_active',
  spatk: 'vessel_of_ruin_active',
};

const pushUnique = (list: string[], value: string) => {
  if (!list.includes(value)) list.push(value);
};

const addStatDropImmunity = (props: any, stat: string) => {
  if (stat === 'all') props.stat_drop_immunity = [...ALL_STATS];
  else pushUnique(props.stat_drop_immunity, stat);
};

export function extractAbilityProperties(triggers: any[] | undefined): Record<string, any> {
  const props: Record<string, any> = {
    status_immunities: [] as string[],
    stat_drop_immunity: [] as string[],
    heal_on_type: [] as string[],
    power_up_on_type: {} as Record<string, string>,
  };

  for (const trigger of triggers || []) {
    if (trigger.event?.id !== 'passive') continue;
    if (trigger.conditions?.some((c: any) => c.id === 'check_turns_on_field')) {
      props.has_duration_condition = true;
    }

    for (const action of trigger.actions || []) {
      const params = action.parameters || {};
      const flag = FLAG_ACTIONS[action.id];
      if (flag) {
        props[flag] = true;
        continue;
      }

      switch (action.id) {
        case 'immunity': {
          const type = (params.immunity_type || '').toLowerCase();
          if (type === 'status conditions') {
            pushUnique(props.status_immunities, (params.status || 'all').toLowerCase());
          } else if (type === 'stat changes') {
            addStatDropImmunity(props, (params.stat || 'all').toLowerCase());
          } else if (IMMUNITY_TYPES[type]) {
            props[IMMUNITY_TYPES[type]] = true;
          } else if (type === 'move attribute' && IMMUNE_ATTRIBUTES[(params.attribute || '').toLowerCase()]) {
            props[IMMUNE_ATTRIBUTES[(params.attribute || '').toLowerCase()]] = true;
          } else if (type === 'move type' && (params.element_type || '').toLowerCase() === 'ground') {
            props.levitate_ground_immune = true;
          } else if (type === 'ability effects' && (params.ability_name || '').toLowerCase() === 'intimidate') {
            props.block_intimidate = true;
          }
          break;
        }
        case 'stat_aura': {
          props.stat_aura = true;
          const stat = (params.stat || '').toLowerCase().replace(/[^a-z]/g, '');
          const mult = params.multiplier !== undefined ? Number(params.multiplier) : 1.0;
          if (mult === 0.75 && RUIN_STATS[stat]) props[RUIN_STATS[stat]] = true;
          break;
        }
        case 'convert_move_type':
          if (params.from_type && params.to_type) {
            props.convert_move_type = { from_type: params.from_type, to_type: params.to_type };
          }
          break;
        case 'intimidate_boost':
          if (params.stat) props.intimidate_boost = params.stat;
          break;
        case 'block_status':
          if (params.status) pushUnique(props.status_immunities, params.status.toLowerCase());
          break;
        case 'ignore_stat_drops':
          if (params.stat) addStatDropImmunity(props, params.stat.toLowerCase());
          break;
        case 'absorb_damage':
          if (params.type) {
            if (params.effect === 'Heal 25%') pushUnique(props.heal_on_type, params.type);
            else props.power_up_on_type[params.type] = params.effect;
          }
          break;
        case 'contact_recoil': {
          const val = parseFloat(params.percent || params.amount);
          if (!isNaN(val)) props.contact_recoil_percent = val >= 1 ? val / 100 : val;
          break;
        }
        case 'multiply_stat': {
          const stat = params.stat?.toLowerCase();
          if (stat === 'accuracy' && params.multiplier) {
            props.accuracy_multiplier = parseFloat(params.multiplier);
          }
          if (stat === 'evasion' && params.multiplier) {
            const weather = trigger.conditions?.find((c: any) => c.id === 'check_weather')?.parameters?.weather_value;
            if (weather) {
              props.weather_evasion = { ...props.weather_evasion, [weather.toLowerCase()]: 1 / parseFloat(params.multiplier) };
            }
          }
          break;
        }
      }
    }
  }
  return props;
}

/** The ability document saved to Firestore: identity + triggers + every property the triggers imply (only set values). */
export function buildAbilityDocument(ability: { id: string; name: string; description: string; triggers: any[]; custom_logs?: Record<string, string> }) {
  const doc: Record<string, any> = {
    id: ability.id,
    name: ability.name,
    description: ability.description,
    triggers: ability.triggers || [],
  };
  for (const [k, v] of Object.entries(extractAbilityProperties(ability.triggers))) {
    if (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : v !== undefined && v !== false) {
      doc[k] = v;
    }
  }
  if (ability.custom_logs && Object.keys(ability.custom_logs).length > 0) {
    doc.custom_logs = ability.custom_logs;
  }
  return doc;
}
