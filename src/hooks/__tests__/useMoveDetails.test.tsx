import { renderHook, waitFor, act, render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useMoveDetails } from '../useMoveDetails';
import { MoveLoadError } from '../../components/molecules/MoveLoadError';

const fetchMoveData = vi.fn(async (name: string, _campaignId?: string): Promise<any> => {
  if (name === 'surf') throw new Error('404 Not Found');
  return { name, type: 'normal', power: 40 };
});
vi.mock('../../utils/pokeApi/moves', () => ({ fetchMoveData: (name: string, campaignId?: string) => fetchMoveData(name, campaignId) }));

describe('useMoveDetails (CLEANUP_PLAN 2.11, answer 4)', () => {
  it('loads each move once with the campaign, and reports a failed one instead of faking it', async () => {
    const { result } = renderHook(() => useMoveDetails(['tackle', 'surf', 'tackle'], 'camp1'));
    await waitFor(() => expect(Object.keys(result.current.failed)).toEqual(['surf']));
    expect(result.current.details).toEqual({ tackle: { name: 'tackle', type: 'normal', power: 40 } });
    expect(result.current.failed.surf).toBe('404 Not Found');
    expect(fetchMoveData).toHaveBeenCalledWith('tackle', 'camp1');
    expect(fetchMoveData.mock.calls.filter(([n]) => n === 'tackle')).toHaveLength(1);
  });

  it('retry loads a move that failed before', async () => {
    fetchMoveData.mockClear();
    const { result } = renderHook(() => useMoveDetails(['surf'], 'camp1'));
    await waitFor(() => expect(result.current.failed.surf).toBeDefined());
    fetchMoveData.mockImplementationOnce(async (name: string) => ({ name, type: 'water', power: 90 }));
    await act(async () => { result.current.retry(); });
    await waitFor(() => expect(result.current.details.surf?.power).toBe(90));
    expect(result.current.failed).toEqual({});
  });
});

describe('MoveLoadError', () => {
  it('names the moves that failed and offers a retry; renders nothing when all loaded', () => {
    const onRetry = vi.fn();
    const { container, rerender } = render(<MoveLoadError failed={{ 'ice-beam': 'Network error' }} onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toContain('ice beam');
    expect(screen.getByRole('alert').textContent).toContain('Network error');
    fireEvent.click(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalled();
    rerender(<MoveLoadError failed={{}} onRetry={onRetry} />);
    expect(container.innerHTML).toBe('');
  });
});
