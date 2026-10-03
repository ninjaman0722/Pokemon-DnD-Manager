import type { Meta, StoryObj } from '@storybook/react';
import { ItemCard } from '../ItemCard';

const meta: Meta<typeof ItemCard> = {
    title: 'Molecules/ItemCard',
    component: ItemCard,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof ItemCard>;

const mockItem = {
    id: 'potion',
    name: 'Potion',
    category: 'healing',
    effect_text: 'Restores 20 HP to a target Pokémon.',
    quantity: 5,
    sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/potion.png',
};

export const Standard: Story = {
    args: {
        item: mockItem,
        onUse: () => console.log('Item Used'),
        onGive: () => console.log('Item Given to Pokémon'),
        onQuantityChange: (num) => console.log('Quantity changed to:', num),
    },
};

export const NoActions: Story = {
    args: {
        item: {
            ...mockItem,
            id: 'master-ball',
            name: 'Master Ball',
            category: 'standard-balls',
            effect_text: 'Catches any wild Pokémon without fail. Do not roll 4 d20s.',
            quantity: 1,
            sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/master-ball.png',
        },
    },
};