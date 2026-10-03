import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within, expect, fn } from 'storybook/test';
import { ConditionToggle } from '../ConditionToggle';

const meta: Meta<typeof ConditionToggle> = {
  title: 'Molecules/ConditionToggle',
  component: ConditionToggle,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: 'Status condition toggle badge button used to apply or clear status ailments.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Inactive: Story = {
  args: { condition: 'Paralyzed', isActive: false, onToggle: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const badge = canvas.getByText('Paralyzed');
    await expect(badge).toBeInTheDocument();
    await userEvent.click(badge);
    await expect(args.onToggle).toHaveBeenCalled();
  },
};

export const Active: Story = {
  args: { condition: 'Burned', isActive: true, onToggle: fn() },
};

export const Asleep: Story = {
  args: { condition: 'Asleep', isActive: true, onToggle: fn() },
};
