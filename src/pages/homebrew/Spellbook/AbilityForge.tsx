import { useState, useEffect } from 'react';
import { Search, Save, Copy, Zap, ShieldAlert, Trash2, Plus, HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { saveCustom, getCustomList, deleteCustom } from '../../../firebase/db';
import { AbilityMechanics } from '../../../engine/data/abilities';
import { CustomAbilitySchema } from '../../../schema';

export default function AbilityForge({ campaignId }: { campaignId: string }) {
  const [customAbilities, setCustomAbilities] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [workspaceSearch, setWorkspaceSearch] = useState('');

  const [sidebarTab, setSidebarTab] = useState<'custom' | 'base'>('custom');
  const [baseSearch, setBaseSearch] = useState('');
  const [isFetchingBase, setIsFetchingBase] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState(false);

  const [isEditingExisting, setIsEditingExisting] = useState(false);

  const [ability, setAbility] = useState<any>({
    id: 'new-custom-ability',
    name: 'New Custom Ability',
    description: '',
    triggers: [] as any[],
    status_immunities: [] as string[],
    suppresses_weather: false,
    accuracy_multiplier: undefined,
    weather_evasion: undefined,
    critical_immunity: false,
    heal_on_type: [] as string[],
    power_up_on_type: {} as Record<string, string>,
    wonder_guard_shield: false,
    sturdy_survival: false,
    contact_recoil_percent: undefined,
    shield_dust_effect: false,
    stat_drop_immunity: [] as string[],
    intimidate_boost: undefined,
    block_intimidate: false,
    shadow_tag_trap: false,
    suction_cups_anchored: false,
    damp_explosion_block: false,
    levitate_ground_immune: false,
    sandstorm_immune: false,
    magic_guard: false,
    status_move_immunity: false,
    powder_immunity: false,
    priority_immunity: false,
    type_change_on_move_use: false,
    has_duration_condition: false,
    skip_every_other_turn: false,
    comatose_status_treatment: false,
    multi_hit_parental_bond: false,
    perish_body_contact_trigger: false,
    illusion_on_entry: false,
    type_changes_with_terrain: false,
    copy_ally_stat_stages: false,
    copy_ability_on_ally_faint: false,
    friend_guard_active: false,
    invert_stat_changes: false,
    double_stat_changes: false,
    halve_burn_damage: false,
    poison_heal: false,
    regenerator_heal: false,
    shed_skin_cure: false,
    soundproof_immunity: false,
    sweet_veil_active: false,
    ignore_target_stat_stages: false,
    water_veil_active: false,
    color_change_on_hit: false,
    custom_logs: {} as Record<string, string>
  });

  const extractPropertiesFromTriggers = (triggers: any[]) => {
    const props: any = {
      status_immunities: [] as string[],
      stat_drop_immunity: [] as string[],
      heal_on_type: [] as string[],
      power_up_on_type: {} as Record<string, string>,
      suppresses_weather: false,
      critical_immunity: false,
      wonder_guard_shield: false,
      sturdy_survival: false,
      shield_dust_effect: false,
      block_intimidate: false,
      shadow_tag_trap: false,
      suction_cups_anchored: false,
      damp_explosion_block: false,
      levitate_ground_immune: false,
      sandstorm_immune: false,
      magic_guard: false,
      status_move_immunity: false,
      powder_immunity: false,
      priority_immunity: false,
      type_change_on_move_use: false,
      has_duration_condition: false,
      skip_every_other_turn: false,
      comatose_status_treatment: false,
      multi_hit_parental_bond: false,
      perish_body_contact_trigger: false,
      illusion_on_entry: false,
      type_changes_with_terrain: false,
      copy_ally_stat_stages: false,
      copy_ability_on_ally_faint: false,
      friend_guard_active: false,
      invert_stat_changes: false,
      double_stat_changes: false,
      halve_burn_damage: false,
      poison_heal: false,
      regenerator_heal: false,
      shed_skin_cure: false,
      soundproof_immunity: false,
      sweet_veil_active: false,
      ignore_target_stat_stages: false,
      water_veil_active: false,
      color_change_on_hit: false,
      intimidate_boost: undefined,
      accuracy_multiplier: undefined,
      contact_recoil_percent: undefined,
      weather_evasion: undefined,
      bulletproof_immunity: false,
      bullet_move_immunity: false,
      ball_move_immunity: false,
      bomb_move_immunity: false,
      corrosion_active: false,
      beads_of_ruin_active: false,
      tablets_of_ruin_active: false,
      sword_of_ruin_active: false,
      vessel_of_ruin_active: false,
      cheek_pouch_active: false,
      cud_chew_active: false,
      dancer_active: false,
      disguise_active: false,
      block_forced_switch: false,
      bypass_abilities: false,
      ignore_status_effect: false,
      multiply_stat_stages: false,
      modify_status_damage: false,
      modify_stab_multiplier: false,
      block_berry_consumption: false,
      apply_aura: false,
      aura_break: false,
      no_guard_active: false,
      choice_lock_active: false,
      early_bird_active: false,
      electromorphosis_active: false,
      emergency_exit_active: false,
      flower_gift_active: false,
      flower_veil_active: false,
      good_as_gold_active: false,
      harvest_active: false,
      healer_active: false,
      gale_wings_active: false,
      guard_dog_active: false,
      dry_skin_active: false,
      convert_move_type: undefined,
    };

    for (const trigger of triggers || []) {
      if (trigger.event?.id === 'passive') {
        const hasTurnCondition = trigger.conditions?.some((c: any) => c.id === 'check_turns_on_field');
        if (hasTurnCondition) {
          props.has_duration_condition = true;
        }
        for (const action of trigger.actions || []) {
          const params = action.parameters || {};
          switch (action.id) {
            case 'immunity': {
              const type = (params.immunity_type || '').toLowerCase();
              if (type === 'critical hits') {
                props.critical_immunity = true;
              } else if (type === 'status conditions') {
                const statusVal = params.status || 'all';
                if (!props.status_immunities.includes(statusVal.toLowerCase())) {
                  props.status_immunities.push(statusVal.toLowerCase());
                }
              } else if (type === 'stat changes') {
                const statVal = params.stat || 'all';
                if (statVal.toLowerCase() === 'all') {
                  props.stat_drop_immunity = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
                } else if (!props.stat_drop_immunity.includes(statVal.toLowerCase())) {
                  props.stat_drop_immunity.push(statVal.toLowerCase());
                }
              } else if (type === 'indirect/passive damage') {
                props.magic_guard = true;
              } else if (type === 'opponent status moves') {
                props.status_move_immunity = true;
              } else if (type === 'powder moves' || (type === 'move attribute' && (params.attribute || '').toLowerCase() === 'powder moves')) {
                props.powder_immunity = true;
              } else if (type === 'ground moves' || (type === 'move type' && (params.element_type || '').toLowerCase() === 'ground')) {
                props.levitate_ground_immune = true;
              } else if (type === 'sandstorm damage') {
                props.sandstorm_immune = true;
              } else if (type === 'explosions' || (type === 'move attribute' && (params.attribute || '').toLowerCase() === 'explosions')) {
                props.damp_explosion_block = true;
              } else if (type === 'intimidate' || (type === 'ability effects' && (params.ability_name || '').toLowerCase() === 'intimidate')) {
                props.block_intimidate = true;
              } else if (type === 'bulletproof' || (type === 'move attribute' && ['bullet, ball, and bomb moves', 'bullet/ball/bomb moves', 'bulletproof'].includes((params.attribute || '').toLowerCase()))) {
                props.bulletproof_immunity = true;
              } else if (type === 'move attribute' && (params.attribute || '').toLowerCase() === 'bullet moves') {
                props.bullet_move_immunity = true;
              } else if (type === 'move attribute' && (params.attribute || '').toLowerCase() === 'ball moves') {
                props.ball_move_immunity = true;
              } else if (type === 'move attribute' && (params.attribute || '').toLowerCase() === 'bomb moves') {
                props.bomb_move_immunity = true;
              }
              break;
            }
            case 'magic_guard':
              props.magic_guard = true;
              break;
            case 'survive_fatal_hit':
            case 'sturdy_survival':
              props.sturdy_survival = true;
              break;
            case 'critical_immunity':
              props.critical_immunity = true;
              break;
            case 'wonder_guard_shield':
              props.wonder_guard_shield = true;
              break;
            case 'shield_dust_effect':
              props.shield_dust_effect = true;
              break;
            case 'shadow_tag_trap':
              props.shadow_tag_trap = true;
              break;
            case 'suction_cups_anchored':
              props.suction_cups_anchored = true;
              break;
            case 'damp_explosion_block':
              props.damp_explosion_block = true;
              break;
            case 'suppress_weather':
            case 'suppresses_weather':
              props.suppresses_weather = true;
              break;
            case 'levitate_ground_immune':
              props.levitate_ground_immune = true;
              break;
            case 'sandstorm_immune':
              props.sandstorm_immune = true;
              break;
            case 'status_move_immunity':
              props.status_move_immunity = true;
              break;
            case 'powder_immunity':
              props.powder_immunity = true;
              break;
            case 'priority_immunity':
              props.priority_immunity = true;
              break;
            case 'type_change_on_move_use':
              props.type_change_on_move_use = true;
              break;
            case 'skip_every_other_turn':
              props.skip_every_other_turn = true;
              break;
            case 'comatose_status_treatment':
              props.comatose_status_treatment = true;
              break;
            case 'multi_hit_parental_bond':
              props.multi_hit_parental_bond = true;
              break;
            case 'perish_body_contact_trigger':
              props.perish_body_contact_trigger = true;
              break;
            case 'illusion_on_entry':
              props.illusion_on_entry = true;
              break;
            case 'type_changes_with_terrain':
              props.type_changes_with_terrain = true;
              break;
            case 'copy_ally_stat_stages':
              props.copy_ally_stat_stages = true;
              break;
            case 'copy_ability_on_ally_faint':
              props.copy_ability_on_ally_faint = true;
              break;
            case 'friend_guard_active':
              props.friend_guard_active = true;
              break;
            case 'invert_stat_changes':
              props.invert_stat_changes = true;
              break;
            case 'double_stat_changes':
              props.double_stat_changes = true;
              break;
            case 'halve_burn_damage':
              props.halve_burn_damage = true;
              break;
            case 'poison_heal':
              props.poison_heal = true;
              break;
            case 'regenerator_heal':
              props.regenerator_heal = true;
              break;
            case 'shed_skin_cure':
              props.shed_skin_cure = true;
              break;
            case 'soundproof_immunity':
              props.soundproof_immunity = true;
              break;
            case 'sweet_veil_active':
              props.sweet_veil_active = true;
              break;
            case 'ignore_target_stat_stages':
              props.ignore_target_stat_stages = true;
              break;
            case 'water_veil_active':
              props.water_veil_active = true;
              break;
            case 'color_change_on_hit':
              props.color_change_on_hit = true;
              break;
            case 'bulletproof_immunity':
              props.bulletproof_immunity = true;
              break;
            case 'corrosion_active':
            case 'corrosion':
              props.corrosion_active = true;
              break;
            case 'beads_of_ruin_active':
            case 'beads_of_ruin':
              props.beads_of_ruin_active = true;
              break;
            case 'tablets_of_ruin_active':
            case 'tablets_of_ruin':
              props.tablets_of_ruin_active = true;
              break;
            case 'sword_of_ruin_active':
            case 'sword_of_ruin':
              props.sword_of_ruin_active = true;
              break;
            case 'vessel_of_ruin_active':
            case 'vessel_of_ruin':
              props.vessel_of_ruin_active = true;
              break;
            case 'stat_aura': {
              props.stat_aura = true;
              const targetStat = (params.stat || '').toLowerCase().replace(/[^a-z]/g, '');
              const mult = params.multiplier !== undefined ? Number(params.multiplier) : 1.0;
              if (mult === 0.75) {
                if (targetStat === 'specialdefense' || targetStat === 'spdef') {
                  props.beads_of_ruin_active = true;
                } else if (targetStat === 'defense') {
                  props.sword_of_ruin_active = true;
                } else if (targetStat === 'attack') {
                  props.tablets_of_ruin_active = true;
                } else if (targetStat === 'specialattack' || targetStat === 'spatk') {
                  props.vessel_of_ruin_active = true;
                }
              }
              break;
            }
            case 'cheek_pouch_active':
            case 'cheek_pouch':
              props.cheek_pouch_active = true;
              break;
            case 'cud_chew_active':
            case 'cud_chew':
              props.cud_chew_active = true;
              break;
            case 'dancer_active':
            case 'dancer':
              props.dancer_active = true;
              break;
            case 'disguise_active':
            case 'disguise':
              props.disguise_active = true;
              break;
            case 'block_forced_switch':
              props.block_forced_switch = true;
              break;
            case 'bypass_abilities':
              props.bypass_abilities = true;
              break;
            case 'ignore_status_effect':
              props.ignore_status_effect = true;
              break;
            case 'multiply_stat_stages':
              props.multiply_stat_stages = true;
              break;
            case 'modify_status_damage':
              props.modify_status_damage = true;
              break;
            case 'modify_stab_multiplier':
              props.modify_stab_multiplier = true;
              break;
            case 'block_berry_consumption':
              props.block_berry_consumption = true;
              break;
            case 'apply_aura':
              props.apply_aura = true;
              break;
            case 'aura_break':
              props.aura_break = true;
              break;
            case 'no_guard_active':
              props.no_guard_active = true;
              break;
            case 'choice_lock':
              props.choice_lock_active = true;
              break;
            case 'early_bird_active':
              props.early_bird_active = true;
              break;
            case 'electromorphosis_active':
              props.electromorphosis_active = true;
              break;
            case 'emergency_exit_active':
              props.emergency_exit_active = true;
              break;
            case 'flower_gift_active':
              props.flower_gift_active = true;
              break;
            case 'flower_veil_active':
              props.flower_veil_active = true;
              break;
            case 'good_as_gold_active':
              props.good_as_gold_active = true;
              break;
            case 'harvest_active':
              props.harvest_active = true;
              break;
            case 'healer_active':
              props.healer_active = true;
              break;
            case 'gale_wings_active':
              props.gale_wings_active = true;
              break;
            case 'guard_dog_active':
              props.guard_dog_active = true;
              break;
            case 'dry_skin_active':
              props.dry_skin_active = true;
              break;
            case 'convert_move_type':
              if (params.from_type && params.to_type) {
                props.convert_move_type = {
                  from_type: params.from_type,
                  to_type: params.to_type
                };
              }
              break;
            case 'block_intimidate':
              props.block_intimidate = true;
              break;
            case 'intimidate_boost':
              if (params.stat) {
                props.intimidate_boost = params.stat;
              }
              break;
            case 'block_status':
              if (params.status && !props.status_immunities.includes(params.status.toLowerCase())) {
                props.status_immunities.push(params.status.toLowerCase());
              }
              break;
            case 'ignore_stat_drops':
              if (params.stat) {
                const statLower = params.stat.toLowerCase();
                if (statLower === 'all') {
                  props.stat_drop_immunity = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
                } else if (!props.stat_drop_immunity.includes(statLower)) {
                  props.stat_drop_immunity.push(statLower);
                }
              }
              break;
            case 'absorb_damage':
              if (params.type) {
                if (params.effect === 'Heal 25%') {
                  if (!props.heal_on_type.includes(params.type)) {
                    props.heal_on_type.push(params.type);
                  }
                } else {
                  props.power_up_on_type[params.type] = params.effect;
                }
              }
              break;
            case 'contact_recoil': {
              const val = parseFloat(params.percent || params.amount);
              if (!isNaN(val)) {
                props.contact_recoil_percent = val >= 1 ? val / 100 : val;
              }
              break;
            }
            case 'multiply_stat': {
              if (params.stat?.toLowerCase() === 'accuracy' && params.multiplier) {
                props.accuracy_multiplier = parseFloat(params.multiplier);
              }
              if (params.stat?.toLowerCase() === 'evasion' && params.multiplier) {
                const weatherCond = trigger.conditions?.find((c: any) => c.id === 'check_weather');
                const weatherVal = weatherCond?.parameters?.weather_value;
                if (weatherVal) {
                  if (!props.weather_evasion) props.weather_evasion = {};
                  props.weather_evasion[weatherVal.toLowerCase()] = 1 / parseFloat(params.multiplier);
                }
              }
              break;
            }
          }
        }
      }
    }
    return props;
  };

  const fetchCustomAbilities = async () => {
    if (!campaignId) return;
    setIsLoadingList(true);
    try {
      const list = await getCustomList(campaignId, 'abilities');
      setCustomAbilities(list);
    } catch (err) {
      console.error("Failed to load custom abilities", err);
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    fetchCustomAbilities();
  }, [campaignId]);

  const handleFetchAbility = async (slug: string) => {
    if (!slug.trim()) return;
    setIsFetchingBase(true);
    setCloneError('');
    try {
      const cleanQuery = slug.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/ability/${cleanQuery}`);
      if (!response.ok) throw new Error('Ability not found');
      const data = await response.json();

      const niceName = data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect ||
        data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '';

      const localTriggers = AbilityMechanics[data.name] || [];

      const customAb: any = {
        id: data.name,
        name: niceName,
        description: desc,
        triggers: localTriggers
      };

      handleLoadAbility(customAb, false);
    } catch (err) {
      const niceName = slug.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const customAb: any = {
        id: slug.toLowerCase().trim().replace(/\s+/g, '-'),
        name: niceName,
        description: 'Base ability loaded offline from predefined engine schemas.',
        triggers: AbilityMechanics[slug] || []
      };
      handleLoadAbility(customAb, false);
    } finally {
      setIsFetchingBase(false);
    }
  };

  const handleLoadAbility = (customAb: any, isExisting = true) => {

    const extracted = extractPropertiesFromTriggers(customAb.triggers);

    const status_immunities = Array.from(new Set([
      ...(customAb.status_immunities || []),
      ...(extracted.status_immunities || [])
    ]));

    const stat_drop_immunity = Array.from(new Set([
      ...(Array.isArray(customAb.stat_drop_immunity) ? customAb.stat_drop_immunity : []),
      ...(extracted.stat_drop_immunity || [])
    ]));

    const heal_on_type = Array.from(new Set([
      ...(customAb.heal_on_type || []),
      ...(extracted.heal_on_type || [])
    ]));

    const power_up_on_type = {
      ...(customAb.power_up_on_type || {}),
      ...(extracted.power_up_on_type || {})
    };

    setAbility({
      id: customAb.id || '',
      name: customAb.name || '',
      description: customAb.description || '',
      triggers: customAb.triggers || [],
      status_immunities,
      stat_drop_immunity,
      heal_on_type,
      power_up_on_type,
      suppresses_weather: !!customAb.suppresses_weather || extracted.suppresses_weather,
      critical_immunity: !!customAb.critical_immunity || extracted.critical_immunity,
      wonder_guard_shield: !!customAb.wonder_guard_shield || extracted.wonder_guard_shield,
      sturdy_survival: !!customAb.sturdy_survival || extracted.sturdy_survival,
      shield_dust_effect: !!customAb.shield_dust_effect || extracted.shield_dust_effect,
      block_intimidate: !!customAb.block_intimidate || extracted.block_intimidate,
      shadow_tag_trap: !!customAb.shadow_tag_trap || extracted.shadow_tag_trap,
      suction_cups_anchored: !!customAb.suction_cups_anchored || extracted.suction_cups_anchored,
      damp_explosion_block: !!customAb.damp_explosion_block || extracted.damp_explosion_block,
      levitate_ground_immune: !!customAb.levitate_ground_immune || extracted.levitate_ground_immune,
      sandstorm_immune: !!customAb.sandstorm_immune || extracted.sandstorm_immune,
      magic_guard: !!customAb.magic_guard || extracted.magic_guard,
      status_move_immunity: !!customAb.status_move_immunity || extracted.status_move_immunity,
      powder_immunity: !!customAb.powder_immunity || extracted.powder_immunity,
      priority_immunity: !!customAb.priority_immunity || extracted.priority_immunity,
      type_change_on_move_use: !!customAb.type_change_on_move_use || extracted.type_change_on_move_use,
      has_duration_condition: extracted.has_duration_condition || false,
      skip_every_other_turn: !!customAb.skip_every_other_turn || extracted.skip_every_other_turn,
      comatose_status_treatment: !!customAb.comatose_status_treatment || extracted.comatose_status_treatment,
      multi_hit_parental_bond: !!customAb.multi_hit_parental_bond || extracted.multi_hit_parental_bond,
      perish_body_contact_trigger: !!customAb.perish_body_contact_trigger || extracted.perish_body_contact_trigger,
      illusion_on_entry: !!customAb.illusion_on_entry || extracted.illusion_on_entry,
      type_changes_with_terrain: !!customAb.type_changes_with_terrain || extracted.type_changes_with_terrain,
      copy_ally_stat_stages: !!customAb.copy_ally_stat_stages || extracted.copy_ally_stat_stages,
      copy_ability_on_ally_faint: !!customAb.copy_ability_on_ally_faint || extracted.copy_ability_on_ally_faint,
      friend_guard_active: !!customAb.friend_guard_active || extracted.friend_guard_active,
      invert_stat_changes: !!customAb.invert_stat_changes || extracted.invert_stat_changes,
      double_stat_changes: !!customAb.double_stat_changes || extracted.double_stat_changes,
      halve_burn_damage: !!customAb.halve_burn_damage || extracted.halve_burn_damage,
      poison_heal: !!customAb.poison_heal || extracted.poison_heal,
      regenerator_heal: !!customAb.regenerator_heal || extracted.regenerator_heal,
      shed_skin_cure: !!customAb.shed_skin_cure || extracted.shed_skin_cure,
      soundproof_immunity: !!customAb.soundproof_immunity || extracted.soundproof_immunity,
      sweet_veil_active: !!customAb.sweet_veil_active || extracted.sweet_veil_active,
      ignore_target_stat_stages: !!customAb.ignore_target_stat_stages || extracted.ignore_target_stat_stages,
      water_veil_active: !!customAb.water_veil_active || extracted.water_veil_active,
      color_change_on_hit: !!customAb.color_change_on_hit || extracted.color_change_on_hit,
      intimidate_boost: customAb.intimidate_boost || extracted.intimidate_boost,
      accuracy_multiplier: customAb.accuracy_multiplier || extracted.accuracy_multiplier || undefined,
      weather_evasion: customAb.weather_evasion || extracted.weather_evasion || undefined,
      contact_recoil_percent: customAb.contact_recoil_percent || extracted.contact_recoil_percent || undefined,
      custom_logs: customAb.custom_logs || {}
    });

    setIsEditingExisting(isExisting);
  };

  const handleNewAbility = () => {
    setAbility({
      id: 'new-custom-ability',
      name: 'New Custom Ability',
      description: '',
      triggers: [] as any[],
      status_immunities: [] as string[],
      suppresses_weather: false,
      accuracy_multiplier: undefined,
      weather_evasion: undefined,
      critical_immunity: false,
      heal_on_type: [] as string[],
      power_up_on_type: {} as Record<string, string>,
      wonder_guard_shield: false,
      sturdy_survival: false,
      contact_recoil_percent: undefined,
      shield_dust_effect: false,
      stat_drop_immunity: [] as string[],
      intimidate_boost: undefined,
      block_intimidate: false,
      shadow_tag_trap: false,
      suction_cups_anchored: false,
      damp_explosion_block: false,
      levitate_ground_immune: false,
      sandstorm_immune: false,
      magic_guard: false,
      status_move_immunity: false,
      powder_immunity: false,
      priority_immunity: false,
      type_change_on_move_use: false,
      has_duration_condition: false,
      skip_every_other_turn: false,
      comatose_status_treatment: false,
      multi_hit_parental_bond: false,
      perish_body_contact_trigger: false,
      illusion_on_entry: false,
      type_changes_with_terrain: false,
      copy_ally_stat_stages: false,
      copy_ability_on_ally_faint: false,
      friend_guard_active: false,
      invert_stat_changes: false,
      double_stat_changes: false,
      halve_burn_damage: false,
      poison_heal: false,
      regenerator_heal: false,
      shed_skin_cure: false,
      soundproof_immunity: false,
      sweet_veil_active: false,
      ignore_target_stat_stages: false,
      water_veil_active: false,
      color_change_on_hit: false,
      custom_logs: {} as Record<string, string>
    });
    setIsEditingExisting(false);
  };

  const handleDelete = async (docId: string, name: string) => {
    if (!campaignId) return;
    if (!confirm(`Are you sure you want to delete "${name}"? This cannot be undone.`)) return;
    try {
      await deleteCustom(campaignId, 'abilities', docId);
      alert(`Deleted ability "${name}" successfully.`);
      fetchCustomAbilities();
      if (ability.id === docId) {
        handleNewAbility();
      }
    } catch (error) {
      console.error(error);
      alert("Failed to delete ability.");
    }
  };

  const handleSave = async () => {
    if (!campaignId) {
      alert("Error: No campaign context. Please enter the homebrew engine from within a campaign.");
      return;
    }
    try {
      const cleanedAbility: any = {
        id: ability.id,
        name: ability.name,
        description: ability.description,
        triggers: ability.triggers || []
      };

      const extracted = extractPropertiesFromTriggers(ability.triggers);

      for (const [k, v] of Object.entries(extracted)) {
        if (v === true) {
          cleanedAbility[k] = true;
        } else if (Array.isArray(v) && v.length > 0) {
          cleanedAbility[k] = v;
        } else if (v && typeof v === 'object' && Object.keys(v).length > 0) {
          cleanedAbility[k] = v;
        } else if (v !== undefined && v !== false && !Array.isArray(v) && typeof v !== 'object') {
          cleanedAbility[k] = v;
        }
      }

      if (ability.custom_logs && Object.keys(ability.custom_logs).length > 0) {
        cleanedAbility.custom_logs = ability.custom_logs;
      }

      const parseResult = CustomAbilitySchema.safeParse(cleanedAbility);
      if (!parseResult.success) {
        const formattedErrors = parseResult.error.issues
          .map((e) => `${e.path.join('.') || 'root'}: ${e.message}`)
          .join('\n');
        alert(`Validation Error:\n${formattedErrors}`);
        return;
      }

      await saveCustom(campaignId, 'abilities', cleanedAbility);
      alert(`Successfully saved ability ${cleanedAbility.name} to campaign abilities!`);
      fetchCustomAbilities();
    } catch (error) {
      console.error(error);
      alert("Failed to save ability. See console.");
    }
  };



  const activeProps = extractPropertiesFromTriggers(ability.triggers);

  const logTemplatesConfig = [
    {
      key: 'skip_turn',
      label: 'Loafing Turn Log (Truant)',
      defaultVal: '[name] is loafing around!',
      showIf: activeProps.skip_every_other_turn,
      variables: '[name] = Pokémon Name'
    },
    {
      key: 'slow_start_end',
      label: 'Slow Start End Log',
      defaultVal: '[name] finally got its act together!',
      showIf: activeProps.has_duration_condition,
      variables: '[name] = Pokémon Name'
    },
    {
      key: 'duration_end',
      label: 'Duration Expiration Log',
      defaultVal: "[name]'s [ability] expired!",
      showIf: activeProps.has_duration_condition,
      variables: '[name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'illusion_disguise',
      label: 'Illusion Disguise Entry Log',
      defaultVal: '[name] disguised itself as [target]!',
      showIf: activeProps.illusion_on_entry,
      variables: '[name] = Pokémon Name, [target] = Target Name'
    },
    {
      key: 'illusion_break',
      label: 'Illusion Break Log',
      defaultVal: "[name]'s Illusion was broken! It was revealed to be [original]!",
      showIf: activeProps.illusion_on_entry,
      variables: '[name] = Pokémon Name, [original] = Original Pokémon Name'
    },
    {
      key: 'mimicry_type_change',
      label: 'Mimicry Type Change Log',
      defaultVal: "[name]'s Mimicry changed its type to [type] matching the Terrain!",
      showIf: activeProps.type_changes_with_terrain,
      variables: '[name] = Pokémon Name, [type] = Type'
    },
    {
      key: 'libero_type_change',
      label: 'Libero/Protean Type Change Log',
      defaultVal: "[name]'s [ability] changed its type to [type]!",
      showIf: activeProps.type_change_on_move_use,
      variables: '[name] = Pokémon Name, [ability] = Ability Name, [type] = Type'
    },
    {
      key: 'parental_bond_hit',
      label: 'Parental Bond Secondary Hit Log',
      defaultVal: 'Parental Bond secondary hit!',
      showIf: activeProps.multi_hit_parental_bond,
      variables: 'None'
    },
    {
      key: 'perish_body_trigger',
      label: 'Perish Body Contact Trigger Log',
      defaultVal: "Both Pokémon were cursed by [name]'s Perish Body! (Perish count: 3)",
      showIf: activeProps.perish_body_contact_trigger,
      variables: '[name] = Pokémon Name'
    },
    {
      key: 'suction_cups_block',
      label: 'Suction Cups Forced Phaze Block Log',
      defaultVal: 'But [name] is anchored by its [ability] and cannot be dragged out!',
      showIf: activeProps.suction_cups_anchored,
      variables: '[name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'priority_block',
      label: 'Priority Move Block Log',
      defaultVal: "[attacker]'s [move] was blocked by [name]'s [ability]!",
      showIf: activeProps.priority_immunity,
      variables: '[attacker] = Attacker Name, [move] = Move Name, [name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'powder_block',
      label: 'Powder Move Block Log',
      defaultVal: '[name] is immune to powder moves via its [ability]!',
      showIf: activeProps.powder_immunity,
      variables: '[name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'magic_guard_block',
      label: 'Magic Guard Indirect Damage Block Log',
      defaultVal: "[name]'s [ability] protected it from indirect damage!",
      showIf: activeProps.magic_guard,
      variables: '[name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'stat_drop_block',
      label: 'Stat Drop Block Log',
      defaultVal: "[name]'s [ability] blocked the stat reduction!",
      showIf: Array.isArray(activeProps.stat_drop_immunity) && activeProps.stat_drop_immunity.length > 0,
      variables: '[name] = Pokémon Name, [ability] = Ability Name'
    },
    {
      key: 'stat_drop_boost_instead',
      label: 'Stat Drop Defiant/Competitive Boost Log',
      defaultVal: "[name]'s [ability] boosted its [stat] instead!",
      showIf: Array.isArray(activeProps.stat_drop_immunity) && activeProps.stat_drop_immunity.length > 0,
      variables: '[name] = Pokémon Name, [ability] = Ability Name, [stat] = Stat Name'
    },
    {
      key: 'status_immunity_block',
      label: 'Status Immunity Block Log',
      defaultVal: "[name]'s [ability] prevented [status]!",
      showIf: Array.isArray(activeProps.status_immunities) && activeProps.status_immunities.length > 0,
      variables: '[name] = Pokémon Name, [ability] = Ability Name, [status] = Status Name'
    }
  ];

  const filteredWorkspaceAbilities = customAbilities.filter((ab) =>
    ab.name?.toLowerCase().includes(workspaceSearch.toLowerCase()) ||
    ab.description?.toLowerCase().includes(workspaceSearch.toLowerCase())
  );

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              🧬 Ability Forge
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Create passive perks, reactive effects, and narrative rules for the VTT.</Typography>
          </div>
          <div className="flex gap-2">
            {isEditingExisting && (
              <Button
                variant="primary"
                onClick={() => {
                  const copyName = `${ability.name} (Copy)`;
                  setAbility({
                    ...ability,
                    name: copyName,
                    id: `${ability.id}-copy`
                  });
                  setIsEditingExisting(false);
                  alert(`Duplicated as draft copy: "${copyName}". Change the name or configurations, then click Save to save it to your campaign.`);
                }}
                className="gap-1.5"
              >
                <Copy size={18} />
                Duplicate as Copy
              </Button>
            )}
            <Button variant="primary" onClick={handleSave} className="gap-1.5">
              <Save size={18} />
              {isEditingExisting ? 'Save Changes' : 'Save to Campaign'}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Column: Workspace Sidebar & Tabs */}
          <div className="lg:col-span-1 space-y-6">
            <div className="flex flex-col gap-3">
              <Button variant="primary"
                className="w-full justify-center gap-2 py-3 text-sm font-bold shadow-md hover:shadow-lg transition-all p-3"
                onClick={handleNewAbility}>
                <Plus size={18} />
                Create Custom Ability
              </Button>

              <Card variant="panel" padding="md" className="p-3" elevation={1}>
                {/* Tabs */}
                <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 mb-4">
                  <button
                    type="button"
                    onClick={() => setSidebarTab('custom')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${sidebarTab === 'custom'
                        ? 'bg-[var(--color-primary)] text-white shadow-sm'
                        : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'
                      }`}
                  >
                    Campaign Custom ({customAbilities.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarTab('base')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${sidebarTab === 'base'
                        ? 'bg-[var(--color-primary)] text-white shadow-sm'
                        : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'
                      }`}
                  >
                    Official Base ({Object.keys(AbilityMechanics).length})
                  </button>
                </div>

                {sidebarTab === 'custom' ? (
                  <>
                    {/* Search bar for custom */}
                    <div className="relative mb-3 w-full">
                      <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
                      <Input
                        type="text"
                        placeholder="Filter saved custom abilities..."
                        className="text-xs w-full"
                        slotProps={{
                          htmlInput: {
                            className: 'pl-7'
                          }
                        }}
                        value={workspaceSearch}
                        onChange={(e) => setWorkspaceSearch(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {isLoadingList ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4">
                          Loading custom abilities...
                        </Typography>
                      ) : filteredWorkspaceAbilities.length === 0 ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4 italic">
                          {workspaceSearch ? 'No matching custom abilities.' : 'No custom overrides yet.'}
                        </Typography>
                      ) : (
                        filteredWorkspaceAbilities.map((ab) => {
                          const isActive = ability.id === ab.id && isEditingExisting;
                          return (
                            <div
                              key={ab.id}
                              onClick={() => handleLoadAbility(ab)}
                              className={`flex justify-between items-center px-3 py-2 rounded-md cursor-pointer transition-all border ${isActive
                                  ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                  : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'
                                }`}
                            >
                              <div className="truncate flex-1">
                                <Typography component="span" className="text-sm block truncate capitalize">{ab.name}</Typography>
                                <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">
                                  {ab.description || 'No description.'}
                                </Typography>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(ab.id, ab.name);
                                }}
                                className="text-[var(--text-subtle)] hover:text-[var(--color-danger)] p-1 transition-colors ml-2"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Search bar for base */}
                    <div className="relative mb-3 w-full">
                      <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
                      <Input
                        type="text"
                        placeholder="Search official base abilities..."
                        className="text-xs w-full"
                        slotProps={{
                          htmlInput: {
                            className: 'pl-7'
                          }
                        }}
                        value={baseSearch}
                        onChange={(e) => setBaseSearch(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {Object.keys(AbilityMechanics)
                        .filter((slug) =>
                          slug.replace(/-/g, ' ').toLowerCase().includes(baseSearch.toLowerCase())
                        )
                        .sort()
                        .map((slug) => {
                          const isActive = ability.id === slug && !isEditingExisting;
                          const niceName = slug.replace(/-/g, ' ');
                          return (
                            <div
                              key={slug}
                              onClick={() => handleFetchAbility(slug)}
                              className={`flex justify-between items-center px-3 py-2 rounded-md cursor-pointer transition-all border ${isActive
                                  ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                  : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'
                                }`}
                            >
                              <div className="truncate flex-1">
                                <Typography component="span" className="text-sm block truncate capitalize">{niceName}</Typography>
                                <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">
                                  Predefined rule configuration
                                </Typography>
                              </div>
                              <Copy size={12} className="opacity-40" />
                            </div>
                          );
                        })}
                      {Object.keys(AbilityMechanics).filter((slug) =>
                        slug.replace(/-/g, ' ').toLowerCase().includes(baseSearch.toLowerCase())
                      ).length === 0 && baseSearch && (
                          <div className="text-center py-4">
                            <Typography variant="caption" color="subtle" className="block mb-2 italic">
                              No predefined rules for "{baseSearch}"
                            </Typography>
                            <Button
                              variant="primary"
                              size="sm"
                              className="mx-auto animate-pulse"
                              onClick={() => handleFetchAbility(baseSearch.toLowerCase().trim().replace(/\s+/g, '-'))}
                              disabled={isFetchingBase}
                            >
                              {isFetchingBase ? 'Fetching...' : 'Fetch from PokeAPI'}
                            </Button>
                            {cloneError && (
                              <Typography variant="caption" className="text-[var(--color-danger)] block mt-2">
                                {cloneError}
                              </Typography>
                            )}
                          </div>
                        )}
                    </div>
                  </>
                )}
              </Card>
            </div>

            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-primary)]" elevation={1}>
              <Typography variant="h4" className="text-[var(--color-primary)] flex items-center gap-2 mb-2">
                <ShieldAlert size={16} />
                Rule Breaking
              </Typography>
              <Typography variant="caption" color="subtle" className="block">
                Abilities fundamentally break the standard rules of the game. Predefined schemas let you automate triggers, multipliers, and status immunities.
              </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" className="relative" elevation={1}>
              {isFetchingBase && (
                <div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[var(--color-primary)] mb-3"></div>
                  <Typography variant="body" className="font-semibold text-white">Fetching base ability data...</Typography>
                </div>
              )}

              {/* Mode Banner */}
              <div className={`mb-6 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold border ${isEditingExisting
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : ability.id !== 'new-custom-ability' && AbilityMechanics[ability.id]
                    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30 text-[var(--color-primary)]'
                    : 'bg-[var(--color-success)]/10 border-[var(--color-success)]/30 text-[var(--color-success)]'
                }`}>
                <Typography component="span">
                  {isEditingExisting
                    ? `✏️ Editing Campaign Custom Ability: "${ability.name}"`
                    : ability.id !== 'new-custom-ability' && AbilityMechanics[ability.id]
                      ? `✨ Customizing Predefined Base Ability: "${ability.name}" (Draft Override)`
                      : `✨ Creating New Custom Ability Draft`}
                </Typography>
                <Typography component="span" className="opacity-80 font-mono text-[10px]">
                  ID: {ability.id}
                </Typography>
              </div>

              {/* Core Identity */}
              <div className="space-y-4 mb-6">
                <div>
                  <Typography variant="label" className="mb-1 block">Ability Name</Typography>
                  <Input
                    type="text"
                    value={ability.name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      if (isEditingExisting) {
                        setAbility({ ...ability, name: newName });
                      } else {
                        setAbility({
                          ...ability,
                          name: newName,
                          id: newName.toLowerCase().trim().replace(/\s+/g, '-')
                        });
                      }
                    }}
                    className="text-lg font-bold"
                  />
                  {isEditingExisting ? (
                    <Typography variant="caption" className="mt-1.5 block text-[var(--text-subtle)]">
                      ⚠️ ID is locked to <code className="font-mono text-amber-300 font-bold bg-black/20 px-1 py-0.5 rounded">{ability.id}</code> to prevent breaking existing combatant sheets. To change the ID, click <strong>Duplicate as Copy</strong>.
                    </Typography>
                  ) : (
                    <Typography variant="caption" className="mt-1.5 block text-[var(--text-subtle)]">
                      Generated ID: <code className="font-mono text-[var(--color-success)] font-bold bg-black/20 px-1 py-0.5 rounded">{ability.id}</code> (based on name slug).
                    </Typography>
                  )}
                </div>

                <div>
                  <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
                  <Textarea
                    value={ability.description}
                    onChange={(e) => setAbility({ ...ability, description: e.target.value })}
                    rows={2}
                    placeholder="e.g., Lowers the opposing Pokémon's Attack stat when entering the battle."
                  />
                </div>
              </div>

              <div className="space-y-6">
                {/* Dynamic Rules Engine */}
                <div className="pt-2">
                  <Typography variant="h3" className="mb-1 flex items-center gap-2">
                    <Zap size={18} className="text-[var(--color-hp-med)]" />
                    Dynamic Rules Engine
                  </Typography>
                  <Typography variant="caption" color="subtle" className="mb-4 block">Advanced Node Builder: Define passive engine properties or reactive event actions for this ability.</Typography>

                  <DynamicRuleBuilder
                    rules={ability.triggers}
                    onChange={(newRules: any[]) => setAbility({ ...ability, triggers: newRules })}
                  />

                  {/* Rules Engine Cheat Sheet */}
                  <div className="mt-6 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-raised)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setIsCheatSheetOpen(!isCheatSheetOpen)}
                      className="w-full flex items-center justify-between p-4 font-bold text-sm bg-black/10 hover:bg-black/20 transition-all text-[var(--text-core)] cursor-pointer"
                    >
                      <Typography component="span" className="flex items-center gap-2">
                        <HelpCircle size={16} className="text-[var(--color-primary)]" />
                        📖 Rules Engine Cheat Sheet & Variables
                      </Typography>
                      {isCheatSheetOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {isCheatSheetOpen && (
                      <div className="p-4 border-t border-[var(--border-subtle)] space-y-4 text-xs text-[var(--text-subtle)] max-h-[25rem] overflow-y-auto">
                        <div>
                          <Typography variant="caption" className="text-[var(--color-primary)] font-bold mb-1 block uppercase tracking-wider">Dynamic Formula Variables</Typography>
                          <Typography variant="caption" className="mb-2 block">Inject these bracketed tokens into any <strong>Amount</strong>, <strong>Stages</strong>, <strong>Chance</strong>, or <strong>Multiplier</strong> field to scale them dynamically:</Typography>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-[11px] bg-black/15 p-2 rounded border border-[var(--border-subtle)]/40">
                            <div><code className="text-orange-300 font-bold">[user.level]</code> : Attacker's level</div>
                            <div><code className="text-orange-300 font-bold">[user.max_hp]</code> : Attacker's max HP</div>
                            <div><code className="text-orange-300 font-bold">[user.current_hp]</code> : Attacker's current HP</div>
                            <div><code className="text-orange-300 font-bold">[target.max_hp]</code> : Target's max HP</div>
                            <div><code className="text-orange-300 font-bold">[target.current_hp]</code> : Target's current HP</div>
                            <div><code className="text-orange-300 font-bold">[turns_on_field]</code> : Turns user has been active</div>
                            <div><code className="text-orange-300 font-bold">[damage_dealt]</code> : Damage dealt in hit</div>
                            <div><code className="text-orange-300 font-bold">[damage_taken]</code> : Damage taken in hit</div>
                            <div><code className="text-orange-300 font-bold">[status.turns_active]</code> : Status condition duration</div>
                            <div><code className="text-orange-300 font-bold">[user.attack]</code> : Effective user Attack (raw)</div>
                            <div><code className="text-orange-300 font-bold">[user.speed]</code> : Effective user Speed (raw)</div>
                            <div><code className="text-orange-300 font-bold">[user.stat_stage.attack]</code> : User Attack stage (-6 to +6)</div>
                          </div>
                        </div>

                        <div>
                          <Typography variant="caption" className="text-[var(--color-primary)] font-bold mb-1 block uppercase tracking-wider">Formula Functions & Dice</Typography>
                          <Typography variant="caption" className="mb-2 block">Standard mathematical operators (+, -, *, /) and parentheses are supported, alongside specialized helpers:</Typography>
                          <div className="space-y-2 font-mono text-[11px] bg-black/15 p-2 rounded border border-[var(--border-subtle)]/40">
                            <div>
                              <code className="text-[var(--color-success)] font-bold">1d6</code> / <code className="text-[var(--color-success)] font-bold">2d8 + 3</code> :
                              <Typography component="span" className="text-[var(--text-subtle)] font-sans ml-2">Standard D&D dice rolling (evaluated in real-time)</Typography>
                            </div>
                            <div>
                              <code className="text-[var(--color-success)] font-bold">min(a, b)</code> :
                              <Typography component="span" className="text-[var(--text-subtle)] font-sans ml-2">Returns the smaller of two values</Typography>
                            </div>
                            <div>
                              <code className="text-[var(--color-success)] font-bold">max(a, b)</code> :
                              <Typography component="span" className="text-[var(--text-subtle)] font-sans ml-2">Returns the larger of two values</Typography>
                            </div>
                            <div>
                              <code className="text-[var(--color-success)] font-bold">abs(x)</code> :
                              <Typography component="span" className="text-[var(--text-subtle)] font-sans ml-2">Returns the absolute/positive value of x</Typography>
                            </div>
                            <div>
                              <code className="text-[var(--color-success)] font-bold">floor(x)</code> / <code className="text-[var(--color-success)] font-bold">ceil(x)</code> / <code className="text-[var(--color-success)] font-bold">round(x)</code> :
                              <Typography component="span" className="text-[var(--text-subtle)] font-sans ml-2">Rounding operations</Typography>
                            </div>
                          </div>
                        </div>

                        <div>
                          <Typography variant="caption" className="text-[var(--color-primary)] font-bold mb-1 block uppercase tracking-wider">Example Formulas</Typography>
                          <div className="space-y-1 text-xs">
                            <div>💡 <strong>Level-Scaled Flat Damage:</strong> <code className="bg-black/20 px-1 py-0.5 rounded font-mono text-[11px] text-yellow-200">[user.level] * 2</code></div>
                            <div>💡 <strong>Stat-Dependent Healing:</strong> <code className="bg-black/20 px-1 py-0.5 rounded font-mono text-[11px] text-yellow-200">[user.special-attack] * 0.5</code></div>
                            <div>💡 <strong>Complex Threshold Boost:</strong> <code className="bg-black/20 px-1 py-0.5 rounded font-mono text-[11px] text-yellow-200">max(5, [user.level] * 3)</code></div>
                            <div>💡 <strong>Dice recoil with base power scaling:</strong> <code className="bg-black/20 px-1 py-0.5 rounded font-mono text-[11px] text-yellow-200">1d6 + ([move.base_power] / 10)</code></div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Ability Battle Logs Section */}
                {logTemplatesConfig.filter(cfg => cfg.showIf).length > 0 && (
                  <div className="border-t border-[var(--border-subtle)] pt-6 mt-6">
                    <Typography variant="h3" className="mb-2 flex items-center gap-2">
                      🗣️ Ability Battle Logs
                    </Typography>
                    <Typography variant="caption" color="subtle" className="mb-4 block">
                      Customize the combat log narratives printed by the engine for this ability.
                    </Typography>

                    <div className="space-y-4">
                      {logTemplatesConfig.map((cfg) => {
                        if (!cfg.showIf) return null;
                        const currentVal = ability.custom_logs?.[cfg.key] ?? '';
                        return (
                          <div key={cfg.key} className="border border-[var(--border-subtle)] rounded bg-[var(--bg-panel)] p-3">
                            <div className="flex justify-between items-center mb-1">
                              <Typography variant="body" className="font-semibold text-sm">{cfg.label}</Typography>
                              <Typography variant="caption" color="subtle" className="text-xs">Variables: <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded">{cfg.variables}</code></Typography>
                            </div>
                            <Input
                              type="text"
                              placeholder={`Default: ${cfg.defaultVal}`}
                              value={currentVal}
                              onChange={(e: any) => {
                                const logs = { ...(ability.custom_logs || {}) };
                                if (e.target.value.trim() === '') {
                                  delete logs[cfg.key];
                                } else {
                                  logs[cfg.key] = e.target.value;
                                }
                                setAbility({ ...ability, custom_logs: logs });
                              }}
                              className="w-full text-sm h-9 bg-[var(--bg-surface)] border-[var(--border-subtle)] mt-1"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
