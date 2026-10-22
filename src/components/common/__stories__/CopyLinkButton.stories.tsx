import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { CopyLinkButton } from '../CopyLinkButton';

const meta = {
  component: CopyLinkButton,
  tags: ['ai-generated'],
} satisfies Meta<typeof CopyLinkButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InviteLink: Story = {
  args: { path: '/join/test-123', label: 'Copy invite link', toastMessage: 'Invite link copied' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /copy invite link/i })).toBeVisible();
  },
};

export const FullWidth: Story = {
  args: { path: '/join/test-123', label: 'Copy invite link', fullWidth: true },
};
