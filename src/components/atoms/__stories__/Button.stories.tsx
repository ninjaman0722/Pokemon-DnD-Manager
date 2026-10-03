import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button';
import { Search } from 'lucide-react';

const meta: Meta<typeof Button> = {
    title: 'Atoms/Button',
    component: Button,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component: 'Primary atomic action button supporting multiple semantic variants (`primary`, `secondary`, `danger`, `action`, `ghost`), sizes (`sm`, `md`, `lg`), and icon composition.',
            },
        },
    },
    argTypes: {
        variant: {
            control: 'select',
            options: ['primary', 'secondary', 'success', 'danger', 'action', 'outline', 'ghost'],
        },
        size: {
            control: 'radio',
            options: ['sm', 'md', 'lg'],
        },
        disabled: {
            control: 'boolean',
        },
        fullWidth: {
            control: 'boolean',
        },
        selected: {
            control: 'boolean',
        }
    },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
    args: {
        variant: 'primary',
        children: 'Primary Action',
    },
};

export const Secondary: Story = {
    args: {
        variant: 'secondary',
        children: 'Secondary Action',
    },
};

export const Danger: Story = {
    args: {
        variant: 'danger',
        children: 'Delete Pokemon',
    },
};

export const WithIcon: Story = {
    args: {
        variant: 'action',
        children: (
            <>
                <Search size={18} />
                Search Database
            </>
        ),
    },
};