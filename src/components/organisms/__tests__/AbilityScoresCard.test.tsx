import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { AbilityScoresCard } from '../AbilityScoresCard';

const arr = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };

describe('AbilityScoresCard', () => {
  it('renders six tiles with score and signed modifier; missing scores read as 10', () => {
    render(<AbilityScoresCard scores={{ str: 15, dex: 8 }} method="manual" editMode="none" onSave={vi.fn()} />);
    expect(screen.getByTestId('ability-str').textContent).toBe('15');
    expect(screen.getByTestId('ability-str-mod').textContent).toBe('+2');
    expect(screen.getByTestId('ability-dex-mod').textContent).toBe('\u22121');
    expect(screen.getByTestId('ability-cha').textContent).toBe('10');
    expect(screen.getByTestId('ability-cha-mod').textContent).toBe('+0');
    expect(screen.getByRole('group', { name: 'Strength 15, modifier +2' })).toBeTruthy();
  });

  it('view only: no Edit button, shows the locked note', () => {
    render(<AbilityScoresCard scores={arr} method="point_buy" editMode="none" lockedNote="Your DM sets these." onSave={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Edit ability scores' })).toBeNull();
    expect(screen.getByText('Your DM sets these.')).toBeTruthy();
  });

  it('point buy: shows points left and stops at 27', async () => {
    const onSave = vi.fn();
    render(<AbilityScoresCard scores={null} method="point_buy" editMode="method" onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit ability scores' }));
    // A default sheet (all 10) is a legal spread: 6 x 2 = 12 points spent.
    expect(screen.getByText('15 of 27 points left')).toBeTruthy();
    for (const ab of ['Intelligence', 'Wisdom', 'Charisma']) {
      for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole('button', { name: `Lower ${ab}` }));
    }
    expect(screen.getByText('21 of 27 points left')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Lower Wisdom' }) as HTMLButtonElement).disabled).toBe(true);
    for (const ab of ['Strength', 'Dexterity', 'Constitution']) {
      for (let i = 0; i < 7; i++) fireEvent.click(screen.getByRole('button', { name: `Raise ${ab}` }));
    }
    expect(screen.getByText('0 of 27 points left')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Raise Intelligence' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); });
    expect(onSave).toHaveBeenCalledWith({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 });
  });

  it('standard array: each value once; Save waits for all six', async () => {
    const onSave = vi.fn();
    render(<AbilityScoresCard scores={null} method="standard_array" editMode="method" onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit ability scores' }));
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const pick = (label: string, v: number) => fireEvent.change(screen.getByLabelText(`${label} score`), { target: { value: String(v) } });
    pick('Strength', 15);
    const dexFifteen = [...(screen.getByLabelText('Dexterity score') as HTMLSelectElement).options].find(o => o.value === '15')!;
    expect(dexFifteen.disabled).toBe(true);
    pick('Dexterity', 14); pick('Constitution', 13); pick('Intelligence', 12); pick('Wisdom', 10); pick('Charisma', 8);
    expect(save.disabled).toBe(false);
    await act(async () => { fireEvent.click(save); });
    expect(onSave).toHaveBeenCalledWith(arr);
  });

  it('the DM edits freely whatever the method', () => {
    render(<AbilityScoresCard scores={arr} method="standard_array" editMode="free" onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit ability scores' }));
    expect((screen.getByLabelText('Strength score') as HTMLInputElement).tagName).toBe('INPUT');
  });
});
