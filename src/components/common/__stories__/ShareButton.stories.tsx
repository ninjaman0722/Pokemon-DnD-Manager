import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { ShareButton } from '../ShareButton';

const meta = {
  component: ShareButton,
  tags: ['ai-generated'],
} satisfies Meta<typeof ShareButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ButtonVariant: Story = {
  args: { variant: 'button', sharePath: '/share/test-123' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /share/i })).toBeVisible();
  },
};

export const IconVariant: Story = {
  args: { variant: 'icon', sharePath: '/share/test-123' },
};

export const Large: Story = {
  args: { variant: 'button', size: 'lg', sharePath: '/share/test-123' },
};
