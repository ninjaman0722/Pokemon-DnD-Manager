import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Textarea } from '../Textarea';

describe('Textarea Atom Component', () => {
  it('renders textarea with placeholder and updates value', async () => {
    const handleChange = vi.fn();
    render(<Textarea placeholder="Describe items" onChange={handleChange} />);

    const textarea = screen.getByPlaceholderText('Describe items') as HTMLTextAreaElement;
    expect(textarea).toBeInTheDocument();

    await userEvent.type(textarea, 'Rare candy description');
    expect(textarea.value).toBe('Rare candy description');
    expect(handleChange).toHaveBeenCalled();
  });
});
