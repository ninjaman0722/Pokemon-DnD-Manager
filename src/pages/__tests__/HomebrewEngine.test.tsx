import { vi } from 'vitest';

// Mock routing
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
}));

// Mock sub-dashboards with paths relative to this test file location
vi.mock('../../components/templates/homebrew/Bestiary/BestiaryDashboard', () => ({
  default: () => <div data-testid="bestiary-dashboard">Bestiary Dashboard</div>
}));
vi.mock('../../components/templates/homebrew/Armory/ArmoryDashboard', () => ({
  default: () => <div data-testid="armory-dashboard">Armory Dashboard</div>
}));
vi.mock('../../components/templates/homebrew/Spellbook/SpellbookDashboard', () => ({
  default: () => <div data-testid="spellbook-dashboard">Spellbook Dashboard</div>
}));
vi.mock('../../components/templates/homebrew/WorldMap/WorldMapDashboard', () => ({
  default: () => <div data-testid="worldmap-dashboard">WorldMap Dashboard</div>
}));
vi.mock('../../components/templates/homebrew/Rulebook/RulebookDashboard', () => ({
  default: () => <div data-testid="rulebook-dashboard">Rulebook Dashboard</div>
}));

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import HomebrewEngine from '../HomebrewEngine';

describe('HomebrewEngine Integration', () => {
  it('renders homebrew navigation tabs and defaults to bestiary tab', () => {
    render(<HomebrewEngine />);
    
    // Check default dashboard renders
    expect(screen.getByTestId('bestiary-dashboard')).toBeDefined();
  });

  it('navigates to different dashboards when clicking tabs', () => {
    render(<HomebrewEngine />);
    
    // Switch to Armory Tab
    fireEvent.click(screen.getByRole('button', { name: /ARMORY/i }));
    expect(screen.getByTestId('armory-dashboard')).toBeDefined();

    // Switch to Spellbook Tab
    fireEvent.click(screen.getByRole('button', { name: /SPELLBOOK/i }));
    expect(screen.getByTestId('spellbook-dashboard')).toBeDefined();

    // Switch to World Tab
    fireEvent.click(screen.getByRole('button', { name: /WORLD/i }));
    expect(screen.getByTestId('worldmap-dashboard')).toBeDefined();

    // Switch to Rulebook Tab
    fireEvent.click(screen.getByRole('button', { name: /RULEBOOK/i }));
    expect(screen.getByTestId('rulebook-dashboard')).toBeDefined();
  });
});
