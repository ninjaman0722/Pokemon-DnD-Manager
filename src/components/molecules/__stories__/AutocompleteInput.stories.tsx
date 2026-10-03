import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within, expect } from 'storybook/test';
import AutocompleteInput from '../AutocompleteInput';

const meta: Meta<typeof AutocompleteInput> = {
    title: 'Molecules/AutocompleteInput',
    component: AutocompleteInput,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component: 'Search input with live dropdown filtering, keyboard navigation, and selection callbacks.',
            },
        },
    },
};

export default meta;
type Story = StoryObj<typeof AutocompleteInput>;

export const PokemonSearch: Story = {
    render: (args) => {
        const [value, setValue] = useState('');
        return (
            <div className="p-4 max-w-sm h-64">
                <AutocompleteInput
                    {...args}
                    value={value}
                    onChange={setValue}
                    onSelect={(val) => {
                        setValue(val);
                    }}
                />
            </div>
        );
    },
    args: {
        placeholder: 'Search Pokémon...',
        sourceList: [
            'Bulbasaur', 'Ivysaur', 'Venusaur',
            'Charmander', 'Charmeleon', 'Charizard',
            'Squirtle', 'Wartortle', 'Blastoise',
            'Pikachu', 'Raichu'
        ],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const input = canvas.getByPlaceholderText('Search Pokémon...');
        await expect(input).toBeInTheDocument();
        await userEvent.type(input, 'Char');
        const option = await canvas.findByText('Charizard');
        await expect(option).toBeInTheDocument();
        await userEvent.click(option);
        await expect(input).toHaveValue('Charizard');
    },
};