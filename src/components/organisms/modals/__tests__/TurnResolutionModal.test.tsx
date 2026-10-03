import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TurnResolutionModal } from '../TurnResolutionModal';

describe('TurnResolutionModal', () => {
  let onCloseMock: any;
  let onOverrideChangeMock: any;
  let onExecuteMock: any;

  const samplePreviewActions = [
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
          chances: [
            { key: 'hit_p1_t1', type: 'Accuracy Check', chance: 100, label: 'Hit?' }
          ]
        }
      ]
    }
  ];

  const sampleChanceEvents = [
    {
      key: 'burn_p1_t1',
      type: 'Status Check',
      label: 'Burn target?',
      chance: 10
    }
  ];

  beforeEach(() => {
    onCloseMock = vi.fn();
    onOverrideChangeMock = vi.fn();
    onExecuteMock = vi.fn();
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <TurnResolutionModal 
        isOpen={false} 
        onClose={onCloseMock} 
        previewActions={[]} 
        chanceEvents={[]} 
        dmOverrides={{}} 
        onOverrideChange={onOverrideChangeMock} 
        onExecute={onExecuteMock} 
        isExecuting={false} 
      />
    );
    expect(container.innerHTML).toBe('');
  });

  it('renders actions and chance events correctly', () => {
    render(
      <TurnResolutionModal 
        isOpen={true} 
        onClose={onCloseMock} 
        previewActions={samplePreviewActions} 
        chanceEvents={sampleChanceEvents} 
        dmOverrides={{}} 
        onOverrideChange={onOverrideChangeMock} 
        onExecute={onExecuteMock} 
        isExecuting={false} 
      />
    );

    // Verify Action order timeline
    expect(screen.getByText('Pikachu')).toBeDefined();
    expect(screen.getByText('Thunderbolt')).toBeDefined();
    expect(screen.getByText('On Squirtle')).toBeDefined();
    expect(screen.getByText('45 HP')).toBeDefined();
    expect(screen.getByText('x2 Super Effective')).toBeDefined();

    // Verify global chance event
    expect(screen.getByText(/Burn target\?/i)).toBeDefined();
    
    // Verify inline chance event
    expect(screen.getByText(/Hit\?/i)).toBeDefined();
  });

  it('calls onOverrideChange when a checkbox is toggled', () => {
    render(
      <TurnResolutionModal 
        isOpen={true} 
        onClose={onCloseMock} 
        previewActions={samplePreviewActions} 
        chanceEvents={sampleChanceEvents} 
        dmOverrides={{}} 
        onOverrideChange={onOverrideChangeMock} 
        onExecute={onExecuteMock} 
        isExecuting={false} 
      />
    );

    const hitCheckbox = screen.getByLabelText(/Hit\?/i);
    fireEvent.click(hitCheckbox);
    
    expect(onOverrideChangeMock).toHaveBeenCalledWith('hit_p1_t1', true);
  });

  it('calls onExecute when execute button is clicked', () => {
    render(
      <TurnResolutionModal 
        isOpen={true} 
        onClose={onCloseMock} 
        previewActions={samplePreviewActions} 
        chanceEvents={sampleChanceEvents} 
        dmOverrides={{}} 
        onOverrideChange={onOverrideChangeMock} 
        onExecute={onExecuteMock} 
        isExecuting={false} 
      />
    );

    const executeButton = screen.getByText(/Execute Round Actions/i);
    fireEvent.click(executeButton);
    
    expect(onExecuteMock).toHaveBeenCalled();
  });
});
