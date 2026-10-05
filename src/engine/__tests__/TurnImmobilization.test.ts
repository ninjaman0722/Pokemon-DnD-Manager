import { describe, it, expect } from 'vitest';
import { checkImmobilization } from '../turn/TurnImmobilization';

const loafRule = { event: { id: 'passive' }, conditions: [], actions: [{ id: 'skip_every_other_turn', parameters: { target: 'self' } }] };

const mon = (id: string, extra: any = {}): any => ({
  id,
  name: id,
  side: 'player',
  current_hp: 100,
  max_hp: 100,
  types: ['normal'],
  ability_id: 'none',
  status_conditions: [],
  ...extra
});

const check = (actor: any, active: any[], session: any) =>
  checkImmobilization(actor, active, session, {}, {}, {}, {}, []);

describe('checkImmobilization: skip_every_other_turn', () => {
  it('loafs on the off turn', () => {
    const lazy = mon('lazy', { truant_turn: true, custom_ability: { name: 'Lazy', triggers: [loafRule] } });
    expect(check(lazy, [lazy], { field_effects: {} })).toBe(true);
  });

  it('does not loaf while an opposing Neutralizing Gas suppresses the ability', () => {
    const lazy = mon('lazy', { truant_turn: true, custom_ability: { name: 'Lazy', triggers: [loafRule] } });
    const gas = mon('gas', { side: 'opponent', ability_id: 'neutralizing-gas' });
    expect(check(lazy, [lazy, gas], { field_effects: {} })).toBe(false);
  });

  it('ignores an item-granted loaf under Magic Room', () => {
    const heavy = () => mon('heavy', { truant_turn: true, held_item_id: 'lead-weight', held_item: { name: 'Lead Weight', triggers: [loafRule] } });
    const first = heavy();
    expect(check(first, [first], { field_effects: {} })).toBe(true);
    const second = heavy();
    expect(check(second, [second], { field_effects: { room: 'Magic Room' } })).toBe(false);
  });
});
