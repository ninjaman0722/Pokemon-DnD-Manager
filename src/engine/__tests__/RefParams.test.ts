// RefParams contract (TARGET.md F, IDS_PLAN phase 2): every rule parameter that names an entity is a `ref` with a kind,
// so the builder shows a picker that stores the id; free text names broke on every rename.
import { describe, it, expect } from 'vitest';
import { EVENTS, CONDITIONS, ACTIONS } from '../rules/RuleDictionary';
import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';
import { MoveMechanics } from '../data/MoveMechanics';
import { HazardMechanics, SideConditionMechanics, WeatherMechanics, TerrainMechanics, RoomMechanics } from '../data/fields';
import { StatusMechanics } from '../data/statuses';

const all = [...EVENTS, ...CONDITIONS, ...ACTIONS].flatMap((d: any) => (d.parameters || []).map((p: any) => ({ rule: d.id, ...p })));
const param = (rule: string, id: string) => all.find(p => p.rule === rule && p.id === id);

describe('RefParams: entity-naming parameters are ids', () => {
  it.each([
    ['apply_status', 'status_name', 'status'], ['cure_status', 'status_name', 'status'], ['check_status', 'status_value', 'status'],
    ['set_weather', 'weather_name', 'weather'], ['check_weather', 'weather_value', 'weather'], ['set_terrain', 'terrain_name', 'terrain'],
    ['set_room', 'room_name', 'room'], ['check_room', 'value', 'room'], ['set_side_condition', 'condition', 'side_condition'],
    ['check_side_condition', 'condition', 'side_condition'], ['check_hazard', 'hazard_type', 'hazard'], ['add_hazard', 'hazard', 'hazard'],
    ['check_held_item', 'item_name', 'item'], ['check_ability', 'value', 'ability'], ['change_form', 'species_id', 'species'],
    ['check_species', 'species_id', 'species'], ['check_type', 'type_value', 'type'], ['check_move_name', 'value', 'move'],
  ])('%s.%s is a ref to %s', (rule, id, kind) => {
    expect(param(rule, id)).toMatchObject({ type: 'ref', ref_kind: kind });
  });

  // IDS_PLAN 3c: the old comma-list params are multi-ref pickers that store id lists
  it.each([
    ['apply_status', 'status_choices', 'status'], ['cure_status', 'except_abilities', 'ability'],
    ['anticipation_shudder', 'custom_move_names', 'move'], ['anticipation_shudder', 'custom_move_types', 'type'], ['check_turn_move', 'move', 'move'],
    // data_version 6: the rest of the comma lists
    ['call_forward', 'move', 'move'], ['combo_move', 'partners', 'move'], ['ignore_weather', 'weathers', 'weather'],
    ['ignore_type_immunity', 'move_types', 'type'], ['eject_on_drop', 'except_moves', 'move'], ['disable_status_moves', 'except', 'move'],
    ['remove_hazards', 'hazards', 'hazard'], ['remove_side_conditions', 'conditions', 'side_condition'], ['extend_field_duration', 'name', 'weather'],
    ['set_type', 'types', 'type'], ['change_form', 'types', 'type'], ['set_side_condition', 'requires_weather', 'weather'],
    ['bypass_status_immunity', 'bypass_type', 'type'],
  ])('%s.%s is a list of %s ids', (rule, id, kind) => {
    expect(param(rule, id)).toMatchObject({ type: 'ref', ref_kind: kind, multiple: true });
  });

  it('no list parameter names an entity kind any more (dynamic_list is only for move categories)', () => {
    expect(all.filter(p => p.type === 'dynamic_list').map(p => p.list_source)).toEqual(expect.arrayContaining(['move_category']));
    expect(all.filter(p => p.type === 'dynamic_list' && p.list_source !== 'move_category')).toEqual([]);
    expect(all.filter(p => p.type === 'ref' && !p.ref_kind)).toEqual([]);
  });

  it("the lists that can name every entry offer an explicit 'All' (none picked = all too); extend_field_duration's kind follows its Field", () => {
    for (const [rule, id] of [['remove_hazards', 'hazards'], ['remove_side_conditions', 'conditions'], ['extend_field_duration', 'name']]) {
      expect(param(rule, id)).toMatchObject({ multiple: true, all_option: true });
    }
    expect(param('extend_field_duration', 'name').ref_kind_by).toEqual({ field: 'field', kinds: { Weather: 'weather', Terrain: 'terrain', Room: 'room', 'Side Condition': 'side_condition' } });
  });

  it('no free-text comma list is left (stats, flags, categories and formula choices are not entities)', () => {
    const text = all.filter(p => p.type === 'string' && /comma[- ]?(list|separated)|\blist\b/i.test(`${p.label} ${p.placeholder ?? ''}`));
    expect(text.map(p => `${p.rule}.${p.id}`)).toEqual(['average_stats.stats']);
  });

  it('official data stores every list param as an id list', () => {
    const lists = all.filter(p => p.type === 'ref' && p.multiple).map(p => [p.rule, p.id]);
    const bad: string[] = [];
    let seen = 0;
    const registries = { AbilityMechanics, ItemMechanics, MoveMechanics, HazardMechanics, SideConditionMechanics, WeatherMechanics, TerrainMechanics, RoomMechanics, StatusMechanics };
    for (const [reg, entries] of Object.entries(registries)) {
      for (const [key, rules] of Object.entries(entries as Record<string, any>)) {
        for (const rule of Array.isArray(rules) ? rules : []) {
          for (const part of [rule?.event, ...(rule?.conditions || []), ...(rule?.actions || [])]) {
            for (const [r, id] of lists) {
              if (part?.id !== r || part.parameters?.[id] === undefined) continue;
              seen++;
              if (!Array.isArray(part.parameters[id])) bad.push(`${reg}.${key}: ${r}.${id} = ${JSON.stringify(part.parameters[id])}`);
            }
          }
        }
      }
    }
    expect(bad).toEqual([]);
    expect(seen).toBeGreaterThan(20);
  });
});
