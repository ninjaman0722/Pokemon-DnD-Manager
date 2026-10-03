import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Select } from '../Select';

const meta: Meta<typeof Select> = {
    title: 'Atoms/Form/Select',
    component: Select,
    tags: ['autodocs'],
    argTypes: {
        fullWidth: { control: 'boolean' },
        native: { control: 'boolean' },
    },
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Standard: Story = {
    render: (args) => (
        <Select {...args}>
            <option value="nature-adamant">Adamant (+Atk, -SpA)</option>
            <option value="nature-jolly">Jolly (+Spe, -SpA)</option>
            <option value="nature-modest">Modest (+SpA, -Atk)</option>
            <option value="nature-timid">Timid (+Spe, -Atk)</option>
        </Select>
    ),
    args: {
        native: true,
    },
};