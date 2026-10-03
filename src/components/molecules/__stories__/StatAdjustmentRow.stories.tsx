import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { StatAdjustmentRow } from '../StatAdjustmentRow';
import { ArrowUp } from 'lucide-react';

const meta = {
  component: StatAdjustmentRow,
  tags: ['ai-generated'],
} satisfies Meta<typeof StatAdjustmentRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Up: Story = {
  args: { label: 'Attack', value: 2, icon: <ArrowUp size={14} />, isUp: true, isDown: false },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Attack')).toBeVisible();
  },
};

export const Down: Story = {
  args: { label: 'Defense', value: -1, icon: <ArrowUp size={14} />, isUp: false, isDown: true },
};

export const Neutral: Story = {
  args: { label: 'Speed', value: 0, icon: <ArrowUp size={14} />, isUp: false, isDown: false },
};
