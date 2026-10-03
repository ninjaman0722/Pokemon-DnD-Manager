import type { Meta, StoryObj } from '@storybook/react';
import { Card } from '../Card';
import { Typography } from '../Typography';

const meta: Meta<typeof Card> = {
    title: 'Atoms/Card',
    component: Card,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component: 'Versatile container surface providing elevation backgrounds (`panel`, `surface`, `ghost`, `glass`), padding tokens, and interactive hover states.',
            },
        },
    },
    argTypes: {
        variant: {
            control: 'select',
            options: ['panel', 'surface', 'ghost', 'glass'],
        },
        padding: {
            control: 'select',
            options: ['none', 'sm', 'md', 'lg'],
        },
        accent: {
            control: 'select',
            options: ['primary', 'secondary', 'none'],
        },
        interactive: {
            control: 'boolean',
        }
    },
};

export default meta;
type Story = StoryObj<typeof Card>;

export const StandardPanel: Story = {
    args: {
        variant: 'panel',
        padding: 'md',
        children: (
            <div>
                <Typography variant="h3">Bulbasaur Stats</Typography>
                <Typography variant="body" className="mt-2 text-[var(--text-subtle)]">HP: 45 | Attack: 49 | Defense: 49</Typography>
            </div>
        ),
    },
};

export const GlassEffect: Story = {
    args: {
        variant: 'glass',
        padding: 'lg',
        accent: 'primary',
        children: <Typography variant="h3">Floating Glass Panel</Typography>,
    },
};