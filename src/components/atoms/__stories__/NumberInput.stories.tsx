import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { NumberInput } from '../NumberInput';

const meta = {
  title: 'Atoms/Form/NumberInput',
  component: NumberInput,
  tags: ['ai-generated'],
} satisfies Meta<typeof NumberInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { value: 50 },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('spinbutton');
    await expect(input).toBeVisible();
    await expect(input).toHaveAttribute('value', '50');
  },
};

export const MinMax: Story = {
  args: { value: 0, min: 0, max: 10 },
};

export const Compact: Story = {
  args: { value: 5, compact: true },
};
