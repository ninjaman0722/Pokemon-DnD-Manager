import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditPokemonProfile } from '../EditPokemonProfile';

describe('EditPokemonProfile', () => {
  const dummyPokemon: any = {
    id: 'p1',
    name: 'pikachu',
    sprite_url: 'url_pika',
    sprites: {},
    types: ['Electric'],
    current_hp: 35,
    max_hp: 35
  };

  const currentStats = { hp: 35 };

  let setNicknameMock: any;
  let setLevelMock: any;
  let setFriendshipMock: any;
  let setGenderMock: any;
  let setIsShinyMock: any;
  let setPokeballMock: any;
  let setStatusMock: any;
  let setHeldItemMock: any;
  let setCurrentHpMock: any;
  let setConsumedItemsMock: any;
  let setIsEvolutionWizardOpenMock: any;
  let onCloseMock: any;

  beforeEach(() => {
    setNicknameMock = vi.fn();
    setLevelMock = vi.fn();
    setFriendshipMock = vi.fn();
    setGenderMock = vi.fn();
    setIsShinyMock = vi.fn();
    setPokeballMock = vi.fn();
    setStatusMock = vi.fn();
    setHeldItemMock = vi.fn();
    setCurrentHpMock = vi.fn();
    setConsumedItemsMock = vi.fn();
    setIsEvolutionWizardOpenMock = vi.fn();
    onCloseMock = vi.fn();
  });

  const renderComponent = (isPlayerView = true, hpHealers: any[] = []) => {
    return render(
      <EditPokemonProfile
        pokemon={dummyPokemon}
        isPlayerView={isPlayerView}
        canEvolve={true}
        setIsEvolutionWizardOpen={setIsEvolutionWizardOpenMock}
        onClose={onCloseMock}
        nickname="Sparky"
        setNickname={setNicknameMock}
        level={5}
        setLevel={setLevelMock}
        friendship={70}
        setFriendship={setFriendshipMock}
        gender="Male"
        setGender={setGenderMock}
        genderOptions={['Male', 'Female']}
        isShiny={false}
        setIsShiny={setIsShinyMock}
        pokeball="poke-ball"
        setPokeball={setPokeballMock}
        status="None"
        setStatus={setStatusMock}
        heldItem=""
        setHeldItem={setHeldItemMock}
        currentHp={35}
        setCurrentHp={setCurrentHpMock}
        currentStats={currentStats}
        hpHealers={hpHealers}
        statusCures={[]}
        allItems={['leftovers', 'oran-berry']}
        allItemsList={['leftovers', 'oran-berry']}
        consumedItems={{}}
        setConsumedItems={setConsumedItemsMock}
      />
    );
  };

  it('renders player view correctly', () => {
    renderComponent(true);
    expect(screen.getByDisplayValue('Sparky')).toBeDefined();
    expect(screen.getByText('Level').nextSibling?.textContent).toBe('5');
    expect(screen.getByText('70')).toBeDefined(); // Friendship
    expect(screen.getByText('Evolve')).toBeDefined();
  });

  it('renders DM/advanced view correctly', () => {
    renderComponent(false);
    expect(screen.getByDisplayValue('Sparky')).toBeDefined();
    expect(screen.getByDisplayValue('5')).toBeDefined(); // Level input
    expect(screen.getByDisplayValue('70')).toBeDefined(); // Friendship input
    expect(screen.getByText('♂ Male')).toBeDefined(); // Gender select
  });

  it('calls setNickname when nickname changes', () => {
    renderComponent(true);
    const input = screen.getByDisplayValue('Sparky');
    fireEvent.change(input, { target: { value: 'Pika' } });
    expect(setNicknameMock).toHaveBeenCalledWith('Pika');
  });

  it('calls setIsEvolutionWizardOpen when Evolve is clicked', () => {
    renderComponent(true);
    const evolveButton = screen.getByText('Evolve');
    fireEvent.click(evolveButton);
    expect(setIsEvolutionWizardOpenMock).toHaveBeenCalledWith(true);
  });
  it('lists healing items by display name, not their id', () => {
    renderComponent(true, [{ id: 'potion', name: 'potion', quantity: 1 }, { id: 'super-potion', name: 'super-potion', quantity: 2 }]);
    expect(screen.getByRole('option', { name: 'Potion (x1)' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Super Potion (x2)' })).toBeDefined();
  });
});