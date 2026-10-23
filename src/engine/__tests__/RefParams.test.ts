// RefParams contract (TARGET.md F, IDS_PLAN phase 2): every rule parameter that names an entity is a `ref` with a kind,
// so the builder shows a picker that stores the id; free text names broke on every rename.
import { describe, it, expect } from 'vitest';
import { EVENTS, CONDITIONS, ACTIONS } from '../rules/RuleDictionary';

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
  ])('%s.%s is a list of %s ids', (rule, id, kind) => {
    expect(param(rule, id)).toMatchObject({ type: 'ref', ref_kind: kind, multiple: true });
  });

  it('no list parameter names an entity kind any more (dynamic_list is only for move categories)', () => {
    expect(all.filter(p => p.type === 'dynamic_list').map(p => p.list_source)).toEqual(expect.arrayContaining(['move_category']));
    expect(all.filter(p => p.type === 'dynamic_list' && p.list_source !== 'move_category')).toEqual([]);
    expect(all.filter(p => p.type === 'ref' && !p.ref_kind)).toEqual([]);
  });
});
