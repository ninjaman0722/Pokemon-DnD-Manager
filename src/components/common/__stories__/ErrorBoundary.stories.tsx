import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { ErrorBoundary } from '../ErrorBoundary';
import { Typography } from '../../atoms/Typography';

const BuggyComponent: React.FC<{ shouldThrow?: boolean }> = ({ shouldThrow = true }) => {
  if (shouldThrow) {
    throw new Error('Simulated component rendering exception');
  }
  return <Typography variant="body">Component rendered safely without errors.</Typography>;
};

const meta: Meta<typeof ErrorBoundary> = {
  title: 'Common/ErrorBoundary',
  component: ErrorBoundary,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof ErrorBoundary>;

export const NormalRender: Story = {
  args: {
    children: <BuggyComponent shouldThrow={false} />,
  },
};

export const CaughtErrorState: Story = {
  args: {
    children: <BuggyComponent shouldThrow={true} />,
  },
};
