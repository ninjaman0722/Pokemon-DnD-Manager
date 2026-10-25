// The move picker: campaign bans stop learning (TARGET.md Decision 4; OUTSIDE.md 3.7), and players can't pick a
// level-up move above their Pokémon's level (OUTSIDE.md 3.1); the DM still can.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PokemonMovesTab } from '../PokemonMovesTab';

const renderTab = (isPlayerView: boolean, isBanned?: (id: string) => boolean) => render(
  <PokemonMovesTab moveset={['', '', '', '']} setMoveset={vi.fn()} moveDetails={[]} selectingMoveSlot={0} setSelectingMoveSlot={vi.fn()}
    learnerTab="LEVEL" setLearnerTab={vi.fn()} isFetchingLearnset={false} level={10}
    learnset={{ levelUp: [{ level: 1, name: 'thunder-shock' }, { level: 5, name: 'growl' }, { level: 26, name: 'thunderbolt' }], machine: [], egg: [], tutor: [] }}
    handleLearnMove={vi.fn()} availableMovesFromTMs={[]} tmMoves={[]} isPlayerView={isPlayerView} learnedMoves={[]} isBanned={isBanned} />
);
const row = (name: string) => screen.getByText(name).closest('button') as HTMLButtonElement;

describe('PokemonMovesTab', () => {
  it('a banned move is shown as Banned and cannot be picked, by the DM either', () => {
    renderTab(false, id => id === 'growl');
    expect(row('Growl').disabled).toBe(true);
    expect(screen.getByText('Banned')).toBeDefined();
    expect(row('Thunder Shock').disabled).toBe(false);
  });
  it('players cannot pick a level-up move above the level; the DM can', () => {
    renderTab(true);
    expect(row('Thunderbolt').disabled).toBe(true);
    expect(row('Growl').disabled).toBe(false);
  });
  it('the DM can still pick it', () => {
    renderTab(false);
    expect(row('Thunderbolt').disabled).toBe(false);
  });
});
