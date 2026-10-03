import type { Meta, StoryObj } from '@storybook/react';
import { CatchAssistantModal } from '../CatchAssistantModal';

const mockCombatant = {
  id: 'wild-1',
  name: 'Pikachu',
  species_id: 'pikachu',
  level: 25,
  current_hp: 15,
  max_hp: 60,
  gender: 'Male',
  is_shiny: false,
  status_conditions: [{ type: 'Asleep' }],
  sprite_url: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  side: 'opponent',
  initiative: 12,
  owner_id: 'wild',
};

const mockCapturers = [
  {
    id: 'p-1',
    name: 'Charizard',
    owner_id: 'trainer-red',
    original_trainer: 'Red',
    side: 'player',
  },
];

const meta: Meta<typeof CatchAssistantModal> = {
  title: 'Organisms/Battle/CatchAssistantModal',
  component: CatchAssistantModal,
  tags: ['autodocs'],
  argTypes: {
    isOpen: { control: 'boolean' },
    selectedBall: {
      control: 'select',
      options: ['poke-ball', 'great-ball', 'ultra-ball', 'master-ball'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof CatchAssistantModal>;

export const DefaultView: Story = {
  args: {
    isOpen: true,
    activeCatch: mockCombatant as any,
    onClose: () => {},
    selectedBall: 'ultra-ball',
    setSelectedBall: () => {},
    selectedCapturer: 'trainer-red',
    setSelectedCapturer: () => {},
    combatants: mockCapturers as any,
    handleCaptureSuccess: () => {},
  },
};
