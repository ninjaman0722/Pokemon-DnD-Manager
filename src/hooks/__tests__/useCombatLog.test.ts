import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateSession } from '../../firebase/db';
import { useCombatLog } from '../useCombatLog';

vi.mock('../../firebase/db', () => ({ updateSession: vi.fn(() => Promise.resolve()) }));

describe('useCombatLog (the DM combat log saved with the battle session)', () => {
  beforeEach(() => vi.mocked(updateSession).mockClear());

  it('reads the saved log once the session loads, and writes nothing before that', () => {
    const { result, rerender } = renderHook(({ session }) => useCombatLog('room1', session), { initialProps: { session: null as any } });
    expect(result.current.actionLog).toEqual([]);
    expect(updateSession).not.toHaveBeenCalled();
    rerender({ session: { action_log: [{ time: '10:00', text: 'old line' }] } });
    expect(result.current.actionLog).toEqual([{ time: '10:00', text: 'old line' }]);
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('adds a batch in the order it happened, above older batches (a switch-in line, then its Intimidate), and saves it', () => {
    const { result } = renderHook(() => useCombatLog('room1', { action_log: [{ time: '10:00', text: 'old line' }] }));
    act(() => result.current.addLog(['🚀 Gyarados was sent out to replace Pidgey!', "Gyarados's Intimidate cut Rattata's Attack!"]));
    const texts = result.current.actionLog.map(e => e.text);
    expect(texts).toEqual(['🚀 Gyarados was sent out to replace Pidgey!', "Gyarados's Intimidate cut Rattata's Attack!", 'old line']);
    expect(updateSession).toHaveBeenLastCalledWith('room1', { action_log: result.current.actionLog });
  });
});
