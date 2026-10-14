import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { BattleSideColumn } from '../BattleSideColumn';

vi.mock('../../PokemonCombatCard', () => ({
  PokemonCombatCard: ({ combatant, isBenched, onDeploy, selectedLabel }: any) => (
    <div data-testid={`card-${combatant.id}`}>
      {combatant.name} {isBenched ? 'benched' : 'active'} {selectedLabel}
      {isBenched && <button onClick={() => onDeploy(combatant.id)}>Deploy {combatant.name}</button>}
    </div>
  )
}));

const mon = (id: string): any => ({ id, name: id, side: 'opponent', current_hp: 10, max_hp: 10 });

describe('BattleSideColumn (CLEANUP_PLAN 2.13)', () => {
  it("shows the side's header, its field conditions, its Pokémon on the field and its bench", () => {
    const onDeploy = vi.fn(async () => {});
    render(<BattleSideColumn side="opponent" fieldText="Hazards: Spikes ×2" active={[mon('a')]} bench={[mon('b')]} allCombatants={[mon('a'), mon('b')]}
      activeCardProps={() => ({ allTargets: [], onActionTriggered: () => {}, onUpdate: async () => {}, selectedLabel: '2 HITS' })}
      onUpdate={async () => {}} onDeploy={onDeploy} />);
    expect(screen.getByText('Enemies')).toBeDefined();
    expect(screen.getByText('Hazards: Spikes ×2')).toBeDefined();
    expect(screen.getByTestId('card-a').textContent).toContain('active 2 HITS');
    expect(screen.getByTestId('card-b').textContent).toContain('benched');
    fireEvent.click(screen.getByText('Deploy b'));
    expect(onDeploy).toHaveBeenCalledWith('b');
  });

  it('has no bench section when nobody is benched', () => {
    render(<BattleSideColumn side="player" fieldText="Hazards: None" active={[]} bench={[]} allCombatants={[]}
      activeCardProps={() => ({ allTargets: [], onActionTriggered: () => {}, onUpdate: async () => {} })} onUpdate={async () => {}} onDeploy={async () => {}} />);
    expect(screen.getByText('Player Party')).toBeDefined();
    expect(screen.queryByText('Teammates on Bench')).toBeNull();
  });
});
