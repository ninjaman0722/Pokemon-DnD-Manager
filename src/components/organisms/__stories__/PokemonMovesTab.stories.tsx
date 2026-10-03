import type { Meta, StoryObj } from '@storybook/react';
import { PokemonMovesTab } from '../PokemonMovesTab';

const mockMoveDetails = [
  { type: 'Electric', category: 'special', power: 90, accuracy: 100, pp: 15 },
  { type: 'Electric', category: 'physical', power: 120, accuracy: 100, pp: 15 },
  { type: 'Normal', category: 'status', power: 0, accuracy: 100, pp: 20 },
  null,
];

const meta: Meta<typeof PokemonMovesTab> = {
  title: 'Organisms/Pokemon Summary/PokemonMovesTab',
  component: PokemonMovesTab,
  tags: ['autodocs'],
  argTypes: {
    isPlayerView: { control: 'boolean' },
    level: { control: 'number' },
    learnerTab: {
      control: 'radio',
      options: ['LEVEL', 'TMS', 'EGG', 'REMEMBER'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof PokemonMovesTab>;

export const DefaultView: Story = {
  args: {
    moveset: ['thunderbolt', 'volt-tackle', 'thunder-wave', ''],
    setMoveset: () => {},
    moveDetails: mockMoveDetails,
    selectingMoveSlot: null,
    setSelectingMoveSlot: () => {},
    learnerTab: 'LEVEL',
    setLearnerTab: () => {},
    isFetchingLearnset: false,
    learnset: {
      levelUp: [
        { level: 1, name: 'thunder-shock' },
        { level: 15, name: 'thunder-wave' },
        { level: 50, name: 'thunder' },
      ],
      machine: ['thunderbolt', 'iron-tail'],
      egg: ['fake-out'],
      tutor: ['signal-beam'],
    },
    level: 50,
    handleLearnMove: () => {},
    availableMovesFromTMs: ['thunderbolt'],
    tmMoves: [{ id: 'tm-thunderbolt', name: 'TM Thunderbolt', quantity: 2, category: 'tm' } as any],
    isPlayerView: false,
    learnedMoves: ['thunder-shock'],
  },
};

export const SelectingSlotToLearn: Story = {
  args: {
    ...DefaultView.args,
    selectingMoveSlot: 3,
  },
};
