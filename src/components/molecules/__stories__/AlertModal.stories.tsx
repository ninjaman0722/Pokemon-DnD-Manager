import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { AlertModal } from '../AlertModal';
import { Button } from '../../atoms/Button';

const meta: Meta<typeof AlertModal> = {
    title: 'Molecules/Modals/AlertModal',
    component: AlertModal,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof AlertModal>;

export const WarningAlert: Story = {
    render: (args) => {
        const [isOpen, setIsOpen] = useState(false);
        return (
            <div className="p-10">
                <Button variant="danger" onClick={() => setIsOpen(true)}>Trigger Alert</Button>
                <AlertModal {...args} isOpen={isOpen} onClose={() => setIsOpen(false)} />
            </div>
        );
    },
    args: {
        title: 'Connection Lost',
        message: 'Could not connect to the PokeAPI database. Please check your network connection and try again.',
    },
};