import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Badge } from '../Badge';

const meta = {
  component: Badge,
  tags: ['ai-generated'],
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { children: 'Badge' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Badge')).toBeVisible();
  },
};

export const Primary: Story = {
  args: { children: 'Primary', variant: 'primary' },
};

export const Status: Story = {
  args: { children: 'Burned', variant: 'status' },
};

export const Type: Story = {
  args: { children: 'Fire', variant: 'type' },
};

export const CssCheck: Story = {
  args: { children: 'Fire', variant: 'type' },
  play: async ({ canvasElement }) => {
    const chip = canvasElement.querySelector('[data-testid="badge"]');
    await expect(chip).toBeTruthy();
    await expect(getComputedStyle(chip!).borderRadius).toBe('9999px');
  },
};
