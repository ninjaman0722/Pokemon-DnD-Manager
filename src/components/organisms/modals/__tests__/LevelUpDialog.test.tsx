// The one level-up dialog (TARGET Decisions 10, 20): stats, moves of every level passed (learn / forget / skip),
// then the evolution offer through the existing Evolve wizard.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const evoOptions = vi.fn();
vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionOptions: (...a: any[]) => evoOptions(...a) }));
vi.mock('../EvolutionWizardModal', () => ({
  default: ({ onEvolve }: any) => <button onClick={() => onEvolve({ species_id: 'raichu', name: 'raichu' })}>wizard evolve</button>,
}));
import { LevelUpDialog, LevelUpHost } from '../LevelUpDialog';

const base: any = {
  id: 'p1', name: 'pikachu', nickname: 'Sparky', species_id: 'pikachu', campaign_id: 'c', owner_id: 't1', level: 12,
  base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 }, nature: 'hardy',
  sprite_url: 'https://x/y.png', max_hp: 33, current_hp: 33,
  moveset: ['thunder-shock', 'growl', 'tail-whip', 'play-nice'], learned_moves: ['thunder-shock', 'growl', 'tail-whip', 'play-nice'],
  pending_level_up: { from: 9, to: 12, moves: ['quick-attack', 'double-team'] },
};

describe('LevelUpDialog', () => {
  beforeEach(() => evoOptions.mockReset());

  it('shows the new stats and each new move; Done saves the choices and clears the pending gain', async () => {
    evoOptions.mockResolvedValue([]);
    const onSave = vi.fn(), onDone = vi.fn();
    render(<LevelUpDialog pokemon={base} isDM onSave={onSave} onDone={onDone} onLater={vi.fn()} />);
    expect(screen.getByText('Sparky grew to level 12!')).toBeTruthy();
    expect(screen.getByText('Level 9 → 12 (3 levels)')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'New stats' }).textContent).toMatch(/Speed/);
    // Four moves known: each new move starts as "don't learn"; forgetting Growl makes room
    const qa = screen.getByLabelText('Learn Quick Attack') as HTMLSelectElement;
    expect(qa.value).toBe('skip');
    expect([...qa.options].map(o => o.value)).not.toContain('learn');
    fireEvent.change(qa, { target: { value: 'growl' } });
    const done = screen.getByRole('button', { name: 'Done' });
    await act(async () => { fireEvent.click(done); });
    expect(onSave).toHaveBeenCalledWith('p1', expect.objectContaining({
      moveset: ['thunder-shock', 'quick-attack', 'tail-whip', 'play-nice'], pending_level_up: null,
    }));
    expect(onDone).toHaveBeenCalled();
  });

  it('offers a ready level-up evolution after the moves; Evolve runs the wizard, Not now declines', async () => {
    evoOptions.mockResolvedValue([{ species: 'pikachu-evo', conditions: [[{ type: 'trigger', value: 'level-up' }, { type: 'min_level', value: 10 }]] }]);
    const onSave = vi.fn(), onDone = vi.fn();
    render(<LevelUpDialog pokemon={base} isDM onSave={onSave} onDone={onDone} onLater={vi.fn()} />);
    const done = screen.getByRole('button', { name: 'Done' });
    await act(async () => { fireEvent.click(done); });
    expect(onDone).not.toHaveBeenCalled();
    const evolve = screen.getByRole('button', { name: 'Evolve' });
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
    await act(async () => { fireEvent.click(evolve); });
    const wiz = screen.getByRole('button', { name: 'wizard evolve' });
    await act(async () => { fireEvent.click(wiz); });
    expect(onSave).toHaveBeenLastCalledWith('p1', { species_id: 'raichu', name: 'raichu' }, undefined);
    expect(onDone).toHaveBeenCalled();
  });
});

describe('LevelUpHost', () => {
  it('opens the dialog for a Pokémon with a pending level gain, and Later skips it', async () => {
    evoOptions.mockResolvedValue([]);
    const plain = { ...base, id: 'p2', pending_level_up: null };
    render(<LevelUpHost pokemon={[plain, base]} isDM onSave={vi.fn()} />);
    expect(await screen.findByText('Sparky grew to level 12!')).toBeTruthy();
    const later = screen.getByRole('button', { name: 'Later' });
    await act(async () => { fireEvent.click(later); });
    expect(screen.queryByText('Sparky grew to level 12!')).toBeNull();
  });
});
