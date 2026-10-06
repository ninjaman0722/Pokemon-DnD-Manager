import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Slider } from '../Slider';

describe('Slider Atom Component', () => {
  it('reports the new number through onChange', () => {
    const onChange = vi.fn();
    render(<Slider min={0} max={100} value={10} onChange={onChange} color="var(--color-primary)" aria-label="Level" />);
    fireEvent.change(screen.getByRole('slider', { name: 'Level' }), { target: { value: 42 } });
    expect(onChange).toHaveBeenCalledWith(42);
  });

  it('is disabled when asked', () => {
    const { container } = render(<Slider variant="bar" min={0} max={100} value={10} onChange={() => {}} color="var(--color-hp-high)" disabled aria-label="HP" />);
    expect(container.querySelector('input[type="range"]')).toBeDisabled();
  });
});
