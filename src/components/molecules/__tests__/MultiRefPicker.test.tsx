// IDS_PLAN 3c: the multi-ref picker of a list rule param (status_choices, except_abilities, custom_move_names,
// check_turn_move.move): pick by name, store the ids, remove one with its button.
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import MultiRefPicker from '../MultiRefPicker';

describe('MultiRefPicker', () => {
  it('adds a picked id, shows ids by name, removes one, and never stores typed text for a PokéAPI kind', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<MultiRefPicker value={['soundproof']} onChange={onChange} sourceList={['soundproof', 'good-as-gold', 'static']} placeholder="Add ability" />);
    expect(screen.getByRole('button', { name: 'Remove Soundproof' })).toBeDefined();
    const input = screen.getByPlaceholderText('Add ability');
    await userEvent.type(input, 'good as');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['soundproof', 'good-as-gold']);
    rerender(<MultiRefPicker value={['soundproof', 'good-as-gold']} onChange={onChange} sourceList={['soundproof', 'good-as-gold', 'static']} placeholder="Add ability" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Soundproof' }));
    expect(onChange).toHaveBeenLastCalledWith(['good-as-gold']);
    onChange.mockClear();
    await userEvent.type(screen.getByPlaceholderText('Add ability'), 'Not An Ability');
    await userEvent.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('an engine-named kind (statuses) also takes a typed engine name', async () => {
    const onChange = vi.fn();
    render(<MultiRefPicker value={[]} onChange={onChange} sourceList={['Burn']} idsOnly={false} placeholder="Add status" />);
    await userEvent.type(screen.getByPlaceholderText('Add status'), 'Partially Trapped');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['Partially Trapped']);
  });
});
