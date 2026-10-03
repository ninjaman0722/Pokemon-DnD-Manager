import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within, expect } from 'storybook/test';
import { Input } from '../Input';

const meta: Meta<typeof Input> = {
    title: 'Atoms/Form/Input',
    component: Input,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component: 'Atomic custom input wrapper adhering to design tokens and accessibility standards.',
            },
        },
    },
    argTypes: {
        fullWidth: {
            control: 'boolean',
        },
        disabled: {
            control: 'boolean',
        }
    },
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Standard: Story = {
    args: {
        placeholder: 'Enter Pokemon name...',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const input = canvas.getByPlaceholderText('Enter Pokemon name...');
        await expect(input).toBeInTheDocument();
        await userEvent.type(input, 'Pikachu');
        await expect(input).toHaveValue('Pikachu');
    },
};

export const WithValue: Story = {
    args: {
        defaultValue: 'Charizard',
    },
};