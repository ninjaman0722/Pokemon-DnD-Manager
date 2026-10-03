import type { Meta, StoryObj } from '@storybook/react';
import { TrainerPartyRoster } from '../TrainerPartyRoster';

const mockTrainer = {
  id: 't-1',
  name: 'Ash Ketchum',
  active_party: ['p-1', 'p-2'],
  inventory: [],
};

const mockParty = [
  {
    id: 'p-1',
    name: 'Pikachu',
    nickname: 'Pika',
    level: 50,
    current_hp: 120,
    max_hp: 120,
    gender: 'Male',
    is_shiny: false,
    pokeball: 'poke-ball',
    held_item_id: 'light-ball',
    status_conditions: [{ type: 'None' }],
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  },
  {
    id: 'p-2',
    name: 'Charizard',
    nickname: '',
    level: 75,
    current_hp: 80,
    max_hp: 200,
    gender: 'Male',
    is_shiny: true,
    pokeball: 'ultra-ball',
    held_item_id: '',
    status_conditions: [{ type: 'Burn' }],
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/6.png',
  },
];

const faintedParty = [
  {
    ...mockParty[0],
    current_hp: 0,
    status_conditions: [{ type: 'Fainted' }],
  },
  {
    ...mockParty[1],
    current_hp: 0,
    status_conditions: [{ type: 'Fainted' }],
  },
];

const meta: Meta<typeof TrainerPartyRoster> = {
  title: 'Organisms/Trainer/TrainerPartyRoster',
  component: TrainerPartyRoster,
  tags: ['autodocs'],
  argTypes: {
    isPlayerView: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof TrainerPartyRoster>;

export const DMView: Story = {
  args: {
    trainer: mockTrainer as any,
    trainerParty: mockParty as any,
    onSlotClick: () => {},
    onHoverPokemon: () => {},
    onEditPokemon: () => {},
    onRemovePokemon: () => {},
    onAddPokemonClick: () => {},
    isPlayerView: false,
  },
};

export const PlayerView: Story = {
  args: {
    trainer: mockTrainer as any,
    trainerParty: mockParty as any,
    onSlotClick: () => {},
    onHoverPokemon: () => {},
    onEditPokemon: () => {},
    onRemovePokemon: () => {},
    onAddPokemonClick: () => {},
    isPlayerView: true,
  },
};

export const FaintedPokemonParty: Story = {
  args: {
    trainer: mockTrainer as any,
    trainerParty: faintedParty as any,
    onSlotClick: () => {},
    onHoverPokemon: () => {},
    onEditPokemon: () => {},
    onRemovePokemon: () => {},
    onAddPokemonClick: () => {},
    isPlayerView: false,
  },
};

export const EmptyParty: Story = {
  args: {
    trainer: { ...mockTrainer, active_party: [] } as any,
    trainerParty: [],
    onSlotClick: () => {},
    onHoverPokemon: () => {},
    onEditPokemon: () => {},
    onRemovePokemon: () => {},
    onAddPokemonClick: () => {},
    isPlayerView: false,
  },
};
