import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RulebookDashboard from '../Rulebook/RulebookDashboard';

vi.mock('../Rulebook/ConditionClinic', () => ({ default: () => <div>Condition Clinic body</div> }));
vi.mock('../Rulebook/TrainerSkillTree', () => ({ default: () => <div>Trainer Skill Tree body</div> }));

describe('RulebookDashboard', () => {
  it('lists the Environment Forge only once in the homebrew tabs: in World, not in the Rulebook too (GAPS)', () => {
    render(<RulebookDashboard campaignId="camp123" />);
    expect(screen.getByRole('tab', { name: 'Condition Clinic' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Trainer Skill Tree' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Environment/ })).toBeNull();
  });
});
