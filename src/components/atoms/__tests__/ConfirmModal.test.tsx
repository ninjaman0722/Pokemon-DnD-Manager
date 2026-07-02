import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmModal } from '../ConfirmModal';

describe('ConfirmModal Atom Component', () => {
  it('renders nothing when isOpen is false', () => {
    const handleClose = vi.fn();
    const handleConfirm = vi.fn();
    render(
      <ConfirmModal 
        isOpen={false} 
        onClose={handleClose} 
        onConfirm={handleConfirm} 
        message="Are you sure?" 
      />
    );
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument();
  });

  it('renders correctly and handles confirmation and cancellation', async () => {
    const handleClose = vi.fn();
    const handleConfirm = vi.fn();

    render(
      <ConfirmModal 
        isOpen={true} 
        onClose={handleClose} 
        onConfirm={handleConfirm} 
        title="Delete Item" 
        message="Are you sure?"
        confirmText="Yes, delete it"
        cancelText="No, keep it"
      />
    );

    expect(screen.getByText('Delete Item')).toBeInTheDocument();
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();

    const cancelButton = screen.getByRole('button', { name: /no, keep it/i });
    const confirmButton = screen.getByRole('button', { name: /yes, delete it/i });

    expect(cancelButton).toBeInTheDocument();
    expect(confirmButton).toBeInTheDocument();

    // Test cancel
    await userEvent.click(cancelButton);
    expect(handleClose).toHaveBeenCalledTimes(1);

    // Test confirm
    await userEvent.click(confirmButton);
    expect(handleConfirm).toHaveBeenCalledTimes(1);
    expect(handleClose).toHaveBeenCalledTimes(2); // Confirm triggers onConfirm then onClose
  });

  it('applies dangerous variant classes when isDangerous is true', () => {
    const handleClose = vi.fn();
    const handleConfirm = vi.fn();

    render(
      <ConfirmModal 
        isOpen={true} 
        onClose={handleClose} 
        onConfirm={handleConfirm} 
        message="Are you sure?"
        isDangerous={true}
      />
    );

    const titleElement = screen.getAllByText('Confirm')[0];
    expect(titleElement.className).toContain('text-[var(--color-hp-low)]');
  });
});
