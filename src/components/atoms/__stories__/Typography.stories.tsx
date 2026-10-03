import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Typography } from '../Typography';

const meta = {
  component: Typography,
  tags: ['ai-generated'],
} satisfies Meta<typeof Typography>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Heading: Story = {
  args: { variant: 'h1', children: 'Title' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: /title/i })).toBeVisible();
  },
};

export const Body: Story = {
  args: { variant: 'body', children: 'Body text' },
};

export const Caption: Story = {
  args: { variant: 'caption', children: 'Caption text' },
};
