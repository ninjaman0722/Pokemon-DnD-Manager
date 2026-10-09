import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PokemonCombatCard, type Combatant } from '../PokemonCombatCard';

// Mock fetchMoveData since it's called in useEffect
vi.mock('../../../utils/pokeApi', () => ({
  fetchMoveData: vi.fn().mockResolvedValue({
    name: 'tackle',
    type: 'normal',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 35
  })
}));

describe('PokemonCombatCard', () => {
  const dummyCombatant: Combatant = {
    id: 'c1',
    side: 'player',
    initiative: 10,
    name: 'pikachu',
    nickname: 'Sparky',
    sprite_url: 'url_pika',
    is_shiny: false,
    gender: 'Male',
    current_hp: 35,
    max_hp: 35,
    level: 5,
    sprites: {},
    moveset: ['tackle']
  } as Combatant;

  const onUpdateMock = vi.fn();
  const onActionTriggeredMock = vi.fn();

  it('renders benched state correctly', async () => {
    await act(async () => {
      render(
        <PokemonCombatCard
          combatant={dummyCombatant}
          allTargets={[]}
          onUpdate={onUpdateMock}
          onActionTriggered={onActionTriggeredMock}
          isBenched={true}
        />
      );
    });
    expect(screen.getByText(/BENCHED/)).toBeDefined();
    expect(screen.getByText(/pikachu/)).toBeDefined();
  });

  it('renders active state correctly', async () => {
    await act(async () => {
      render(
        <PokemonCombatCard
          combatant={dummyCombatant}
          allTargets={[]}
          onUpdate={onUpdateMock}
          onActionTriggered={onActionTriggeredMock}
          isBenched={false}
        />
      );
    });
    
    // Check HP and Action button
    expect(screen.getByText((_, element) => element?.textContent === '35 / 35')).toBeDefined();
    expect(screen.getByTestId('action-button')).toBeDefined();
  });
  it('greys out a move the Pokémon cannot pick (PS onDisableMove: Disable; Throat Chop / Taunt via disabledMoveReason)', async () => {
    const disabled = { ...dummyCombatant, status_conditions: [{ type: 'Disabled', move: 'tackle', is_volatile: true }] } as any;
    await act(async () => {
      render(<PokemonCombatCard combatant={disabled} allTargets={[]} onUpdate={onUpdateMock} onActionTriggered={onActionTriggeredMock} isBenched={false} />);
    });
    await act(async () => { screen.getByTestId('action-button').click(); });
    const move = await screen.findByTestId('move-tackle');
    expect((move as HTMLButtonElement).disabled).toBe(true);
    expect(move.textContent).toContain('Disabled');
  });
});
