import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TurnResolutionModal } from '../TurnResolutionModal';
import type { Roll } from '../../../../engine/rolls';

describe('TurnResolutionModal', () => {
  let onCloseMock: any;
  let onOverrideChangeMock: any;
  let onExecuteMock: any;

  const samplePreviewActions: any[] = [
    {
      pokemonId: 'p1',
      pokemonName: 'Pikachu',
      speed: 90,
      type: 'FIGHT',
      moveType: 'Electric',
      actionDetails: { moveName: 'Thunderbolt' },
      targetResolutions: [
        {
          targetId: 't1',
          targetName: 'Squirtle',
          isStab: true,
          multiplier: 2,
          expectedDamage: 45,
          minDamage: 38
        }
      ]
    }
  ];

  const sampleRolls: Roll[] = [
    { key: 'willHit_p1_with_Thunderbolt_on_t1', label: "Pikachu's Thunderbolt hits Squirtle? (85%)", chance: 85 },
    { key: 'damageRoll_p1_with_Thunderbolt_on_t1', label: "Damage roll for Pikachu's Thunderbolt on Squirtle (85–100)", min: 85, max: 100 },
    { key: 'forcedSwitch_t1', label: 'Which Pokémon is dragged in to replace Squirtle?', choices: [{ value: 'b1', label: 'Bulbasaur' }, { value: 'c1', label: 'Charmander' }] }
  ];
  const allAnswered = {
    willHit_p1_with_Thunderbolt_on_t1: true,
    damageRoll_p1_with_Thunderbolt_on_t1: 90,
    forcedSwitch_t1: 'c1'
  };

  const renderModal = (dmOverrides: Record<string, any> = {}, extra: Record<string, any> = {}) => render(
    <TurnResolutionModal
      isOpen={true}
      onClose={onCloseMock}
      previewActions={samplePreviewActions}
      rolls={sampleRolls}
      dmOverrides={dmOverrides}
      onOverrideChange={onOverrideChangeMock}
      onExecute={onExecuteMock}
      isExecuting={false}
      {...extra}
    />
  );

  beforeEach(() => {
    onCloseMock = vi.fn();
    onOverrideChangeMock = vi.fn();
    onExecuteMock = vi.fn();
  });

  it('does not render when isOpen is false', () => {
    const { container } = renderModal({}, { isOpen: false });
    expect(container.innerHTML).toBe('');
  });

  it('renders actions with a damage range and every roll with its exact chance', () => {
    renderModal();
    expect(screen.getByText('Pikachu')).toBeDefined();
    expect(screen.getByText('Thunderbolt')).toBeDefined();
    expect(screen.getByText('On Squirtle')).toBeDefined();
    expect(screen.getByText('38–45 HP')).toBeDefined();
    expect(screen.getByText('x2 Super Effective')).toBeDefined();

    expect(screen.getByText("Pikachu's Thunderbolt hits Squirtle? (85%)")).toBeDefined();
    expect(screen.queryByText(/d20/)).toBeNull();
  });

  it('answers a yes/no roll with explicit Yes and No buttons (44px)', () => {
    renderModal();
    const yes = screen.getByRole('button', { name: 'Yes' });
    const no = screen.getByRole('button', { name: 'No' });
    expect(yes.className).toContain('min-h-11');
    fireEvent.click(no);
    expect(onOverrideChangeMock).toHaveBeenCalledWith('willHit_p1_with_Thunderbolt_on_t1', false);
    fireEvent.click(yes);
    expect(onOverrideChangeMock).toHaveBeenCalledWith('willHit_p1_with_Thunderbolt_on_t1', true);
  });

  it('answers a number roll with a number input and a pick roll with a list', () => {
    renderModal();
    const input = screen.getByRole('spinbutton');
    expect(input.closest('.min-h-11')).not.toBeNull();
    fireEvent.change(input, { target: { value: '92' } });
    expect(onOverrideChangeMock).toHaveBeenCalledWith('damageRoll_p1_with_Thunderbolt_on_t1', 92);

    fireEvent.click(screen.getByRole('button', { name: 'Charmander' }));
    expect(onOverrideChangeMock).toHaveBeenCalledWith('forcedSwitch_t1', 'c1');
  });

  it('clearing a number roll makes it unanswered again', () => {
    renderModal({ damageRoll_p1_with_Thunderbolt_on_t1: 92 });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '' } });
    expect(onOverrideChangeMock).toHaveBeenCalledWith('damageRoll_p1_with_Thunderbolt_on_t1', undefined);
  });

  it('blocks Execute until every roll is answered', () => {
    const { unmount } = renderModal({ ...allAnswered, damageRoll_p1_with_Thunderbolt_on_t1: 101 });
    const blocked = screen.getByRole('button', { name: /Answer 1 roll first/i });
    expect((blocked as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(blocked);
    expect(onExecuteMock).not.toHaveBeenCalled();
    unmount();

    renderModal(allAnswered);
    fireEvent.click(screen.getByText(/Execute round/i));
    expect(onExecuteMock).toHaveBeenCalled();
  });

  it('a knockout shows the HP the target has left, capped like the log, with KO (or KO at high rolls) next to it', () => {
    const ko = (res: Record<string, any>) => [{ ...samplePreviewActions[0], targetResolutions: [{ ...samplePreviewActions[0].targetResolutions[0], ...res }] }];
    const { unmount } = renderModal({}, { previewActions: ko({ minDamage: 12, expectedDamage: 12, rawDamage: 45, ko: 'always', resolutionText: '💥 FAINTED!' }) });
    expect(screen.getByText('12 HP')).toBeDefined();
    expect(screen.getByText('KO')).toBeDefined();
    expect(screen.queryByText('45 HP')).toBeNull();
    unmount();
    renderModal({}, { previewActions: ko({ minDamage: 38, expectedDamage: 40, rawDamage: 45, ko: 'possible', resolutionText: '💥 FAINTED!' }) });
    expect(screen.getByText('38–40 HP')).toBeDefined();
    expect(screen.getByText('KO at high rolls')).toBeDefined();
  });

  it('shows what happened to each target (a delayed attack, a miss)', () => {
    const delayed = [{ ...samplePreviewActions[0], targetResolutions: [{ ...samplePreviewActions[0].targetResolutions[0], expectedDamage: 0, minDamage: 0, resolutionText: '🔮 Hits this slot in 2 turns' }] }];
    renderModal({}, { previewActions: delayed });
    expect(screen.getByText('🔮 Hits this slot in 2 turns')).toBeDefined();
  });

  it('lets the DM re-split a multi-hit move once its count is known; Execute waits until every hit is assigned (Magic Missile rule)', () => {
    const multi = [{ ...samplePreviewActions[0], actionDetails: { moveName: 'Bullet Seed' },
      multiHit: { hits: 3, allocation: { t1: 3 }, candidates: [{ id: 't1', name: 'Squirtle' }, { id: 't2', name: 'Psyduck' }], key: 'hitAllocation_p1_Bullet_Seed' } }];
    renderModal(allAnswered, { previewActions: multi });
    expect(screen.getByText('3 of 3 hits assigned')).toBeDefined();
    fireEvent.click(screen.getByLabelText('One hit fewer on Squirtle'));
    expect(onOverrideChangeMock).toHaveBeenCalledWith('hitAllocation_p1_Bullet_Seed', { t1: 2 });
    const { unmount } = renderModal({ ...allAnswered, hitAllocation_p1_Bullet_Seed: { t1: 2 } }, { previewActions: multi });
    expect(screen.getByText(/Assign every hit first/).closest('button')!.disabled).toBe(true);
    unmount();
  });
});
