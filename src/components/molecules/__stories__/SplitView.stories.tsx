import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { SplitView } from '../SplitView';
import { Typography } from '../../atoms/Typography';
import { Card } from '../../atoms/Card';

const meta: Meta<typeof SplitView> = {
  title: 'Molecules/SplitView',
  component: SplitView,
  tags: ['autodocs'],
  argTypes: {
    isOpen: { control: 'boolean' },
    emptyMessage: { control: 'text' },
  },
};

export default meta;
type Story = StoryObj<typeof SplitView>;

export const DefaultClosed: Story = {
  args: {
    isOpen: false,
    emptyMessage: 'Select a Pokemon from the left list to view details.',
    leftPanel: (
      <div className="p-4 space-y-2">
        <Typography variant="h3">Pokemon Party</Typography>
        {['Pikachu', 'Charizard', 'Gengar'].map((name) => (
          <Card key={name} className="p-3 cursor-pointer hover:bg-[var(--bg-panel)]">
            <Typography variant="body" className="font-bold">{name}</Typography>
          </Card>
        ))}
      </div>
    ),
    rightPanel: null,
    closeRight: () => {},
  },
};

export const DetailOpen: Story = {
  args: {
    isOpen: true,
    emptyMessage: 'Select a Pokemon from the left list to view details.',
    leftPanel: (
      <div className="p-4 space-y-2">
        <Typography variant="h3">Pokemon Party</Typography>
        {['Pikachu', 'Charizard', 'Gengar'].map((name) => (
          <Card key={name} className="p-3 cursor-pointer hover:bg-[var(--bg-panel)]">
            <Typography variant="body" className="font-bold">{name}</Typography>
          </Card>
        ))}
      </div>
    ),
    rightPanel: (
      <div className="p-6 space-y-4">
        <Typography variant="h2">Pikachu Details</Typography>
        <Typography variant="body">Electric Type • Level 50</Typography>
        <Typography variant="body" color="subtle">Ability: Static</Typography>
      </div>
    ),
    closeRight: () => {},
  },
};
