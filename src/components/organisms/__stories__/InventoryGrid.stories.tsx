import type { Meta, StoryObj } from '@storybook/react';
import { InventoryGrid } from '../InventoryGrid';

const mockTrainer = {
  id: 't-1',
  name: 'Red',
  inventory: {
    'item-hyper-potion': {
      id: 'hyper-potion',
      name: 'Hyper Potion',
      category: 'medicine',
      quantity: 5,
      effect_text: 'Restores 120 HP to a Pokémon.',
    },
    'item-ultra-ball': {
      id: 'ultra-ball',
      name: 'Ultra Ball',
      category: 'pokeballs',
      quantity: 12,
      effect_text: 'An ultra-high performance Poké Ball.',
    },
  },
};

const mockParty = [
  {
    id: 'p-1',
    name: 'Pikachu',
    level: 50,
    current_hp: 80,
    max_hp: 120,
    gender: 'Male',
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  },
];

const meta: Meta<typeof InventoryGrid> = {
  title: 'Organisms/InventoryGrid',
  component: InventoryGrid,
  tags: ['autodocs'],
  argTypes: {
    isPlayerView: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof InventoryGrid>;

export const DefaultView: Story = {
  args: {
    trainer: mockTrainer as any,
    partyPokemon: mockParty as any,
    onUpdateInventory: () => {},
    onUseItem: () => {},
    onGiveItem: () => {},
    onHoverItem: () => {},
    isPlayerView: false,
  },
};

export const EmptyBag: Story = {
  args: {
    trainer: { ...mockTrainer, inventory: {} } as any,
    partyPokemon: mockParty as any,
    onUpdateInventory: () => {},
    onUseItem: () => {},
    onGiveItem: () => {},
    onHoverItem: () => {},
    isPlayerView: false,
  },
};

export const PlayerView: Story = {
  args: {
    trainer: mockTrainer as any,
    partyPokemon: mockParty as any,
    onUpdateInventory: () => {},
    onUseItem: () => {},
    onGiveItem: () => {},
    onHoverItem: () => {},
    isPlayerView: true,
  },
};
