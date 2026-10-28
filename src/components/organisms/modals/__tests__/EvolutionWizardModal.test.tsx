import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EvolutionWizardModal from '../EvolutionWizardModal';
import { fetchEvolutionOptions } from '../../../../utils/pokeApi/evolution';
import { fetchPokemonData } from '../../../../utils/pokeApi/pokemon';

vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionOptions: vi.fn() }));
vi.mock('../../../../utils/pokeApi/pokemon', () => ({ fetchPokemonData: vi.fn() }));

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
    
    expect(onEvolveMock).toHaveBeenCalledWith(expect.objectContaining({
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
    expect(onEvolveMock).toHaveBeenCalledWith(expect.objectContaining({ max_hp: 100, current_hp: 80 }));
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
});
