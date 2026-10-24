import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Step1Settings from '../Step1Settings';
import { rememberLabels } from '../../../../utils/slug';

// The shared side-condition list: official registry keys, then the campaign's own ids
vi.mock('../../../../hooks/useDynamicList', () => ({
  useDynamicList: (source: string) => (source === 'side_condition' ? ['light screen', 'tailwind', 'hb-nebula'] : []),
}));

describe('Step1Settings', () => {
  let setBattleTypeMock: any;
  let setRaidMultiplierMock: any;
  let setFieldSettingsMock: any;
  let setPlayerTrainerIdsMock: any;
  let setOpponentTrainerIdsMock: any;

  const dummyTrainers: any = [
    { id: 't1', name: 'Ash', role: 'Player', categoryId: 'default' },
    { id: 't2', name: 'Gary', role: 'NPC', categoryId: 'custom1' }
  ];

  beforeEach(() => {
    setBattleTypeMock = vi.fn();
    setRaidMultiplierMock = vi.fn();
    setFieldSettingsMock = vi.fn();
    setPlayerTrainerIdsMock = vi.fn();
    setOpponentTrainerIdsMock = vi.fn();
  });

  const renderComponent = (battleType = 'TRAINER') => {
    return render(
      <Step1Settings
        battleType={battleType}
        setBattleType={setBattleTypeMock}
        raidMultiplier={10}
        setRaidMultiplier={setRaidMultiplierMock}
        fieldSettings={{
          weather: 'Clear',
          terrain: 'None',
          trickRoom: false,
          playerHazards: {},
          opponentHazards: {}
        }}
        setFieldSettings={setFieldSettingsMock}
        playerTrainerIds={['t1']}
        setPlayerTrainerIds={setPlayerTrainerIdsMock}
        opponentTrainerIds={[]}
        setOpponentTrainerIds={setOpponentTrainerIdsMock}
        trainers={dummyTrainers}
        campaignId="test-campaign-123"
      />
    );
  };

  // A trainer doc saved without `role` (a hand-written fixture, an old doc) lists as an NPC instead of crashing
  it('a trainer without a role is listed, not a crash', () => {
    render(
      <Step1Settings battleType="TRAINER" setBattleType={setBattleTypeMock} raidMultiplier={10} setRaidMultiplier={setRaidMultiplierMock}
        fieldSettings={{ weather: 'Clear', terrain: 'None', trickRoom: false, playerHazards: {}, opponentHazards: {} }} setFieldSettings={setFieldSettingsMock}
        playerTrainerIds={[]} setPlayerTrainerIds={setPlayerTrainerIdsMock} opponentTrainerIds={[]} setOpponentTrainerIds={setOpponentTrainerIdsMock}
        trainers={[{ id: 't3', name: 'Roleless Rival', categoryId: 'custom1' }] as any} campaignId="test-campaign-123" />
    );
    expect(screen.getAllByText('Roleless Rival').length).toBeGreaterThan(0);
  });

  it('renders encounter types and allows selection', () => {
    renderComponent('TRAINER');
    
    expect(screen.getByText('Player vs Trainer')).toBeDefined();
    expect(screen.getByText('Player vs Wild')).toBeDefined();
    expect(screen.getByText('Player vs Boss')).toBeDefined();

    const wildButton = screen.getByText('Player vs Wild');
    fireEvent.click(wildButton);
    expect(setBattleTypeMock).toHaveBeenCalledWith('WILD');
  });

  it('renders boss raid multiplier when battleType is BOSS', () => {
    renderComponent('BOSS');
    
    expect(screen.getByText('Raid HP Multiplier (Total)')).toBeDefined();
    
    const multButton = screen.getByText('20x');
    fireEvent.click(multButton);
    expect(setRaidMultiplierMock).toHaveBeenCalledWith(20);
  });

  it('renders player trainers and allows toggling', () => {
    renderComponent('TRAINER');
    
    const ashButton = screen.getByText('Ash');
    expect(ashButton).toBeDefined();
    
    // In our dummy data, Gary is an NPC. He should appear under Opponent Trainers
    const garyButton = screen.getByText('Gary');
    expect(garyButton).toBeDefined();
    
    fireEvent.click(ashButton);
    expect(setPlayerTrainerIdsMock).toHaveBeenCalled();
    
    fireEvent.click(garyButton);
    expect(setOpponentTrainerIdsMock).toHaveBeenCalled();
  });

  it('hides NPC trainers when battleType is WILD or BOSS', () => {
    renderComponent('WILD');
    expect(screen.queryByText('Gary')).toBeNull();
    expect(screen.getByText('Wild battle: NPC trainers are not participating.')).toBeDefined();
  });

  it('allows changing field settings', () => {
    renderComponent('TRAINER');
    
    const selects = screen.getAllByRole('combobox');
    expect(selects.length).toBe(3);
    
    // Weather select
    fireEvent.change(selects[0], { target: { value: 'Rain', name: 'weather' } });
    expect(setFieldSettingsMock).toHaveBeenCalled();
    
    // Terrain select
    fireEvent.change(selects[1], { target: { value: 'Grassy', name: 'terrain' } });
    expect(setFieldSettingsMock).toHaveBeenCalled();

    // Room select
    fireEvent.change(selects[2], { target: { value: 'Trick Room', name: 'room' } });
    expect(setFieldSettingsMock).toHaveBeenCalled();
  });

  // UI_AUDIT #18: setup had no side-condition picker (official or homebrew)
  it('offers official and homebrew side conditions per side and stores the pick', () => {
    rememberLabels([{ id: 'hb-nebula', name: 'Nebula Veil' }]);
    renderComponent();
    fireEvent.click(screen.getByLabelText('Nebula Veil on the opponent side'));
    fireEvent.click(screen.getByLabelText('Light Screen on the player side'));
    const apply = (prev: any) => setFieldSettingsMock.mock.calls.reduce((s: any, [fn]: any) => (typeof fn === 'function' ? fn(s) : fn), prev);
    const next = apply({ playerHazards: {}, opponentHazards: {} });
    expect(next.opponentSideConditions).toEqual({ 'hb-nebula': true });
    expect(next.playerSideConditions).toEqual({ 'Light Screen': true });
  });
});
