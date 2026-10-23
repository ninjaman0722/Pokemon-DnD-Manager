// The catch assistant asks the DM about situations the app doesn't track (check_catch_situation) and passes the
// thrower and round to the ball's rules (CLEANUP_PLAN Wave 4 gap: the official balls with conditions).
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CatchAssistantModal } from '../CatchAssistantModal';

const wild: any = { id: 'w', name: 'Magikarp', species_id: 'magikarp', types: ['Water'], level: 10, current_hp: 20, max_hp: 20, status_conditions: [], side: 'opponent' };
const mine: any = { id: 'm', name: 'Pikachu', species_id: 'pikachu', level: 45, owner_id: 'ash', side: 'player', current_hp: 50, max_hp: 50 };

const renderWith = (ball: string, round = 1) => render(
  <CatchAssistantModal isOpen activeCatch={wild} onClose={() => {}} selectedBall={ball} setSelectedBall={() => {}}
    selectedCapturer="ash" setSelectedCapturer={() => {}} combatants={[wild, mine]} handleCaptureSuccess={() => {}} round={round} />
);

describe('CatchAssistantModal', () => {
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
});
