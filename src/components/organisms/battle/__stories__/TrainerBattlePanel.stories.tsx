import type { Meta, StoryObj } from '@storybook/react';
import { TrainerBattlePanel } from '../TrainerBattlePanel';

const mockTrainer = {
  id: 't-1',
  name: 'Red',
  active_party: ['p-1'],
  inventory: {},
};

const mockInstances = [
  {
    id: 'p-1',
    name: 'Pikachu',
    species_id: 'pikachu',
    owner_id: 't-1',
    level: 50,
    current_hp: 120,
    max_hp: 120,
    gender: 'Male',
    moveset: ['thunderbolt', 'quick-attack'],
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  },
  {
    id: 'p-wild',
    name: 'Mewtwo',
    species_id: 'mewtwo',
    owner_id: 'wild',
    level: 70,
    current_hp: 250,
    max_hp: 250,
    gender: 'Genderless',
    moveset: ['psystrike', 'shadow-ball'],
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/150.png',
  },
];

const mockSession = {
  campaign_id: 'c-1',
  playerTeamIds: ['p-1'],
  opponentTeamIds: ['p-wild'],
  active_pokemon_ids: ['p-1', 'p-wild'],
  round: 1,
  phase: 'PLANNING',
  field_effects: {
    weather: 'Clear',
    terrain: 'Electric',
  },
  turn_order: [
    { id: 'p-1', initiative: 20 },
    { id: 'p-wild', initiative: 18 },
  ],
};

const meta: Meta<typeof TrainerBattlePanel> = {
  title: 'Organisms/Battle/TrainerBattlePanel',
  component: TrainerBattlePanel,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof TrainerBattlePanel>;

export const DefaultView: Story = {
  args: {
    roomId: 'room-1',
    myTrainer: mockTrainer as any,
    session: mockSession as any,
    pokemonInstances: mockInstances as any,
    trainers: [mockTrainer] as any,
    onQueueAction: async () => {},
    onCancelAction: async () => {},
    onResolveReplacement: async () => {},
    onEditPokemon: () => {},
  },
};
