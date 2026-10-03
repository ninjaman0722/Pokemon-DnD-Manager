import type { Meta, StoryObj } from '@storybook/react';
import { Checkbox } from '../Checkbox';

const meta: Meta<typeof Checkbox> = {
    title: 'Atoms/Form/Checkbox',
    component: Checkbox,
    tags: ['autodocs'],
    argTypes: {
        color: {
            control: 'select',
            options: ['primary', 'secondary', 'success', 'danger', 'warning'],
        },
        disabled: {
            control: 'boolean',
        },
        checked: {
            control: 'boolean',
        }
    },
};

export default meta;
type Story = StoryObj<typeof Checkbox>;

export const Primary: Story = {
    args: {
        color: 'primary',
        checked: true,
    },
};

export const WithLabel: Story = {
    render: (args) => (
        <div className="flex items-center gap-2">
            <Checkbox {...args} id="demo-check" />
            <label htmlFor="demo-check" className="text-[var(--text-core)] font-medium cursor-pointer">
                Enable Critical Captures
            </label>
        </div>
    ),
    args: {
        color: 'secondary',
    }
};