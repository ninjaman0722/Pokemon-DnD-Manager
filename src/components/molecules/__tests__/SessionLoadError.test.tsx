import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SessionLoadError } from '../SessionLoadError';

describe('SessionLoadError', () => {
  it('names what failed, shows the error and leaves through onLeave', () => {
    const onLeave = vi.fn();
    render(<SessionLoadError error={new Error('permission-denied')} source="VTT session" onLeave={onLeave} />);
    expect(screen.getByText('Connection Failed')).toBeInTheDocument();
    expect(screen.getByText(/Failed to synchronize with the VTT session database/)).toBeInTheDocument();
    expect(screen.getByText('permission-denied')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Return to Lobby'));
    expect(onLeave).toHaveBeenCalledOnce();
  });
});
