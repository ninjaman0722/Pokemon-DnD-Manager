// The catch assistant asks the DM about situations the app doesn't track (check_catch_situation) and passes the
// thrower and round to the ball's rules (CLEANUP_PLAN Wave 4 gap: the official balls with conditions).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CatchAssistantModal } from '../CatchAssistantModal';

const wild: any = { id: 'w', name: 'Magikarp', species_id: 'magikarp', types: ['Water'], level: 10, current_hp: 20, max_hp: 20, status_conditions: [], side: 'opponent' };
const mine: any = { id: 'm', name: 'Pikachu', species_id: 'pikachu', level: 45, owner_id: 'ash', side: 'player', current_hp: 50, max_hp: 50 };

const renderWith = (ball: string, round = 1) => render(
  <CatchAssistantModal isOpen activeCatch={wild} onClose={() => {}} selectedBall={ball} setSelectedBall={() => {}}
    selectedCapturer="ash" setSelectedCapturer={() => {}} combatants={[wild, mine]} handleCaptureSuccess={() => {}} round={round} />
);

// PokéAPI pokemon-species capture_rate (Mewtwo 3, Magikarp 255, checked live)
const RATES: Record<string, number> = { '150': 3, '129': 255 };
beforeEach(() => {
  global.fetch = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ capture_rate: RATES[String(url).match(/pokemon-species\/([^/]+)/)?.[1] || ''] }) })) as any;
});

describe('CatchAssistantModal', () => {
  it("an official Pokémon saved without a catch rate uses PokéAPI's capture_rate, not 150 for everyone (OUTSIDE.md 5.2)", async () => {
    const mewtwo: any = { id: 'mt', name: 'mewtwo', species_id: 'mewtwo', types: ['psychic'], level: 70, current_hp: 200, max_hp: 200, status_conditions: [], side: 'opponent' };
    render(<CatchAssistantModal isOpen activeCatch={mewtwo} onClose={() => {}} selectedBall="poke-ball" setSelectedBall={() => {}}
      selectedCapturer="ash" setSelectedCapturer={() => {}} combatants={[mewtwo, mine]} handleCaptureSuccess={() => {}} />);
    // catchDC(3/3) = 21 - round(20 * (1/255)^0.25) = 16 at full HP in a Poké Ball (the fallback 150 gave 8)
    expect(await screen.findByText('16+')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('Dive Ball: a DM checkbox for "In or On Water" turns on its x3.5', () => {
    renderWith('dive-ball');
    expect(screen.getByText('x1 (Dive Ball)')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('In or On Water'));
    expect(screen.getByText('x3.5 (Dive Ball)')).toBeInTheDocument();
  });

  it('Level Ball reads the capturer\'s Pokémon; Timer Ball reads the round; no checkboxes for them', () => {
    renderWith('level-ball');
    expect(screen.getByText('x8 (Level Ball)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Ball situations')).toBeNull();
    renderWith('timer-ball', 11);
    expect(screen.getByText('x4 (Timer Ball)')).toBeInTheDocument();
  });

  it('a confused-then-burned Pokémon gets the burn multiplier (the major status, not the first entry: OUTSIDE.md 5.5)', () => {
    const both = { ...wild, catch_rate: 255, status_conditions: [{ type: 'Confused' }, { type: 'Burned' }] };
    render(<CatchAssistantModal isOpen activeCatch={both} onClose={() => {}} selectedBall="poke-ball" setSelectedBall={() => {}}
      selectedCapturer="ash" setSelectedCapturer={() => {}} combatants={[both, mine]} handleCaptureSuccess={() => {}} />);
    expect(screen.getByText('Burned (x1.5)')).toBeInTheDocument();
  });
});
