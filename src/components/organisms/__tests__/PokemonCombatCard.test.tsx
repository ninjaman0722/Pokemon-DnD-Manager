import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PokemonCombatCard, type Combatant } from '../PokemonCombatCard';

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
    moveset: ['tackle'],
    // The page loads move data (useMoveDetails) and passes it on the combatant
    moves_details: { tackle: { name: 'tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 35 } }
  } as unknown as Combatant;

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
    expect(screen.getByText(/Benched/)).toBeDefined();
    expect(screen.getByText(/pikachu/i)).toBeDefined();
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

  it('shows a move whose data failed to load as failed, never as a stand-in move (CLEANUP_PLAN answer 4)', async () => {
    const unloaded = { ...dummyCombatant, moves_details: {} } as any;
    await act(async () => {
      render(<PokemonCombatCard combatant={unloaded} allTargets={[]} onUpdate={onUpdateMock} onActionTriggered={onActionTriggeredMock} isBenched={false} failedMoves={['tackle']} />);
    });
    await act(async () => { screen.getByTestId('action-button').click(); });
    expect(screen.getByText('Failed to load')).toBeDefined();
    expect(screen.queryByTestId('move-tackle')).toBeNull();
  });

  it("lists a transformed Pokémon's copied moves, not its own moveset (PS sim/pokemon.ts transformInto)", async () => {
    const transformed = { ...dummyCombatant, original_moves_details: dummyCombatant.moves_details, moves_details: { 'flamethrower': { name: 'flamethrower', type: 'fire', category: 'special', power: 90, accuracy: 100, pp: 5 } } } as any;
    await act(async () => {
      render(<PokemonCombatCard combatant={transformed} allTargets={[]} onUpdate={onUpdateMock} onActionTriggered={onActionTriggeredMock} isBenched={false} />);
    });
    await act(async () => { screen.getByTestId('action-button').click(); });
    expect(screen.getByTestId('move-flamethrower')).toBeDefined();
    expect(screen.queryByTestId('move-tackle')).toBeNull();
  });
  it('shows a badge for each of its statuses (each badge used to repeat the first one)', () => {
    const both = { ...dummyCombatant, status_conditions: [{ type: 'Burned', turns_active: 0 }, { type: 'Confused', turns_active: 0 }] } as unknown as Combatant;
    render(<PokemonCombatCard combatant={both} allTargets={[]} onUpdate={onUpdateMock} onActionTriggered={onActionTriggeredMock} isBenched={false} />);
    // StatusTag shows the 3-letter code with the full name as its label (SYSTEM.md §6).
    expect(screen.getByLabelText('Burned')).toHaveTextContent('BRN');
    expect(screen.getByLabelText('Confused')).toHaveTextContent('CNF');
  });
  it('stat-stage chips use full short labels and AA text (--text-core), the colour only on the arrow', async () => {
    const staged = { ...dummyCombatant, stat_stages: { attack: -1, 'special-attack': 2 } } as unknown as Combatant;
    await act(async () => {
      render(<PokemonCombatCard combatant={staged} allTargets={[]} onUpdate={onUpdateMock} onActionTriggered={onActionTriggeredMock} isBenched={false} />);
    });
    const atk = screen.getByTitle('Atk −1');
    expect(atk).toHaveTextContent('Atk −1');
    expect(screen.getByTitle('SpA +2')).toHaveTextContent('SpA +2');
    // red text on a red-hued theme failed AA: the chip text is the Tag's --text-core
    expect(atk.className).toContain('text-[var(--text-core)]');
    expect(atk.className).not.toContain('color-danger');
    expect(screen.getByLabelText('Reset Atk stage')).toBeDefined();
  });
});
