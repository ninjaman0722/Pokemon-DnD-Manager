import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Modal } from '../Modal';
import { Button } from '../Button';
import { Typography } from '../Typography';

const meta: Meta<typeof Modal> = {
    title: 'Atoms/Modals/Modal',
    component: Modal,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Modal>;

export const InteractiveDemo: Story = {
    render: (args) => {
        const [isOpen, setIsOpen] = useState(false);
        return (
            <div className="p-10">
                <Button onClick={() => setIsOpen(true)}>Open Standard Modal</Button>
                <Modal {...args} isOpen={isOpen} onClose={() => setIsOpen(false)}>
                    <div className="py-10 flex justify-center">
                        <Typography variant="body">This is the inside of the modal content area.</Typography>
                    </div>
                </Modal>
            </div>
        );
    },
    args: {
        title: 'Trainer Settings',
        maxWidth: 'md',
    },
};