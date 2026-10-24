// UI_AUDIT #17: the DM's battle page records the homebrew its players saw on their trainers (`discovered`)
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBattleDiscovery } from '../useBattleDiscovery';
import { updateTrainer } from '../../firebase/db';

vi.mock('../../firebase/db', () => ({ updateTrainer: vi.fn(async () => {}) }));

describe('useBattleDiscovery', () => {
  it("writes what's on the field to each linked player trainer, once", () => {
    const session = { combat_active: true, playerTrainerIds: ['t1', 'npc'], field_effects: { weather: 'hb-meteor', opponentSideConditions: { 'hb-veil': true } } };
    const onField = [{ species_id: 'hb-foe', types: ['normal'], status_conditions: [] }];
    const trainers = [{ id: 't1', user_id: 'p1', discovered: { 'hb-meteor': true } }, { id: 'npc' }];
    const { rerender } = renderHook(() => useBattleDiscovery(session, onField, trainers));
    rerender();
    expect(updateTrainer).toHaveBeenCalledTimes(1);
    expect(updateTrainer).toHaveBeenCalledWith('t1', { 'discovered.hb-foe': true, 'discovered.hb-veil': true });
  });
});
