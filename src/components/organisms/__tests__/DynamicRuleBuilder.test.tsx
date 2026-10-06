import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DynamicRuleBuilder from '../DynamicRuleBuilder';

// Mock routing search params
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams(), vi.fn()])
}));

// Mock useDynamicList hook
vi.mock('../../../hooks/useDynamicList', () => ({
  useDynamicList: vi.fn(() => ['Sunny', 'Rainy', 'Electric Terrain'])
}));

describe('DynamicRuleBuilder', () => {
  const mockRules = [
    {
      event: { id: 'on_combat_start', parameters: {} },
      conditions: [
        { id: 'weather_is', parameters: { weather: 'Sunny' } }
      ],
      actions: [
        { id: 'deal_damage', parameters: { target: 'attacker', amount: 10 } }
      ]
    }
  ];

  it('renders existing rules correctly', () => {
    const onChange = vi.fn();
    render(
      <DynamicRuleBuilder
        campaignId="camp1"
        rules={mockRules}
        onChange={onChange}
      />
    );

    // Verify trigger label / selector is rendered
    expect(screen.getByText('When')).toBeDefined();

    // Verify conditions label is rendered
    expect(screen.getByText('If')).toBeDefined();

    // Verify action label is rendered
    expect(screen.getByText('Do')).toBeDefined();
  });

  it('allows adding a new rule block', () => {
    const onChange = vi.fn();
    render(
      <DynamicRuleBuilder
        campaignId="camp1"
        rules={mockRules}
        onChange={onChange}
      />
    );

    const addRuleBtn = screen.getByRole('button', { name: /Create New Rule Block/i });
    expect(addRuleBtn).toBeDefined();

    fireEvent.click(addRuleBtn);
    expect(onChange).toHaveBeenCalled();
  });

  it('allows removing a rule block', () => {
    const onChange = vi.fn();
    const { container } = render(
      <DynamicRuleBuilder
        campaignId="camp1"
        rules={mockRules}
        onChange={onChange}
      />
    );

    const deleteBtn = container.querySelector('.absolute.top-3.right-3');
    expect(deleteBtn).not.toBeNull();

    if (deleteBtn) {
      fireEvent.click(deleteBtn);
      expect(onChange).toHaveBeenCalledWith([]);
    }
  });

  it('correctly maps case-insensitive select option values and stat aliases', () => {
    const rules = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          { id: 'multiply_stat', parameters: { target: 'self', stat: 'attack', multiplier: 0.5 } },
          { id: 'modify_stat', parameters: { target: 'self', stat: 'Special Attack', stages: 1 } }
        ]
      }
    ];
    const onChange = vi.fn();
    const { container } = render(
      <DynamicRuleBuilder
        campaignId="camp1"
        rules={rules}
        onChange={onChange}
      />
    );

    const selectElements = container.querySelectorAll('select');
    const optionValues = Array.from(selectElements).map(s => (s as HTMLSelectElement).value);
    expect(optionValues).toContain('Attack');
    expect(optionValues).toContain('Sp. Atk');
  });

  it('resolves parameter ID aliases and canonicalizes them upon change', () => {
    const rules = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [
          { id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than', value: 50 } }
        ],
        actions: []
      }
    ];
    const onChange = vi.fn();
    const { container } = render(
      <DynamicRuleBuilder
        campaignId="camp1"
        rules={rules}
        onChange={onChange}
      />
    );

    const numberInput = container.querySelector('input[type="number"]') as HTMLInputElement;
    expect(numberInput).not.toBeNull();
    expect(numberInput.value).toBe('50');

    fireEvent.change(numberInput, { target: { value: '40' } });
    expect(onChange).toHaveBeenCalledWith([
      {
        event: { id: 'passive', parameters: {} },
        conditions: [
          { id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than', threshold: 40 } }
        ],
        actions: []
      }
    ]);
  });
});
