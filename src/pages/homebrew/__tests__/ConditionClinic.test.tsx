import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import ConditionClinic from '../Rulebook/ConditionClinic';
import TrainerSkillTree from '../Rulebook/TrainerSkillTree';

vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
}));
vi.mock('../../../components/organisms/DynamicRuleBuilder', () => ({ default: () => <div data-testid="dynamic-rule-builder" /> }));

// CLEANUP_PLAN 3.11: Condition Clinic and Trainer Skill Tree list, clone and save through HomebrewWorkspace
describe('ConditionClinic', () => {
  it('the durations panel saves a fixed length and its end rules', async () => {
    render(<ConditionClinic campaignId="camp123" />);
    fireEvent.change(screen.getByDisplayValue('New Custom Condition'), { target: { value: 'Bleed' } });
    fireEvent.change(screen.getByLabelText('Length'), { target: { value: 'fixed' } });
    fireEvent.click(screen.getByLabelText(/Ends when the holder next uses a move/));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'conditions',
      expect.objectContaining({ name: 'Bleed', duration: { turns: 3, ends_on_own_move: true } })));
    useDialogStore.getState().close(null);
  });

  it('an official condition (confusion) clones with its rules and its rolled length', async () => {
    render(<ConditionClinic campaignId="camp123" />);
    fireEvent.click(screen.getByRole('button', { name: /Official Base/i }));
    fireEvent.click(screen.getByText('confusion'));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'conditions',
      expect.objectContaining({ name: 'confusion', is_volatile: true, duration: expect.objectContaining({ roll: [2, 5], before_move: true }) })));
    useDialogStore.getState().close(null);
  });
});

describe('TrainerSkillTree', () => {
  it('saves a skill through the shared workspace', async () => {
    render(<TrainerSkillTree campaignId="camp123" />);
    fireEvent.change(screen.getByDisplayValue('New Trainer Skill / Aura'), { target: { value: 'Rallying Cry' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'skills', expect.objectContaining({ name: 'Rallying Cry', type: 'aura' })));
    useDialogStore.getState().close(null);
  });
});
