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

  const renderComponent = (isPlayerView = true, hpHealers: any[] = [], opts: { hp?: number; maxHp?: number; status?: string; cures?: any[] } = {}) => {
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
        status={opts.status ?? "None"}
        setStatus={setStatusMock}
        heldItem=""
        setHeldItem={setHeldItemMock}
        currentHp={opts.hp ?? 35}
        setCurrentHp={setCurrentHpMock}
        currentStats={opts.maxHp ? { hp: opts.maxHp } : currentStats}
        hpHealers={hpHealers}
        statusCures={opts.cures ?? []}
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
    renderComponent(true, [{ id: 'potion', name: 'potion', quantity: 1 }, { id: 'super-potion', name: 'super-potion', quantity: 2 }], { hp: 10 });
    expect(screen.getByRole('option', { name: 'Potion (x1)' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Super Potion (x2)' })).toBeDefined();
  });
  // OUTSIDE.md 6.1-6.3: the summary runs the items' on_bag_use rules (data/items.ts, Gen 7+ values), as in battle
  it('heals by the item data: Super Potion 60, Hyper Potion 120; PP and repel items are not offered as healers', () => {
    const bag = ['super-potion', 'hyper-potion', 'max-ether', 'pp-max', 'super-repel'].map(id => ({ id, name: id, quantity: 1 }));
    renderComponent(true, bag, { hp: 10, maxHp: 200 });
    const options = screen.getAllByRole('option').map(o => o.textContent);
    expect(options).toEqual(expect.arrayContaining(['Super Potion (x1)', 'Hyper Potion (x1)']));
    expect(options.some(o => /Ether|Pp Max|PP Max|Repel/i.test(o || ''))).toBe(false);
    fireEvent.change(screen.getByLabelText('Use a healing item'), { target: { value: 'super-potion' } });
    expect(setCurrentHpMock).toHaveBeenCalledWith(70);
    fireEvent.change(screen.getByLabelText('Use a healing item'), { target: { value: 'hyper-potion' } });
    expect(setCurrentHpMock).toHaveBeenCalledWith(130);
  });

  it('offers Revive (PokéAPI category revival) on a fainted Pokémon', () => {
    renderComponent(true, [{ id: 'revive', name: 'revive', quantity: 1, category: 'revival' }, { id: 'potion', name: 'potion', quantity: 1 }], { hp: 0, maxHp: 200 });
    expect(screen.getByRole('option', { name: 'Revive (x1)' })).toBeDefined();
    expect(screen.queryByRole('option', { name: 'Potion (x1)' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Use a healing item'), { target: { value: 'revive' } });
    expect(setCurrentHpMock).toHaveBeenCalledWith(100);
  });

  it('the status picker offers only the items that cure the current status (an Antidote does not cure sleep)', () => {
    const cures = ['antidote', 'awakening', 'full-heal'].map(id => ({ id, name: id, quantity: 1, category: 'status-cures' }));
    renderComponent(true, [], { hp: 20, maxHp: 35, status: 'Asleep', cures });
    const options = screen.getAllByRole('option').map(o => o.textContent);
    expect(options).toEqual(expect.arrayContaining(['Use Awakening', 'Use Full Heal']));
    expect(options).not.toContain('Use Antidote');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'item:awakening' } });
    expect(setStatusMock).toHaveBeenCalledWith('None');
    expect(setConsumedItemsMock).toHaveBeenCalled();
  });
});