import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SpreadTargetPicker } from '../SpreadTargetPicker';

const targets = [{ id: 'b', name: 'pidgey' }, { id: 'f', name: 'rattata' }, { id: 'g', name: 'zubat' }];

describe('SpreadTargetPicker (TARGET.md Decision 12: the DM unticks spread targets out of range)', () => {
  it('shows every legal target, how many it hits, and the spread note when more than one is ticked', () => {
    render(<SpreadTargetPicker targets={targets} selected={['b', 'f', 'g']} onChange={() => {}} />);
    expect(screen.getByText('Hits 3 of 3 in range (spread: 0.75 each)')).toBeDefined();
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true']);
  });
  it('a tap unticks a target (and ticks it back); one left = no spread note', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SpreadTargetPicker targets={targets} selected={['b', 'f', 'g']} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Untick Rattata'));
    expect(onChange).toHaveBeenLastCalledWith(['b', 'g']);
    rerender(<SpreadTargetPicker targets={targets} selected={['g']} onChange={onChange} />);
    expect(screen.getByText('Hits 1 of 3 in range')).toBeDefined();
    fireEvent.click(screen.getByLabelText('Tick Pidgey'));
    expect(onChange).toHaveBeenLastCalledWith(['g', 'b']);
  });
});
