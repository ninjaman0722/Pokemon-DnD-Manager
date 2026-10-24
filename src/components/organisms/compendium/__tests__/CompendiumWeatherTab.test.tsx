// UI_AUDIT #12: the Environments tab was a static list, so a campaign's weather, terrain, rooms, hazards and side
// conditions never showed.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CompendiumWeatherTab } from '../CompendiumWeatherTab';

describe('Compendium Environments tab (UI_AUDIT #12)', () => {
  it("lists the campaign's own field effects of every kind under their section", () => {
    render(<CompendiumWeatherTab custom={{
      environments: [
        { id: 'hb-w', name: 'Meteor Shower', type: 'weather', description: 'Stars fall.' },
        { id: 'hb-t', name: 'Moon Terrain', type: 'terrain', description: '' },
        { id: 'hb-r', name: 'Gravity Room', type: 'room', description: '' },
      ],
      hazards: [{ id: 'hb-h', name: 'Star Shards', description: '' }],
      side_conditions: [{ id: 'hb-s', name: 'Nebula Veil', description: '' }],
    }} />);
    for (const name of ['Meteor Shower', 'Moon Terrain', 'Gravity Room', 'Star Shards', 'Nebula Veil']) expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText('Stars fall.')).toBeTruthy();
    expect(screen.getByText('Rooms')).toBeTruthy();
    expect(screen.getByText('Side Conditions')).toBeTruthy();
    // official entries stay
    expect(screen.getByText('Stealth Rock')).toBeTruthy();
  });
});
