import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { AlertModal } from '../AlertModal';

describe('AlertModal Atom Component', () => {
  it('renders nothing when isOpen is false', () => {
    const handleClose = vi.fn();
    render(<AlertModal isOpen={false} onClose={handleClose} message="This is an alert!" />);
    expect(screen.queryByText('This is an alert!')).not.toBeInTheDocument();
  });

  it('renders title, message, and calls onClose when OK is clicked', async () => {
    const handleClose = vi.fn();
    render(<AlertModal isOpen={true} onClose={handleClose} title="Custom Title" message="This is an alert!" />);
    
    expect(screen.getByText('Custom Title')).toBeInTheDocument();
    expect(screen.getByText('This is an alert!')).toBeInTheDocument();

    const okButton = screen.getByRole('button', { name: /ok/i });
    await userEvent.click(okButton);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
