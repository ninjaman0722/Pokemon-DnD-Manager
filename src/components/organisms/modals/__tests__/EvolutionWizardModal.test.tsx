import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EvolutionWizardModal from '../EvolutionWizardModal';
import { fetchEvolutionOptions } from '../../../../utils/pokeApi/evolution';
import { fetchPokemonData, fetchPokemonLearnset } from '../../../../utils/pokeApi/pokemon';

vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionOptions: vi.fn() }));
vi.mock('../../../../utils/pokeApi/pokemon', () => ({ fetchPokemonData: vi.fn(), fetchPokemonLearnset: vi.fn(async () => ({ levelUp: [], machine: [], egg: [], tutor: [] })) }));

describe('EvolutionWizardModal', () => {
  const dummyPokemon: any = {
    id: 'p1',
    name: 'pikachu',
    nickname: 'Sparky',
    species_id: 'pikachu',
    level: 25,
    campaign_id: 'camp1',
    current_hp: 50,
    max_hp: 50,
    used_items: ['thunder-stone'],
    friendship: 200,
    moveset: [],
    gender: 'Male'
  };

  let onCloseMock: any;
  let onEvolveMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    onCloseMock = vi.fn();
    onEvolveMock = vi.fn();
    
    (fetchEvolutionOptions as any).mockResolvedValue([
      {
        species: 'raichu',
        sprite_url: 'url_raichu',
        gender_rate: 4,
        has_gender_differences: true,
        conditions: [
          [
            { type: 'trigger', value: 'use-item' },
            { type: 'item', value: 'thunder stone' }
          ]
        ]
      }
    ]);
    
    (fetchPokemonData as any).mockResolvedValue({
      species_id: 'raichu',
      name: 'raichu',
      sprite_url: 'url_raichu',
      sprites: {},
      types: ['Electric'],
      base_stats: { hp: 60 },
      available_abilities: [],
      ability_id: 'static',
      height: 8,
      weight: 300,
      max_hp: 100
    });
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(<EvolutionWizardModal isOpen={false} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={dummyPokemon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    expect(container.innerHTML).toBe('');
  });

  it('fetches and displays evolution options', async () => {
    render(<EvolutionWizardModal isOpen={true} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={dummyPokemon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    
    expect(fetchEvolutionOptions).toHaveBeenCalledWith('pikachu', 'camp1');
    
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Evolve Sparky' })).toBeDefined();
    });
    
    expect(screen.getByText('Raichu')).toBeDefined();
    expect(screen.getByText('Use Thunder Stone')).toBeDefined();
    
    const evolveButton = screen.getByText('Evolve into Raichu');
    expect(evolveButton).toBeDefined();
  });

  it('can evolve pokemon and call onEvolve with new data', async () => {
    render(<EvolutionWizardModal isOpen={true} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={dummyPokemon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    
    await waitFor(() => {
      expect(screen.getByText('Evolve into Raichu')).toBeDefined();
    });
    
    const evolveButton = screen.getByText('Evolve into Raichu');
    
    await act(async () => {
      fireEvent.click(evolveButton);
    });
    
    expect(fetchPokemonData).toHaveBeenCalledWith('raichu', 25, 'camp1');
    
    expect(onEvolveMock.mock.calls[0][0]).toEqual(expect.objectContaining({
      species_id: 'raichu',
      name: 'raichu',
      nickname: 'Sparky',
      max_hp: 100,
      current_hp: 100
    }));
    
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('keeps the damage taken: current HP rises by the max HP gained (30/50 -> 80/100), not by the ratio', async () => {
    render(<EvolutionWizardModal isOpen={true} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={{ ...dummyPokemon, current_hp: 30 }} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    await waitFor(() => expect(screen.getByText('Evolve into Raichu')).toBeDefined());
    await act(async () => { fireEvent.click(screen.getByText('Evolve into Raichu')); });
    expect(onEvolveMock.mock.calls[0][0]).toEqual(expect.objectContaining({ max_hp: 100, current_hp: 80 }));
  });


  it('an evolution stone in the bag makes the evolution available; it is used up only on Evolve (OUTSIDE.md 4.5)', async () => {
    const trainer = { id: 't1', name: 'Ash', inventory: { 'thunder-stone': { id: 'thunder-stone', quantity: 1 } } };
    const fresh = { ...dummyPokemon, used_items: [] };
    render(<EvolutionWizardModal isOpen trainer={trainer} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={fresh} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    const button = await screen.findByRole('button', { name: /Evolve into Raichu/ });
    expect(onEvolveMock).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(button); });
    expect(onEvolveMock.mock.calls[0][1]).toEqual({ consumedItems: { 'thunder-stone': 1 } });
  });

  it('an evolution that needs a held item uses it up (Bulbapedia "Methods of Evolution": the item disappears on completion)', async () => {
    (fetchEvolutionOptions as any).mockResolvedValue([{ species: 'weavile', species_id: 'weavile', conditions: [[{ type: 'trigger', value: 'level-up' }, { type: 'held_item', value: 'razor-claw' }, { type: 'time_of_day', value: 'night' }]] }]);
    render(<EvolutionWizardModal isOpen onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={{ ...dummyPokemon, held_item_id: 'razor-claw' }} timeOfDay="night" weather="clear" gender="Male" isShiny={false} />);
    const weavile = await screen.findByRole('button', { name: /Evolve into Weavile/ });
    await act(async () => { fireEvent.click(weavile); });
    expect(onEvolveMock.mock.calls[0][0]).toMatchObject({ held_item_id: null });
  });


  it('offers the moves learned on evolving: Evolution moves (PokéAPI level 0) and the current level\'s (Bulbapedia "Evolution"; OUTSIDE.md 4.6)', async () => {
    (fetchPokemonLearnset as any).mockResolvedValue({ levelUp: [{ level: 0, name: 'air-slash' }, { level: 1, name: 'scratch' }, { level: 36, name: 'dragon-claw' }, { level: 46, name: 'flare-blitz' }], machine: [], egg: [], tutor: [] });
    (fetchEvolutionOptions as any).mockResolvedValue([{ species: 'charizard', species_id: 'charizard', conditions: [[{ type: 'trigger', value: 'level-up' }, { type: 'min_level', value: 36 }]] }]);
    const charmeleon = { ...dummyPokemon, species_id: 'charmeleon', name: 'charmeleon', level: 36, moveset: ['ember', 'scratch', null, null], learned_moves: ['ember', 'scratch'] };
    render(<EvolutionWizardModal isOpen onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={charmeleon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    expect(await screen.findByText(/Learns on evolving: Air Slash, Dragon Claw/)).toBeDefined();
    const button = await screen.findByRole('button', { name: /Evolve into Charizard/ });
    await act(async () => { fireEvent.click(button); });
    expect(fetchPokemonLearnset).toHaveBeenCalledWith('charizard', 'camp1');
    expect(onEvolveMock.mock.calls[0][0]).toMatchObject({ moveset: ['ember', 'scratch', 'air-slash', 'dragon-claw'], learned_moves: ['ember', 'scratch', 'air-slash', 'dragon-claw'] });
  });

  it('shows no options if conditions are not met', async () => {
    (fetchEvolutionOptions as any).mockResolvedValue([
      {
        species: 'raichu',
        conditions: [
          [
            { type: 'trigger', value: 'use-item' },
            { type: 'item', value: 'water stone' } // Pokemon didn't use water stone
          ]
        ]
      }
    ]);
    
    render(<EvolutionWizardModal isOpen={true} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={dummyPokemon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    
    await waitFor(() => {
      expect(screen.getByText('No available evolutions.')).toBeDefined();
    });
  });

  it('passes the new species\' weight, height and stats on, and keeps the ability slot (hidden stays hidden)', async () => {
    (fetchPokemonData as any).mockResolvedValue({ species_id: 'raichu', name: 'raichu', sprite_url: '', sprites: {}, types: ['Electric'],
      base_stats: { hp: 60 }, ability_id: 'static', height: 8, weight: 30, max_hp: 100,
      available_abilities: [{ name: 'static', is_hidden: false }, { name: 'lightning-rod', is_hidden: true }] });
    const hidden = { ...dummyPokemon, ability_id: 'lightning-rod', available_abilities: [{ name: 'static', is_hidden: false }, { name: 'lightning-rod', is_hidden: true }] };
    render(<EvolutionWizardModal isOpen={true} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={hidden} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    fireEvent.click(await screen.findByRole('button', { name: /Evolve into/i }));
    await waitFor(() => expect(onEvolveMock).toHaveBeenCalled());
    expect(onEvolveMock.mock.calls[0][0]).toMatchObject({ weight: 30, height: 8, max_hp: 100, current_hp: 100, ability_id: 'lightning-rod' });
  });

  it('a trade evolution shows "Traded" for the DM to tick; Evolve waits for it, and players are told to ask the DM (OUTSIDE.md 4.1)', async () => {
    (fetchEvolutionOptions as any).mockResolvedValue([{ species: 'machamp', species_id: 'machamp', sprite_url: '', gender_rate: 2, has_gender_differences: false,
      conditions: [[{ type: 'trigger', value: 'trade' }]] }]);
    const machoke = { ...dummyPokemon, species_id: 'machoke', name: 'machoke', nickname: 'machoke' };
    const { unmount } = render(<EvolutionWizardModal isOpen onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={machoke} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    const button = await screen.findByRole('button', { name: /Evolve into Machamp/ });
    expect(screen.queryByText('No requirements')).toBeNull();
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('DM confirms: Traded'));
    expect((button as HTMLButtonElement).disabled).toBe(false);
    unmount();
    render(<EvolutionWizardModal isOpen isDM={false} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={machoke} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    expect(await screen.findByText('Traded (ask your DM)')).toBeDefined();
    expect((screen.getByRole('button', { name: /Evolve into Machamp/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('evolving into a team-banned species is blocked (OUTSIDE.md 3.7)', async () => {
    render(<EvolutionWizardModal isOpen isBanned={(id) => id === 'raichu'} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={dummyPokemon} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
    const button = await screen.findByRole('button', { name: /Raichu is banned in this campaign/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
  describe('Nincada -> Ninjask also makes a Shedinja (Bulbapedia "Shedinja (Pokémon)": a free party slot and a spare Poké Ball; OUTSIDE.md 4.4)', () => {
    const nincada = { ...dummyPokemon, species_id: 'nincada', name: 'nincada', nickname: 'Nin', level: 20, nature: 'adamant', is_shiny: true,
      original_trainer: 'Ash', moveset: ['scratch', 'harden'], learned_moves: ['scratch', 'harden'], used_items: [] };
    const trainer = { id: 't1', name: 'Ash', campaign_id: 'camp1', active_party: ['p1', 'p2'], inventory: { 'poke-ball': { id: 'poke-ball', quantity: 2 } } };
    beforeEach(() => {
      (fetchEvolutionOptions as any).mockResolvedValue([
        { species: 'ninjask', species_id: 'ninjask', conditions: [[{ type: 'trigger', value: 'level-up' }, { type: 'min_level', value: 20 }]] },
        { species: 'shedinja', species_id: 'shedinja', conditions: [[{ type: 'trigger', value: 'shed' }]] },
      ]);
      (fetchPokemonData as any).mockImplementation(async (sp: string) => sp === 'shedinja'
        ? { species_id: 'shedinja', name: 'shedinja', sprite_url: 'u', types: ['bug', 'ghost'], base_stats: { hp: 1 }, max_hp: 1, current_hp: 1,
          available_abilities: [{ name: 'wonder-guard', is_hidden: false, slot: 1 }], ability_id: 'wonder-guard', gender: 'Genderless', _meta: { x: 1 }, id: 'tmp' }
        : { species_id: 'ninjask', name: 'ninjask', sprite_url: 'u', types: ['bug', 'flying'], base_stats: { hp: 61 }, max_hp: 60, available_abilities: [], ability_id: 'speed-boost' });
    });

    it('is never offered as its own evolution; evolving into Ninjask creates it and spends one Poké Ball', async () => {
      render(<EvolutionWizardModal isOpen canAddPokemon trainer={trainer} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={nincada} timeOfDay="day" weather="clear" gender="Male" isShiny />);
      const button = await screen.findByRole('button', { name: /Evolve into Ninjask/ });
      expect(screen.queryByRole('button', { name: /Evolve into Shedinja/ })).toBeNull();
      expect(screen.getByText(/A Shedinja also appears/)).toBeDefined();
      await act(async () => { fireEvent.click(button); });
      const [evolved, extras] = onEvolveMock.mock.calls[0];
      expect(evolved.species_id).toBe('ninjask');
      expect(extras.consumedItems).toEqual({ 'poke-ball': 1 });
      expect(extras.newPokemon).toHaveLength(1);
      expect(extras.newPokemon[0]).toMatchObject({ species_id: 'shedinja', max_hp: 1, current_hp: 1, level: 20, nature: 'adamant', is_shiny: true,
        original_trainer: 'Ash', owner_id: 't1', campaign_id: 'camp1', pokeball: 'poke-ball', nickname: 'shedinja', moveset: ['scratch', 'harden'] });
      expect(extras.newPokemon[0]).not.toHaveProperty('_meta');
      expect(extras.newPokemon[0]).not.toHaveProperty('id');
    });

    it('no Shedinja with a full party or no Poké Ball (and no ball spent)', async () => {
      const full = { ...trainer, active_party: ['1', '2', '3', '4', '5', '6'] };
      const { unmount } = render(<EvolutionWizardModal isOpen canAddPokemon trainer={full} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={nincada} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
      expect(await screen.findByText(/No Shedinja: the party is full/)).toBeDefined();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Evolve into Ninjask/ })); });
      expect(onEvolveMock.mock.calls[0][1]).toEqual({});
      unmount();
      render(<EvolutionWizardModal isOpen canAddPokemon trainer={{ ...trainer, inventory: { 'great-ball': { id: 'great-ball', quantity: 3 } } }} onClose={onCloseMock} onEvolve={onEvolveMock} pokemon={nincada} timeOfDay="day" weather="clear" gender="Male" isShiny={false} />);
      expect(await screen.findByText(/No Shedinja: there is no Poké Ball in the bag/)).toBeDefined();
    });
  });
});
