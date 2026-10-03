import type { Meta, StoryObj } from '@storybook/react';
import { HoverSummarySidebar } from '../HoverSummarySidebar';

const mockPokemon = {
  id: 'p-1',
  name: 'Pikachu',
  nickname: 'Pika',
  level: 50,
  current_hp: 120,
  max_hp: 120,
  gender: 'Male',
  is_shiny: true,
  pokeball: 'ultra-ball',
  held_item_id: 'light-ball',
  nature: 'Jolly',
  ability_id: 'static',
  types: ['Electric'],
  moveset: ['thunderbolt', 'quick-attack', 'iron-tail', 'electro-ball'],
  status_conditions: [{ type: 'None' }],
  sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
};

const mockItem = {
  id: 'light-ball',
  name: 'Light Ball',
  category: 'held-items',
  effect_text: 'Doubles the Attack and Sp. Atk of Pikachu when held.',
  sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/light-ball.png',
};

const meta: Meta<typeof HoverSummarySidebar> = {
  title: 'Organisms/Pokemon Summary/HoverSummarySidebar',
  component: HoverSummarySidebar,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof HoverSummarySidebar>;

export const EmptyState: Story = {
  args: {
    hoveredPokemon: null,
    hoveredItem: null,
  },
};

export const PokemonSummary: Story = {
  args: {
    hoveredPokemon: mockPokemon as any,
    hoveredItem: null,
  },
};

export const ItemSummary: Story = {
  args: {
    hoveredPokemon: null,
    hoveredItem: mockItem as any,
  },
};
