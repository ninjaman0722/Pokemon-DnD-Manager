import type { Meta, StoryObj } from '@storybook/react';
import { PokemonInfoTab } from '../PokemonInfoTab';

const mockPokemon = {
  id: 'p-1',
  name: 'pikachu',
  original_trainer: 'Red',
  height: 0.4,
  weight: 6.0,
  available_abilities: [
    { name: 'static', is_hidden: false },
    { name: 'lightning-rod', is_hidden: true },
  ],
};

const meta: Meta<typeof PokemonInfoTab> = {
  title: 'Organisms/Pokemon Summary/PokemonInfoTab',
  component: PokemonInfoTab,
  tags: ['autodocs'],
  argTypes: {
    isPlayerView: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof PokemonInfoTab>;

export const DefaultView: Story = {
  args: {
    pokemon: mockPokemon as any,
    isPlayerView: false,
    nature: 'Jolly',
    setNature: () => {},
    mintItems: [],
    abilityId: 'static',
    setAbilityId: () => {},
    abilityDesc: 'Contact with the Pokémon may cause paralysis.',
    setConsumedItems: () => {},
  },
};
