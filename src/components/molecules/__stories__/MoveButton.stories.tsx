import type { Meta, StoryObj } from '@storybook/react';
import { expect, waitFor } from 'storybook/test';
import { MoveButton } from '../MoveButton';

const meta = {
  component: MoveButton,
  tags: ['ai-generated'],
} satisfies Meta<typeof MoveButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptySlot: Story = {
  args: { moveId: null, onClick: () => {} },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Empty Slot')).toBeVisible();
  },
};

export const LoadedMove: Story = {
  args: { moveId: 'tackle', moveData: { name: 'Tackle', type: 'Normal', pp: 35, category: 'physical', power: 40 }, onClick: () => {} },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText(/tackle/i)).toBeVisible());
  },
};
