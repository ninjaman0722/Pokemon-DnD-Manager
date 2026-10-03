import type { Meta, StoryObj } from '@storybook/react';
import { PokemonStatsTab } from '../PokemonStatsTab';

const mockBaseStats = {
  hp: 35,
  attack: 55,
  defense: 40,
  'special-attack': 50,
  'special-defense': 50,
  speed: 90,
};

const meta: Meta<typeof PokemonStatsTab> = {
  title: 'Organisms/Pokemon Summary/PokemonStatsTab',
  component: PokemonStatsTab,
  tags: ['autodocs'],
  argTypes: {
    showBaseStats: { control: 'boolean' },
    level: { control: { type: 'number', min: 1, max: 100 } },
  },
};

export default meta;
type Story = StoryObj<typeof PokemonStatsTab>;

export const LevelStats: Story = {
  args: {
    level: 50,
    nature: 'Jolly',
    baseStats: mockBaseStats,
    showBaseStats: false,
    setShowBaseStats: () => {},
  },
};

export const BaseStatsView: Story = {
  args: {
    level: 50,
    nature: 'Jolly',
    baseStats: mockBaseStats,
    showBaseStats: true,
    setShowBaseStats: () => {},
  },
};
