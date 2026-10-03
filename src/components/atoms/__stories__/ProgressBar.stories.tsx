import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { ProgressBar } from '../ProgressBar';

const meta = {
  component: ProgressBar,
  tags: ['ai-generated'],
} satisfies Meta<typeof ProgressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {
  args: { current: 80, max: 100 },
  play: async ({ canvasElement }) => {
    const bar = canvasElement.querySelector('.MuiLinearProgress-root');
    await expect(bar).toBeTruthy();
  },
};

export const Low: Story = {
  args: { current: 15, max: 100 },
};

export const Empty: Story = {
  args: { current: 0, max: 100 },
};
