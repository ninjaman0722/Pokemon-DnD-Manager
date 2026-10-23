import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import PokemonEditor from '../Bestiary/PokemonEditor';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

// Mock Firebase db save action
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {})
}));

// Mock steps components
vi.mock('../Bestiary/steps/Step1Identity', () => ({
  default: ({ pokemon, setPokemon }: any) => (
    <div data-testid="step1-identity">
      <input 
        aria-label="pokemon-name" 
        value={pokemon.name} 
        onChange={(e) => setPokemon({ ...pokemon, name: e.target.value })} 
      />
    </div>
  )
}));
vi.mock('../Bestiary/steps/Step2Biology', () => ({
  default: () => <div data-testid="step2-biology">Biology Content</div>
}));
vi.mock('../Bestiary/steps/Step3Stats', () => ({
  default: () => <div data-testid="step3-stats">Stats Content</div>
}));
vi.mock('../Bestiary/steps/Step4Learnset', () => ({
  default: () => <div data-testid="step4-learnset">Learnset Content</div>
}));
vi.mock('../Bestiary/steps/Step5Evolution', () => ({
  default: () => <div data-testid="step5-evolution">Evolution Content</div>
}));

describe('PokemonEditor Template', () => {
  it('renders PokemonEditor and updates pokemon data on identity change', () => {
    render(<PokemonEditor campaignId="camp123" />);

    // Check identity tab is active by default
    expect(screen.getByTestId('step1-identity')).toBeDefined();

    // Verify name updates left side preview
    const nameInput = screen.getByLabelText('pokemon-name');
    fireEvent.change(nameInput, { target: { value: 'Charzard' } });
    
    expect(screen.getAllByText('Charzard').length).toBeGreaterThan(0);
  });

  it('navigates through steps 1 to 5', () => {
    render(<PokemonEditor campaignId="camp123" />);

    // Click Next to Biology
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByTestId('step2-biology')).toBeDefined();

    // Click Next to Stats
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByTestId('step3-stats')).toBeDefined();

    // Click Next to Learnset
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByTestId('step4-learnset')).toBeDefined();

    // Click Next to Evolution
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByTestId('step5-evolution')).toBeDefined();
  });

  it('triggers save callback when clicking save', async () => {
    render(<PokemonEditor campaignId="camp123" />);

    const saveBtn = screen.getByRole('button', { name: /Publish to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(useDialogStore.getState().dialog?.kind).toBe('alert');
    });
    useDialogStore.getState().close(null);
  });

  it('drops the dead forms[] field from an older species doc on save (GAPS B5: no editor, no reader)', async () => {
    const { saveCustom } = await import('../../../firebase/db');
    vi.mocked(saveCustom).mockClear();
    render(<PokemonEditor campaignId="camp123" initialPokemon={{ name: 'Oldmon', forms: [{ name: 'oldmon-alt' }] }} />);
    fireEvent.click(screen.getByRole('button', { name: /Save|Publish/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalled());
    const doc = vi.mocked(saveCustom).mock.calls[0][2] as any;
    expect(doc.name).toBe('Oldmon');
    expect('forms' in doc).toBe(false);
    useDialogStore.getState().close(null);
  });
});
