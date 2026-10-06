import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ConfirmModal } from '../ConfirmModal';
import { Button } from '../../atoms/Button';

const meta: Meta<typeof ConfirmModal> = {
    title: 'Molecules/Modals/ConfirmModal',
    component: ConfirmModal,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof ConfirmModal>;

export const DangerousAction: Story = {
    render: (args) => {
        const [isOpen, setIsOpen] = useState(false);
        return (
            <div className="p-10">
                <Button variant="danger" onClick={() => setIsOpen(true)}>Release Pokémon</Button>
                <ConfirmModal
                    {...args}
                    isOpen={isOpen}
                    onClose={() => setIsOpen(false)}
                    onConfirm={() => console.log('Released')}
                />
            </div>
        );
    },
    args: {
        title: 'Release Pokémon?',
        message: 'Are you absolutely sure you want to release this Pokémon? This action cannot be undone and the data will be permanently removed from your PC box.',
        confirmText: 'Release',
        cancelText: 'Keep',
        isDangerous: true,
    },
};