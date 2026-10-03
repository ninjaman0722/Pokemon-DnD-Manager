import type { Meta, StoryObj } from '@storybook/react';
import { ItemSprite } from '../ItemSprite';

const meta: Meta<typeof ItemSprite> = {
    title: 'Atoms/ItemSprite',
    component: ItemSprite,
    tags: ['autodocs'],
    argTypes: {
        size: {
            control: 'radio',
            options: ['sm', 'md', 'lg'],
        },
    },
};

export default meta;
type Story = StoryObj<typeof ItemSprite>;

export const ShellBell: Story = {
    args: {
        id: 'shell-bell',
        name: 'Shell Bell',
        size: 'lg',
    },
};

export const BrokenLinkFallback: Story = {
    args: {
        id: 'this-item-does-not-exist',
        name: 'Unknown Item',
        size: 'md',
    },
};