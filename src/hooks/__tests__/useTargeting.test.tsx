import { renderHook, act } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useTargeting } from '../useTargeting';

const attacker = { id: 'me', moves_details: {} };

describe('useTargeting (CLEANUP_PLAN 2.12)', () => {
  it('a single-target move picks one target, a second tap un-picks it', () => {
    const { result } = renderHook(() => useTargeting());
    act(() => result.current.start(attacker, 'tackle', 'selected-pokemon', ['a', 'b'], []));
    act(() => result.current.pick('a'));
    expect(result.current.targeting.selectedIds).toEqual(['a']);
    act(() => result.current.pick('b'));
    expect(result.current.targeting.selectedIds).toEqual(['b']);
    act(() => result.current.pick('b'));
    expect(result.current.ready).toBe(false);
    act(() => result.current.pick('x')); // not a candidate
    expect(result.current.targeting.selectedIds).toEqual([]);
  });

  it('a spread move toggles each target', () => {
    const { result } = renderHook(() => useTargeting());
    act(() => result.current.start(attacker, 'surf', 'all-other-pokemon', ['a', 'b'], ['a', 'b']));
    act(() => result.current.pick('a'));
    expect(result.current.fightAction()).toEqual({ type: 'FIGHT', moveName: 'surf', targetIds: ['b'] });
  });

  it('a multi-hit move puts every hit on the tapped target, and the counters split them (Magic Missile rule)', () => {
    const { result } = renderHook(() => useTargeting());
    act(() => result.current.start(attacker, 'triple-dive', 'selected-pokemon', ['a', 'b'], []));
    expect(result.current.targeting.hits).toBe(3);
    act(() => result.current.pick('a'));
    expect(result.current.targeting.allocation).toEqual({ a: 3 });
    act(() => result.current.setAllocation({ a: 1, b: 1 }));
    expect(result.current.ready).toBe(false);
    act(() => result.current.setAllocation({ a: 1, b: 2 }));
    expect(result.current.ready).toBe(true);
    expect(result.current.fightAction()).toEqual({ type: 'FIGHT', moveName: 'triple-dive', targetIds: ['a', 'b'], hitAllocation: { a: 1, b: 2 } });
    act(() => result.current.reset());
    expect(result.current.targeting.isActive).toBe(false);
  });
});
