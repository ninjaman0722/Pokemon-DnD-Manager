import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Textarea } from '../Textarea';

const meta = {
  title: 'Atoms/Form/Textarea',
  component: Textarea,
  tags: ['ai-generated'],
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { defaultValue: 'Hello world' },
  play: async ({ canvas }) => {
    const textarea = canvas.getByRole('textbox');
    await expect(textarea).toBeVisible();
    await expect(textarea).toHaveValue('Hello world');
  },
};

export const Multiline: Story = {
  args: { defaultValue: 'Line 1\nLine 2\nLine 3', multiline: true },
};

export const Disabled: Story = {
  args: { defaultValue: 'Nope', disabled: true },
};
