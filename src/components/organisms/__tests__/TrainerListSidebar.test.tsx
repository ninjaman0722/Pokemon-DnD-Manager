import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TrainerListSidebar } from '../TrainerListSidebar';
import type { Trainer, TrainerCategory } from '../../../schema';

describe('TrainerListSidebar', () => {
  const mockCategories: TrainerCategory[] = [
    { id: 'cat1', name: 'Gym Leaders', isDefault: false, order: 1, campaign_id: 'c1' },
    { id: 'cat2', name: 'Rivals', isDefault: true, order: 2, campaign_id: 'c1' }
  ];

  const mockTrainers: Trainer[] = [
    {
      id: 't1',
      name: 'Brock',
      categoryId: 'cat1',
      campaign_id: 'c1',
      user_id: 'u1',
      is_dm: false,
      inventory: {},
      active_perks: [],
      money: 1000,
      active_party: ['p1'],
      pc_boxes: [],
      role: 'GYM_LEADER'
    },
    {
      id: 't2',
      name: 'Blue',
      categoryId: 'cat2',
      campaign_id: 'c1',
      user_id: 'u2',
      is_dm: false,
      inventory: {},
      active_perks: [],
      money: 5000,
      active_party: [],
      pc_boxes: [],
      role: 'RIVAL'
    }
  ];

  it('renders a search box that filters the roster by name', () => {
    render(
      <TrainerListSidebar
        categories={mockCategories}
        trainers={mockTrainers}
        loading={false}
        selectedTrainerId={null}
        setSelectedTrainerId={vi.fn()}
        expandedCategories={{}}
        toggleCategory={vi.fn()}
        handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()}
        handleNewTrainer={vi.fn()}
        handleNewCategory={vi.fn()}
      />
    );

    const search = screen.getByPlaceholderText('Search trainers...');
    fireEvent.change(search, { target: { value: 'bro' } });
    const lists = screen.getAllByRole('list');
    expect(lists.some(l => within(l).queryByText('Brock'))).toBe(true);
    expect(lists.some(l => within(l).queryByText('Blue'))).toBe(false);
  });

  it('renders categories and expanded trainers correctly', () => {
    const toggleCategory = vi.fn();
    const setSelectedTrainerId = vi.fn();

    render(
      <TrainerListSidebar
        categories={mockCategories}
        trainers={mockTrainers}
        loading={false}
        selectedTrainerId="t1"
        setSelectedTrainerId={setSelectedTrainerId}
        expandedCategories={{ cat1: true, cat2: false }}
        toggleCategory={toggleCategory}
        handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()}
        handleNewTrainer={vi.fn()}
        handleNewCategory={vi.fn()}
      />
    );

    // Categories names
    expect(screen.getByText('Gym Leaders')).toBeDefined();
    expect(screen.getByText('Rivals')).toBeDefined();

    // Trainers in expanded categories (cat1 is expanded); collapsed ones (cat2) are not listed.
    // (The phone chip strip lists every trainer, so look inside the category lists.)
    const lists = screen.getAllByRole('list');
    expect(lists.some(l => within(l).queryByText('Brock'))).toBe(true);
    expect(lists.some(l => within(l).queryByText('Blue'))).toBe(false);

    // Clicking trainer sets active selection
    fireEvent.click(within(lists[0]).getByText('Brock'));
    expect(setSelectedTrainerId).toHaveBeenCalledWith('t1');

    // Clicking category triggers toggleCategory callback
    fireEvent.click(screen.getByText('Gym Leaders'));
    expect(toggleCategory).toHaveBeenCalledWith('cat1');
  });

  it('displays loading spinner when loading is true', () => {
    render(
      <TrainerListSidebar
        categories={mockCategories}
        trainers={mockTrainers}
        loading={true}
        selectedTrainerId={null}
        setSelectedTrainerId={vi.fn()}
        expandedCategories={{}}
        toggleCategory={vi.fn()}
        handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()}
        handleNewTrainer={vi.fn()}
        handleNewCategory={vi.fn()}
      />
    );

    expect(screen.getByText('Loading...')).toBeDefined();
  });

  it('shows one party-health dot per slot, coloured by HP', () => {
    const trainers = [{ ...mockTrainers[0], active_party: ['a', 'b'] }];
    const pokemon = [
      { id: 'a', current_hp: 10, max_hp: 10 },
      { id: 'b', current_hp: 0, max_hp: 10 },
    ] as any;
    render(
      <TrainerListSidebar
        categories={mockCategories}
        trainers={trainers}
        pokemon={pokemon}
        loading={false}
        selectedTrainerId={null}
        setSelectedTrainerId={vi.fn()}
        expandedCategories={{}}
        toggleCategory={vi.fn()}
        handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()}
        handleNewTrainer={vi.fn()}
        handleNewCategory={vi.fn()}
      />
    );
    const dots = screen.getAllByRole('img', { name: '2 of 6 in party' })[0].children;
    expect(dots.length).toBe(6);
    expect(dots[0].className).toContain('--color-hp-high');
    expect(dots[1].className).toContain('--color-status-fnt');
    expect(dots[2].className).toContain('border');
  });
});

// A trainer seeded straight into Firestore with a categoryId no category has used to vanish from the roster
describe('TrainerListSidebar: trainers in a missing category', () => {
  const categories: TrainerCategory[] = [{ id: 'cat1', name: 'Gym Leaders', isDefault: false, order: 1, campaign_id: 'c1' }];
  const trainer = (id: string, name: string, categoryId: string): Trainer => ({
    id, name, categoryId, campaign_id: 'c1', is_dm: false, inventory: {}, active_perks: [], money: 0, active_party: [], pc_boxes: [], role: 'NPC'
  } as unknown as Trainer);

  it("lists them under 'Uncategorised', selectable, with no Add Trainer or delete-category button", () => {
    const select = vi.fn();
    const handleNewTrainer = vi.fn();
    render(
      <TrainerListSidebar
        categories={categories}
        trainers={[trainer('t1', 'Brock', 'cat1'), trainer('t9', 'Seeded Sam', 'gone-category')]}
        loading={false}
        selectedTrainerId={null}
        setSelectedTrainerId={select}
        expandedCategories={{}}
        toggleCategory={vi.fn()}
        handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()}
        handleNewTrainer={handleNewTrainer}
        handleNewCategory={vi.fn()}
      />
    );
    const header = screen.getByRole('button', { name: /Uncategorised/ });
    const group = header.closest('div')!.parentElement!;
    fireEvent.click(within(group).getByText('Seeded Sam'));
    expect(select).toHaveBeenCalledWith('t9');
    expect(within(group).queryByText('Add Trainer')).toBeNull();
    expect(screen.queryByLabelText('Delete Uncategorised Category')).toBeNull();
  });

  it('shows no Uncategorised group when every trainer has a category', () => {
    render(
      <TrainerListSidebar categories={categories} trainers={[trainer('t1', 'Brock', 'cat1')]} loading={false} selectedTrainerId={null}
        setSelectedTrainerId={vi.fn()} expandedCategories={{}} toggleCategory={vi.fn()} handleDeleteCategory={vi.fn()}
        handleDeleteTrainer={vi.fn()} handleNewTrainer={vi.fn()} handleNewCategory={vi.fn()} />
    );
    expect(screen.queryByText('Uncategorised')).toBeNull();
  });
});
