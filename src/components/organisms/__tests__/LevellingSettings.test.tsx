import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LevellingSettings } from '../LevellingSettings';
import { DEFAULT_LEVELLING, levellingOf } from '../../../utils/levelling';

describe('levellingOf', () => {
  it('defaults to milestone, party level 5, Exp. Share on', () => {
    expect(levellingOf(null)).toEqual({ levelling_mode: 'milestone', party_level: 5, exp_share: true });
    expect(levellingOf({ levelling_mode: 'bogus', party_level: 'x' })).toEqual(DEFAULT_LEVELLING);
  });
  it('reads stored values and clamps the party level to 1-100', () => {
    expect(levellingOf({ levelling_mode: 'party_level', party_level: 140, exp_share: false })).toEqual({ levelling_mode: 'party_level', party_level: 100, exp_share: false });
    expect(levellingOf({ levelling_mode: 'xp', party_level: 20 }).levelling_mode).toBe('xp');
  });
});

describe('LevellingSettings', () => {
  it('shows the mode and reports changes; the party level field shows only in party level mode', () => {
    const onChange = vi.fn();
    const { rerender } = render(<LevellingSettings value={DEFAULT_LEVELLING} onChange={onChange} />);
    expect((screen.getByLabelText('Levelling mode') as HTMLSelectElement).value).toBe('milestone');
    expect(screen.queryByLabelText('Party level')).toBeNull();
    fireEvent.change(screen.getByLabelText('Levelling mode'), { target: { value: 'party_level' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_LEVELLING, levelling_mode: 'party_level' });
    rerender(<LevellingSettings value={{ ...DEFAULT_LEVELLING, levelling_mode: 'party_level', party_level: 20 }} onChange={onChange} />);
    expect((screen.getByLabelText('Party level') as HTMLInputElement).value).toBe('20');
    rerender(<LevellingSettings value={{ ...DEFAULT_LEVELLING, levelling_mode: 'xp' }} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText(/Exp. Share/));
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_LEVELLING, levelling_mode: 'xp', exp_share: false });
  });
});
