import { describe, it, expect } from 'vitest';
import { buildTurnOrder, getEffectiveSpeed, getInitiativeScore, isSpeedReversed } from '../turnOrder';
import { calculateTurnPreview } from '../TurnPreviewCalculator';

const mon = (id: string, speed: number, extra: any = {}): any => ({
  id,
  name: id,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 100,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed },
  stat_stages: { speed: 0 },
  status_conditions: [],
  moves_details: { Tackle: { name: 'Tackle', power: 40, accuracy: 100, type: 'normal', category: 'physical' } },
  ...extra
});

const session = (fieldEffects: any = {}) => ({ field_effects: { weather: 'Clear', ...fieldEffects } });

describe('turn order', () => {
  it('orders combatants fastest first', () => {
    const order = buildTurnOrder([mon('slow', 20), mon('fast', 90), mon('mid', 43)], session());
    expect(order.map(o => o.id)).toEqual(['fast', 'mid', 'slow']);
  });

  it('halves speed for paralysis', () => {
    const para = mon('para', 100, { status_conditions: [{ type: 'Paralyzed' }] });
    expect(getEffectiveSpeed(para)).toBe(Math.floor(getEffectiveSpeed(mon('x', 100)) / 2));
  });

  it('detects Trick Room from the room field as well as the trickRoom flag', () => {
    const fighters = [mon('a', 50)];
    expect(isSpeedReversed(session({ trickRoom: true }), fighters)).toBe(true);
    expect(isSpeedReversed(session({ room: 'Trick Room' }), fighters)).toBe(true);
    expect(isSpeedReversed(session({ room: 'None' }), fighters)).toBe(false);

    const order = buildTurnOrder([mon('fast', 150), mon('slow', 50)], session({ room: 'Trick Room' }));
    expect(order.map(o => o.id)).toEqual(['slow', 'fast']);
  });

  it('keeps moves_last holders last under Trick Room', () => {
    const tail = mon('tail', 50, { held_item_id: 'lagging-tail' });
    const other = mon('other', 150);
    expect(getInitiativeScore(tail, true)).toBeLessThan(getInitiativeScore(other, true));
  });

  it('makes a Lagging Tail holder act last in the previewed (and executed) order', () => {
    const tail = mon('tail', 150, { held_item_id: 'lagging-tail' });
    const slow = mon('slow', 50);
    const actions: any = {
      tail: { pokemonId: 'tail', type: 'FIGHT', moveName: 'Tackle', targetIds: ['slow'] },
      slow: { pokemonId: 'slow', type: 'FIGHT', moveName: 'Tackle', targetIds: ['tail'] }
    };
    const { previewActions } = calculateTurnPreview([tail, slow], actions, false, {}, session());
    expect(previewActions.map(a => a.pokemonId)).toEqual(['slow', 'tail']);
  });
});
