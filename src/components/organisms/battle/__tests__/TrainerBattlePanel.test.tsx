import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TrainerBattlePanel } from '../TrainerBattlePanel';
import type { Trainer, PokemonInstance } from '../../../../schema';

// Mock fetchMoveData
vi.mock('../../../../utils/pokeApi/moves', () => ({
  fetchMoveData: vi.fn().mockImplementation(async (name: string) => ({
    name,
    type: 'normal',
    category: 'physical',
    power: 40,
    accuracy: 100,
    pp: 35,
    target: 'selected-pokemon'
  }))
}));

describe('TrainerBattlePanel', () => {
  const dummyTrainer: Trainer = {
    id: 't1',
    name: 'Player 1',
    role: 'Ace',
    categoryId: 'default',
    campaign_id: 'c1',
    user_id: 'u1',
    is_dm: false,
    money: 100,
    inventory: {
      'potion': {
        id: 'potion',
        name: 'Potion',
        quantity: 1,
        category: 'healing',
        sprite_url: 'potion_url',
        effect_text: 'Heals 20 HP'
      }
    },
    active_party: ['p1', 'p2'],
    pc_boxes: [],
    active_perks: []
  };

  const pokemonInstances: PokemonInstance[] = [
    {
      id: 'p1',
      owner_id: 't1',
      campaign_id: 'c1',
      name: 'Pikachu',
      species_id: 'pikachu',
      sprite_url: 'pika_url',
      level: 50,
      types: ['electric'],
      base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
      current_hp: 100,
      max_hp: 100,
      status_conditions: [],
      stat_stages: {},
      available_abilities: [],
      ability_id: 'static',
      held_item_id: null,
      moveset: ['tackle'],
      learned_moves: ['tackle'],
      used_items: [],
      is_shiny: false
    },
    {
      id: 'p2',
      owner_id: 't1',
      campaign_id: 'c1',
      name: 'Charizard',
      species_id: 'charizard',
      sprite_url: 'zard_url',
      level: 50,
      types: ['fire', 'flying'],
      base_stats: { hp: 78, attack: 84, defense: 78, 'special-attack': 109, 'special-defense': 85, speed: 100 },
      current_hp: 150,
      max_hp: 150,
      status_conditions: [],
      stat_stages: {},
      available_abilities: [],
      ability_id: 'blaze',
      held_item_id: null,
      moveset: ['tackle'],
      learned_moves: ['tackle'],
      used_items: [],
      is_shiny: false
    },
    {
      id: 'p3', // Ally
      owner_id: 't2',
      campaign_id: 'c1',
      name: 'Bulbasaur',
      species_id: 'bulbasaur',
      sprite_url: 'bulba_url',
      level: 50,
      types: ['grass'],
      base_stats: { hp: 45, attack: 49, defense: 49, 'special-attack': 65, 'special-defense': 65, speed: 45 },
      current_hp: 100,
      max_hp: 100,
      status_conditions: [],
      stat_stages: {},
      available_abilities: [],
      ability_id: 'overgrow',
      held_item_id: null,
      moveset: ['tackle'],
      learned_moves: ['tackle'],
      used_items: [],
      is_shiny: false
    },
    {
      id: 'p4', // Enemy
      owner_id: 'wild',
      campaign_id: 'c1',
      name: 'Gengar',
      species_id: 'gengar',
      sprite_url: 'gengar_url',
      level: 50,
      types: ['ghost', 'poison'],
      base_stats: { hp: 60, attack: 65, defense: 60, 'special-attack': 130, 'special-defense': 75, speed: 110 },
      current_hp: 120,
      max_hp: 120,
      status_conditions: [],
      stat_stages: {},
      available_abilities: [],
      ability_id: 'cursed-body',
      held_item_id: null,
      moveset: ['tackle'],
      learned_moves: ['tackle'],
      used_items: [],
      is_shiny: false
    }
  ];

  const dummySession = {
    id: 'dev-test-room',
    campaign_id: 'c1',
    dm_id: 'dm1',
    combat_active: true,
    round: 1,
    phase: 'ACTION_SELECTION',
    active_pokemon_ids: ['p1', 'p3', 'p4'], // p1 and p3 are active allies, p4 is active enemy
    playerTeamIds: ['p1', 'p3'],
    opponentTeamIds: ['p4'],
    playerTrainerIds: ['t1', 't2'],
    opponentTrainerIds: [],
    customOpponents: [],
    turn_order: [
      { id: 'p1', initiative: 90 },
      { id: 'p3', initiative: 45 },
      { id: 'p4', initiative: 110 }
    ],
    field_effects: {
      weather: 'Clear',
      terrain: 'None',
      trickRoom: false
    },
    queued_actions: {}
  };

  const onQueueActionMock = vi.fn();
  const onCancelActionMock = vi.fn();
  const onResolveReplacementMock = vi.fn();

  it('renders field effects and combatants correctly', async () => {
    await act(async () => {
      render(
        <TrainerBattlePanel
          roomId="dev-test-room"
          myTrainer={dummyTrainer}
          session={dummySession}
          pokemonInstances={pokemonInstances}
          trainers={[]}
          onQueueAction={onQueueActionMock}
          onCancelAction={onCancelActionMock}
          onResolveReplacement={onResolveReplacementMock}
        />
      );
    });

    // Verify HUD
    expect(screen.getByText('Clear')).toBeDefined();
    expect(screen.getByText('None')).toBeDefined();

    // Verify Battlefield Carousels
    expect(screen.getByTestId('combatant-card-p1')).toBeDefined();
    expect(screen.getByTestId('combatant-card-p3')).toBeDefined();
    expect(screen.getByTestId('combatant-card-p4')).toBeDefined();

    // Verify ours vs ally tags
    expect(screen.getByText('Yours')).toBeDefined();
    expect(screen.getByText('Ally')).toBeDefined();
  });

  it('opens command popover when player taps their own active Pokémon', async () => {
    await act(async () => {
      render(
        <TrainerBattlePanel
          roomId="dev-test-room"
          myTrainer={dummyTrainer}
          session={dummySession}
          pokemonInstances={pokemonInstances}
          trainers={[]}
          onQueueAction={onQueueActionMock}
          onCancelAction={onCancelActionMock}
          onResolveReplacement={onResolveReplacementMock}
        />
      );
    });

    const myPkmnCard = screen.getByTestId('combatant-card-p1');
    expect(myPkmnCard).toBeDefined();
    
    await act(async () => {
      fireEvent.click(myPkmnCard!);
    });

    // Popover should be open
    expect(screen.getByText('Command: Pikachu')).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Fight' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Party' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Bag' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Run' })).toBeDefined();
  });

  it('initiates targeting when move is clicked inside Fight tab', async () => {
    await act(async () => {
      render(
        <TrainerBattlePanel
          roomId="dev-test-room"
          myTrainer={dummyTrainer}
          session={dummySession}
          pokemonInstances={pokemonInstances}
          trainers={[]}
          onQueueAction={onQueueActionMock}
          onCancelAction={onCancelActionMock}
          onResolveReplacement={onResolveReplacementMock}
        />
      );
    });

    // Open popover
    await act(async () => {
      fireEvent.click(screen.getByTestId('combatant-card-p1'));
    });

    // Tap Fight tab move
    const moveBtn = screen.getByText('Tackle').closest('button');
    expect(moveBtn).not.toBeNull();
    
    await act(async () => {
      fireEvent.click(moveBtn!);
    });

    // Targeting Banner should appear
    expect(await screen.findByText(/Select Target/i)).toBeDefined();
    expect(await screen.findByText(/Choose targets for/i)).toBeDefined();
  });

  it('triggers run confirmation and queues flee', async () => {
    await act(async () => {
      render(
        <TrainerBattlePanel
          roomId="dev-test-room"
          myTrainer={dummyTrainer}
          session={dummySession}
          pokemonInstances={pokemonInstances}
          trainers={[]}
          onQueueAction={onQueueActionMock}
          onCancelAction={onCancelActionMock}
          onResolveReplacement={onResolveReplacementMock}
        />
      );
    });

    // Open popover
    await act(async () => {
      fireEvent.click(screen.getByTestId('combatant-card-p1'));
    });

    // Tap Run tab
    await act(async () => {
      fireEvent.click(screen.getByRole('tab', { name: 'Run' }));
    });

    // Confirm fleeing
    const confirmBtn = screen.getByText(/Confirm Flee/);
    await act(async () => {
      fireEvent.click(confirmBtn);
    });

    // Assert it queues the flee action
    expect(onQueueActionMock).toHaveBeenCalledWith('p1', { type: 'RUN' });
  });

  it('renders bench replacement wizard when player pokemon is fainted', async () => {
    const faintedSession = {
      ...dummySession,
      phase: 'REPLACEMENT',
      replacement_queue: [{ pokemonId: 'p1', name: 'Pikachu', side: 'player' }]
    };

    await act(async () => {
      render(
        <TrainerBattlePanel
          roomId="dev-test-room"
          myTrainer={dummyTrainer}
          session={faintedSession}
          pokemonInstances={pokemonInstances}
          trainers={[]}
          onQueueAction={onQueueActionMock}
          onCancelAction={onCancelActionMock}
          onResolveReplacement={onResolveReplacementMock}
        />
      );
    });

    // Replacement warning should be visible
    expect(screen.getByText(/Switch-in Required!/)).toBeDefined();
    // Benched Charizard should be shown
    expect(screen.getByText('Charizard')).toBeDefined();
  });

  it('splits a multi-hit move over the foes with +/- counters and queues the allocation (Magic Missile rule)', async () => {
    const onQueue = vi.fn();
    const mons = pokemonInstances.map(p => p.id === 'p1' ? { ...p, moveset: ['triple-dive'] } : p);
    const second = { ...pokemonInstances[3], id: 'p5', name: 'Haunter', species_id: 'haunter' };
    const session = { ...dummySession, active_pokemon_ids: ['p1', 'p3', 'p4', 'p5'], opponentTeamIds: ['p4', 'p5'] };
    await act(async () => {
      render(<TrainerBattlePanel roomId="dev-test-room" myTrainer={dummyTrainer} session={session} pokemonInstances={[...mons, second]}
        trainers={[]} onQueueAction={onQueue} onCancelAction={onCancelActionMock} onResolveReplacement={onResolveReplacementMock} />);
    });
    await act(async () => { fireEvent.click(screen.getByTestId('combatant-card-p1')); });
    await act(async () => { fireEvent.click(screen.getByText('Triple Dive').closest('button')!); });
    expect(await screen.findByText('0 of 3 hits assigned')).toBeDefined();
    const confirm = screen.getByText(/Confirm \(/).closest('button')!;
    expect(confirm.disabled).toBe(true);
    for (const name of ['Gengar', 'Gengar', 'Haunter']) {
      await act(async () => { fireEvent.click(screen.getByLabelText(`One more hit on ${name}`)); });
    }
    expect(screen.getByText('3 of 3 hits assigned')).toBeDefined();
    expect((screen.getByLabelText('One more hit on Gengar') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { fireEvent.click(screen.getByText(/Confirm \(/).closest('button')!); });
    expect(onQueue).toHaveBeenCalledWith('p1', { type: 'FIGHT', moveName: 'triple-dive', targetIds: ['p4', 'p5'], hitAllocation: { p4: 2, p5: 1 } });
  });

  it('offers Mega Evolve only with the Mega Stone and a Key Stone, and saves it on the queued FIGHT action (PS canMegaEvo)', async () => {
    const onQueue = vi.fn();
    const zard = { ...pokemonInstances[0], held_item_id: 'pikanium' };
    const withStone = { ...dummyTrainer, inventory: { ...dummyTrainer.inventory, 'key-stone': { id: 'key-stone', name: 'Key Stone', quantity: 1, category: 'key', sprite_url: '', effect_text: '' } } };
    const mega = { ...pokemonInstances[0], name: 'beedrill', species_id: 'beedrill', held_item_id: 'beedrillite' };
    const renderWith = async (p1: any, trainer: any) => {
      await act(async () => {
        render(<TrainerBattlePanel roomId="dev-test-room" myTrainer={trainer} session={dummySession} pokemonInstances={[p1, ...pokemonInstances.slice(1)]}
          trainers={[trainer]} onQueueAction={onQueue} onCancelAction={onCancelActionMock} onResolveReplacement={onResolveReplacementMock} />);
      });
      await act(async () => { fireEvent.click(screen.getByTestId('combatant-card-p1')); });
    };
    await renderWith(zard, withStone);
    expect(screen.queryByText('Mega Evolve')).toBeNull();
    cleanup();
    await renderWith(mega, dummyTrainer);
    expect(screen.queryByText('Mega Evolve')).toBeNull();
    cleanup();
    await renderWith(mega, withStone);
    await act(async () => { fireEvent.click(screen.getByText('Mega Evolve')); });
    expect(screen.getByText('Mega Evolve this turn')).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByText('Tackle').closest('button')!); });
    await act(async () => { fireEvent.click(await screen.findByTestId('combatant-card-p4')); });
    await act(async () => { fireEvent.click(screen.getByText(/Confirm/).closest('button')!); });
    expect(onQueue).toHaveBeenCalledWith('p1', expect.objectContaining({ type: 'FIGHT', moveName: 'tackle', transform: true }));
  });
});
