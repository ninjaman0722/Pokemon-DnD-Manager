import type { Meta, StoryObj } from '@storybook/react';
import { TrainerProfileHeader } from '../TrainerProfileHeader';

const mockTrainer = {
  id: 'trainer-1',
  name: 'Red',
  role: 'Pokemon Champion',
  money: 50000,
  user_id: 'user_red_123',
  inventory: [],
};

const meta: Meta<typeof TrainerProfileHeader> = {
  title: 'Organisms/Trainer/TrainerProfileHeader',
  component: TrainerProfileHeader,
  tags: ['autodocs'],
  argTypes: {
    rosterView: {
      control: 'radio',
      options: ['ROSTER', 'BOX', 'BAG'],
    },
    isEditingProfile: {
      control: 'boolean',
    },
  },
};

export default meta;
type Story = StoryObj<typeof TrainerProfileHeader>;

export const DefaultView: Story = {
  args: {
    selectedTrainer: mockTrainer as any,
    isEditingProfile: false,
    setIsEditingProfile: () => {},
    editForm: { name: 'Red', role: 'Pokemon Champion', money: 50000, user_id: 'user_red_123' },
    setEditForm: () => {},
    handleSaveProfile: () => {},
    rosterView: 'ROSTER',
    setRosterView: () => {},
  },
};

export const EditingProfile: Story = {
  args: {
    selectedTrainer: mockTrainer as any,
    isEditingProfile: true,
    setIsEditingProfile: () => {},
    editForm: { name: 'Red', role: 'Pokemon Champion', money: 50000, user_id: 'user_red_123' },
    setEditForm: () => {},
    handleSaveProfile: () => {},
    rosterView: 'ROSTER',
    setRosterView: () => {},
  },
};
