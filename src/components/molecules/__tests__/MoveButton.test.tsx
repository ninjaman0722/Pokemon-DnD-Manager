import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { MoveButton } from '../MoveButton';

const tackle = { id: 'tackle', name: 'Tackle', type: 'Normal', pp: 35, category: 'physical', power: 40 };

describe('MoveButton Molecule Component', () => {
  it('renders Empty Slot card when moveId is null', () => {
    render(<MoveButton moveId={null} />);
    expect(screen.getByText('Empty Slot')).toBeInTheDocument();
  });

  it('shows the move id as loading until the parent passes moveData', () => {
    render(<MoveButton moveId="tackle" />);
    expect(screen.getByText('tackle')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders the move data it is given', () => {
    render(<MoveButton moveId="tackle" moveData={tackle} />);
    expect(screen.getByText('Tackle')).toBeInTheDocument();
    expect(screen.getByText('Normal')).toBeInTheDocument();
    expect(screen.getByText('PP 35')).toBeInTheDocument();
    expect(screen.getByText('40 PWR')).toBeInTheDocument();
  });

  it('calls onClick handler when clicked', async () => {
    const handleClick = vi.fn();
    render(<MoveButton moveId="tackle" moveData={tackle} onClick={handleClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
