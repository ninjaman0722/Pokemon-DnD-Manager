import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Select } from '../Select';

describe('Select Atom Component', () => {
  it('renders select with default native options correctly', async () => {
    const handleChange = vi.fn();
    render(
      <Select defaultValue="a" onChange={handleChange}>
        <option value="a">Option A</option>
        <option value="b">Option B</option>
      </Select>
    );

    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('a');

    await userEvent.selectOptions(select, 'b');
    expect(select.value).toBe('b');
    expect(handleChange).toHaveBeenCalled();
  });
});
