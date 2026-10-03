import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Sprite } from '../PokemonSprite';

const meta = {
  component: Sprite,
  tags: ['ai-generated'],
} satisfies Meta<typeof Sprite>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png', name: 'pikachu' },
  play: async ({ canvas }) => {
    const img = canvas.getByRole('img', { name: /pikachu/i });
    await expect(img).toBeVisible();
  },
};

export const Shiny: Story = {
  args: { url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/25.png', name: 'pikachu', isShiny: true },
};

export const Fainted: Story = {
  args: { url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png', name: 'pikachu', isFainted: true },
};
