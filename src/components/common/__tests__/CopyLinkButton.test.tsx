import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CopyLinkButton } from '../CopyLinkButton';

describe('CopyLinkButton', () => {
  it('writes origin + path to the clipboard and shows the toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    render(<CopyLinkButton path="/join/camp123" label="Copy invite link" toastMessage="Invite link copied" />);
    fireEvent.click(screen.getByRole('button', { name: /copy invite link/i }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/join/camp123`));
    expect(await screen.findByText('Invite link copied')).toBeInTheDocument();
  });
});
