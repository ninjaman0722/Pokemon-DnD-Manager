import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TrainerProfileHeader } from '../TrainerProfileHeader';
import type { Trainer } from '../../../schema';

describe('TrainerProfileHeader', () => {
  const mockTrainer: Trainer = {
    id: 't1',
    name: 'Misty',
    categoryId: 'cat1',
    campaign_id: 'c1',
    user_id: 'u1',
    is_dm: false,
    inventory: {},
    active_perks: [],
    money: 3500,
    active_party: ['p1'],
    pc_boxes: [],
    role: 'Water Specialist'
  };

  const mockEditForm = {
    name: 'Misty',
    role: 'Water Specialist',
    money: 3500,
    user_id: 'u1'
  };

  it('renders trainer details in viewing mode', () => {
    const setRosterView = vi.fn();
    const setIsEditingProfile = vi.fn();

    render(
      <TrainerProfileHeader
        selectedTrainer={mockTrainer}
        isEditingProfile={false}
        setIsEditingProfile={setIsEditingProfile}
        editForm={mockEditForm}
        setEditForm={vi.fn()}
        handleSaveProfile={vi.fn()}
        rosterView="ROSTER"
        setRosterView={setRosterView}
      />
    );

    // Profile Details
    expect(screen.getByText('Misty')).toBeDefined();
    expect(screen.getByText('Water Specialist')).toBeDefined();
    expect(screen.getByText(/₽\s*3,500/)).toBeDefined(); // Formatted money

    // Tabs
    expect(screen.getByText('Party')).toBeDefined();
    expect(screen.getByText('PC Boxes')).toBeDefined();
    expect(screen.getByText('Inventory')).toBeDefined();

    // Trigger view change
    fireEvent.click(screen.getByText('PC Boxes'));
    expect(setRosterView).toHaveBeenCalledWith('BOX');

    // Trigger edit mode toggle
    fireEvent.click(screen.getByRole('button', { name: /edit profile/i }));
    expect(setIsEditingProfile).toHaveBeenCalledWith(true);
  });

  it('renders editing profile form in edit mode', () => {
    const handleSaveProfile = vi.fn();
    const setIsEditingProfile = vi.fn();
    const setEditForm = vi.fn();

    render(
      <TrainerProfileHeader
        selectedTrainer={mockTrainer}
        isEditingProfile={true}
        setIsEditingProfile={setIsEditingProfile}
        editForm={mockEditForm}
        setEditForm={setEditForm}
        handleSaveProfile={handleSaveProfile}
        rosterView="ROSTER"
        setRosterView={vi.fn()}
      />
    );

    // Editing title
    expect(screen.getByText('Edit Character Profile')).toBeDefined();

    // Inputs with correct values
    const nameInput = screen.getByDisplayValue('Misty');
    expect(nameInput).toBeDefined();

    const roleInput = screen.getByDisplayValue('Water Specialist');
    expect(roleInput).toBeDefined();

    // Change input
    fireEvent.change(nameInput, { target: { value: 'Misty Water' } });
    expect(setEditForm).toHaveBeenCalled();

    // Save changes
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(handleSaveProfile).toHaveBeenCalled();

    // Cancel edit
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(setIsEditingProfile).toHaveBeenCalledWith(false);
  });

  it("offers 'Keep damage after battle' on NPC trainers only, and saves the tick (TARGET Decision 15)", () => {
    const onKeep = vi.fn();
    const props = { isEditingProfile: false, setIsEditingProfile: vi.fn(), editForm: mockEditForm, setEditForm: vi.fn(), handleSaveProfile: vi.fn(), rosterView: 'ROSTER' as const, setRosterView: vi.fn(), onKeepDamageChange: onKeep };
    const npc = { ...mockTrainer, user_id: undefined, keep_damage_after_battle: true } as Trainer;
    const { unmount } = render(<TrainerProfileHeader selectedTrainer={npc} {...props} />);
    const box = screen.getByRole('checkbox', { name: 'Keep damage after battle' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(onKeep).toHaveBeenCalledWith(false);
    unmount();
    // Misty is linked to a player account: players keep their state anyway, so no toggle
    render(<TrainerProfileHeader selectedTrainer={mockTrainer} {...props} />);
    expect(screen.queryByRole('checkbox', { name: 'Keep damage after battle' })).toBeNull();
  });
});
