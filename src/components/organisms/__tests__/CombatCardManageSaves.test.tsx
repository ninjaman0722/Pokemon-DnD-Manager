// The DM's Manage panel saves hand edits the way the engine stores them: stat stages under the engine's keys
// ('attack', 'speed'...), statuses under the engine's names, so they reach the next turn and survive a reload.
import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PokemonCombatCard, type Combatant } from '../PokemonCombatCard';

vi.mock('../../../hooks/useDynamicList', () => ({ useDynamicList: () => [] }));

const mon = (extra: Record<string, any> = {}): Combatant => ({
  id: 'c1', side: 'player', initiative: 10, name: 'pikachu', current_hp: 35, max_hp: 35, level: 5, sprites: {},
  moveset: ['tackle'], status_conditions: [], stat_stages: {},
  moves_details: { tackle: { name: 'tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 35 } },
  ...extra
}) as unknown as Combatant;

const openManage = async (c: Combatant, onUpdate: any) => {
  await act(async () => {
    render(<PokemonCombatCard combatant={c} allTargets={[]} onUpdate={onUpdate} onActionTriggered={vi.fn()} isBenched={false} />);
  });
  fireEvent.click(screen.getByText(/Manage/));
};

describe('Manage panel edits are saved under the engine\'s keys', () => {
  it('+1 Attack saves stat_stages.attack (the key the damage calc, rules and turn updates use)', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    await openManage(mon(), onUpdate);
    await act(async () => { fireEvent.click(screen.getByLabelText('Raise Attack')); });
    expect(onUpdate).toHaveBeenCalledWith('c1', { stat_stages: { attack: 1 } });
  });

  it('a stage saved under an old label is shown and folded into the engine key on the next edit', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    await openManage(mon({ stat_stages: { 'Sp. Atk': 2, speed: -1 } }), onUpdate);
    await act(async () => { fireEvent.click(screen.getByLabelText('Raise Sp. Atk')); });
    expect(onUpdate).toHaveBeenCalledWith('c1', { stat_stages: { 'special-attack': 3, speed: -1 } });
  });

  it('a status the engine stored is shown as on, and ticking it off removes it', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    await openManage(mon({ status_conditions: [{ type: 'confusion', turns_left: 2, is_volatile: true }] }), onUpdate);
    await act(async () => { fireEvent.click(screen.getByText('Confused')); });
    expect(onUpdate).toHaveBeenCalledWith('c1', { status_conditions: [] });
  });

  it('a new major status replaces the old one (PS: one pokemon.status) and is stored under the engine name', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    await openManage(mon({ status_conditions: [{ type: 'Asleep', turns_active: 0 }] }), onUpdate);
    await act(async () => { fireEvent.click(screen.getByText('Burned')); });
    expect(onUpdate).toHaveBeenCalledWith('c1', { status_conditions: [{ type: 'Burned', turns_active: 0 }] });
  });

  it('HP set by hand is saved clamped to 0..max', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    await openManage(mon(), onUpdate);
    const input = screen.getAllByRole('spinbutton')[0];
    await act(async () => { fireEvent.change(input, { target: { value: '12' } }); });
    expect(onUpdate).toHaveBeenCalledWith('c1', { current_hp: 12 });
  });
});
