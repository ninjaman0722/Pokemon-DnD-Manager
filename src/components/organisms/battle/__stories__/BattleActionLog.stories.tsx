import type { Meta, StoryObj } from '@storybook/react';
import { BattleActionLog } from '../BattleActionLog';

const mockLogs = [
  { time: '10:00:15', text: 'Pikachu used Thunderbolt on Charizard! It dealt 45 damage.' },
  { time: '10:00:30', text: 'Charizard used Flamethrower on Pikachu! Missed!' },
];

const meta: Meta<typeof BattleActionLog> = {
  title: 'Organisms/Battle/BattleActionLog',
  component: BattleActionLog,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof BattleActionLog>;

export const DefaultView: Story = {
  args: {
    actionLog: mockLogs,
    onClearLog: () => {},
  },
};

export const EmptyLog: Story = {
  args: {
    actionLog: [],
    onClearLog: () => {},
  },
};
