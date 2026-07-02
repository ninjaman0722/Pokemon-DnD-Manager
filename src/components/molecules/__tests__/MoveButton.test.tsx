import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MoveButton } from '../MoveButton';
import { fetchMoveData } from '../../../utils/pokeApi';

vi.mock('../../../utils/pokeApi', () => ({
  fetchMoveData: vi.fn(),
}));

describe('MoveButton Molecule Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Empty Slot card when moveId is null', () => {
    render(<MoveButton moveId={null} />);
    expect(screen.getByText('Empty Slot')).toBeInTheDocument();
  });

  it('renders loading button initially while fetching', async () => {
    // Return a promise that doesn't resolve immediately
    vi.mocked(fetchMoveData).mockReturnValue(new Promise(() => {}));

    render(<MoveButton moveId="tackle" />);
    expect(screen.getByText('tackle')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders move data when fetched successfully', async () => {
    vi.mocked(fetchMoveData).mockResolvedValue({
      id: 'tackle',
      name: 'Tackle',
      type: 'Normal',
      pp: 35,
      category: 'physical',
      power: 40,
      accuracy: 100,
      effect_text: 'Deals damage.',
      target: 'target',
      triggers: [],
    });

    render(<MoveButton moveId="tackle" />);

    // Wait for the dynamic import and resolve to complete
    await waitFor(() => {
      expect(screen.getByText('Tackle')).toBeInTheDocument();
    });

    expect(screen.getByText('Normal')).toBeInTheDocument();
    expect(screen.getByText('PP 35')).toBeInTheDocument();
    expect(screen.getByText('40 PWR')).toBeInTheDocument();
  });

  it('calls onClick handler when clicked', async () => {
    vi.mocked(fetchMoveData).mockResolvedValue({
      id: 'tackle',
      name: 'Tackle',
      type: 'Normal',
      pp: 35,
      category: 'physical',
      power: 40,
      accuracy: 100,
      effect_text: 'Deals damage.',
      target: 'target',
      triggers: [],
    });

    const handleClick = vi.fn();
    render(<MoveButton moveId="tackle" onClick={handleClick} />);

    await waitFor(() => {
      expect(screen.getByText('Tackle')).toBeInTheDocument();
    });

    const button = screen.getByRole('button');
    await userEvent.click(button);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
