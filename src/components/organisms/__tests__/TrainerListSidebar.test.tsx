import { render, screen, fireEvent } from '@testing-library/react';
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

  const mockWeatherOptions = [
    { value: 'clear', label: 'Clear Sky' },
    { value: 'rain', label: 'Heavy Rain' }
  ];

  const mockTimeOptions = [
    { value: 'day', label: 'Daytime' },
    { value: 'night', label: 'Nighttime' }
  ];

  it('renders weather/time selects and search input', () => {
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
        timeOfDay="day"
        setTimeOfDay={vi.fn()}
        weather="clear"
        setWeather={vi.fn()}
        weatherOptions={mockWeatherOptions}
        timeOptions={mockTimeOptions}
      />
    );

    expect(screen.getByText('Clear Sky')).toBeDefined();
    expect(screen.getByText('Daytime')).toBeDefined();
    expect(screen.getByPlaceholderText('Search trainers...')).toBeDefined();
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
        timeOfDay="day"
        setTimeOfDay={vi.fn()}
        weather="clear"
        setWeather={vi.fn()}
        weatherOptions={mockWeatherOptions}
        timeOptions={mockTimeOptions}
      />
    );

    // Categories names
    expect(screen.getByText('Gym Leaders')).toBeDefined();
    expect(screen.getByText('Rivals')).toBeDefined();

    // Trainers in expanded categories (cat1 is expanded)
    expect(screen.getByText('Brock')).toBeDefined();
    // Trainers in collapsed categories should not render (cat2 is collapsed)
    expect(screen.queryByText('Blue')).toBeNull();

    // Clicking trainer sets active selection
    fireEvent.click(screen.getByText('Brock'));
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
        timeOfDay="day"
        setTimeOfDay={vi.fn()}
        weather="clear"
        setWeather={vi.fn()}
        weatherOptions={mockWeatherOptions}
        timeOptions={mockTimeOptions}
      />
    );

    expect(screen.getByText('Loading...')).toBeDefined();
  });
});
