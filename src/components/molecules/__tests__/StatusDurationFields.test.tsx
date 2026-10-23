import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { StatusDurationFields } from '../StatusDurationFields';
import type { StatusDuration } from '../../../engine/data/statuses';

const Harness = ({ onChange }: { onChange: (d: StatusDuration | undefined) => void }) => {
  const [value, setValue] = useState<StatusDuration | undefined>({ turns: 2 });
  return <StatusDurationFields value={value} onChange={(d) => { setValue(d); onChange(d); }} />;
};

describe('StatusDurationFields "More" fold (GAPS B5)', () => {
  it('is folded until opened, then writes the StatusDurations fields Yawn, Perish Song, Roost and Stockpile use', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.queryByLabelText('End status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /More/ }));
    fireEvent.change(screen.getByLabelText('Needs status'), { target: { value: 'Asleep' } });
    fireEvent.change(screen.getByLabelText('End status'), { target: { value: 'Asleep' } });
    fireEvent.change(screen.getByLabelText('Tick text'), { target: { value: '[name]: [turns] left' } });
    fireEvent.change(screen.getByLabelText('Removes type'), { target: { value: 'Flying' } });
    fireEvent.click(screen.getByLabelText(/faints when it runs out/));
    fireEvent.click(screen.getByLabelText(/isn't grounded/));
    fireEvent.click(screen.getByLabelText("Works on the Pokémon's last move"));
    fireEvent.change(screen.getByLabelText('Last move fail flag'), { target: { value: 'failencore' } });
    expect(onChange).toHaveBeenLastCalledWith({
      turns: 2, needs_status: 'Asleep', end_status: 'Asleep', tick_text: '[name]: [turns] left', removes_type: 'flying',
      end_faint: true, needs_airborne: true, last_move: { fail_flag: 'failencore' }
    });
  });

  it('turn adjustments and layers', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /More/ }));
    const num = (label: string, value: string) => {
      const el = screen.getByLabelText(label);
      fireEvent.change(el, { target: { value } });
      fireEvent.blur(el);
    };
    num('If acted', '1');
    num('If pending', '-1');
    num('Max layers', '3');
    num('Defense per layer', '1');
    num('Sp. Def per layer', '1');
    expect(onChange).toHaveBeenLastCalledWith({ turns: 2, if_acted: 1, if_pending: -1, max_layers: 3, layer_boosts: { defense: 1, 'special-defense': 1 } });
  });
});
