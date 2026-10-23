// GAPS C1 (Condition Clinic's table fields), production-shaped: a custom_conditions doc -> startHomebrewSync -> the
// pill (StatusTag props from statusTagProps), the catch DC (utils/catchFormula.ts) and the Compendium's cure text.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { openCampaign, type Campaign } from './helpers/homebrewE2E';
import { statusTagProps } from '../../utils/statusTag';
import { statusCatchDcModifier } from '../rules/ruleHelpers';
import { calculateCatchMechanics } from '../../utils/catchFormula';
import { StatusTag } from '../../components/atoms/StatusTag';
import { CatchAssistantModal } from '../../components/organisms/battle/CatchAssistantModal';
import { CompendiumConditionsTab } from '../../components/organisms/compendium/CompendiumConditionsTab';

let campaign: Campaign | undefined;
afterEach(() => { campaign?.close(); campaign = undefined; });

const FRIGHTENED = {
  name: 'Frightened', abbreviation: 'FRT', color_hex: '#22aa88', is_volatile: false,
  cure_condition: 'A calm word from its trainer', catch_dc_modifier: -3, description: 'It cowers.', triggers: []
};

const wild = (status?: string): any => ({
  id: 'w', name: 'pidgey', side: 'opponent', level: 10, max_hp: 100, current_hp: 100, catch_rate: 255 / 3 * 3,
  types: ['normal'], status_conditions: status ? [{ type: status }] : [], stat_stages: {}
});

const catchModal = (status?: string) => render(
  <CatchAssistantModal isOpen activeCatch={wild(status)} onClose={vi.fn()} selectedBall="poke-ball" setSelectedBall={vi.fn()}
    selectedCapturer="p1" setSelectedCapturer={vi.fn()} combatants={[]} handleCaptureSuccess={vi.fn()} />
);
const rollModifier = () => {
  const dt = screen.getByText('Modifier on the roll').closest('dt')!;
  return Number(dt.nextElementSibling!.textContent);
};

describe('C1: a campaign condition\'s abbreviation and colour reach its pill', () => {
  it('statusTagProps reads the synced doc, and StatusTag shows it', () => {
    campaign = openCampaign({ conditions: [FRIGHTENED] });
    expect(statusTagProps('Frightened')).toEqual({ abbreviation: 'FRT', color: '#22aa88' });
    render(<StatusTag status="Frightened" {...statusTagProps('Frightened')} />);
    const tag = screen.getByTestId('status-tag');
    expect(tag.textContent).toBe('FRT');
    expect(tag.style.getPropertyValue('--type-c')).toBe('#22aa88');
  });

  it('without the campaign the pill falls back to the name\'s first letters', () => {
    expect(statusTagProps('Frightened')).toEqual({});
    render(<StatusTag status="Frightened" {...statusTagProps('Frightened')} />);
    expect(screen.getByTestId('status-tag').textContent).toBe('FRI');
  });

  it('a saved copy of an official status (doc "brn") re-labels Burned; an unsafe colour is dropped', () => {
    campaign = openCampaign({ conditions: [{ name: 'brn', abbreviation: 'sco', color_hex: 'red;background:url(x)', triggers: [] }] });
    expect(statusTagProps('Burned')).toEqual({ abbreviation: 'SCO', color: undefined });
    render(<StatusTag status="Burned" {...statusTagProps('Burned')} />);
    const tag = screen.getByTestId('status-tag');
    expect(tag.textContent).toBe('SCO');
    expect(tag.style.getPropertyValue('--type-c')).toBe('var(--color-status-brn)');
  });

  it('the catch assistant shows the custom pill', () => {
    campaign = openCampaign({ conditions: [FRIGHTENED] });
    catchModal('Frightened');
    expect(screen.getByTestId('status-tag').textContent).toBe('FRT');
  });
});

describe('C1: catch_dc_modifier feeds the catch DC', () => {
  it('catchFormula: a -3 condition is +3 on the thrower\'s roll', () => {
    const base = { hpMax: 100, hpCurrent: 100, baseCatchRate: 45, ballBonus: 1, statusBonus: 1, isShiny: false, additionalModifier: 0 };
    // full HP, Poké Ball: rate 45 * 1/3 = 15 -> DC 21 - round(20 * (15/255)^0.25) = 11, and the current DC is the same
    expect(calculateCatchMechanics(base).playerModifier).toBe(0);
    expect(calculateCatchMechanics({ ...base, statusDcModifier: -3 }).playerModifier).toBe(3);
  });

  it('a synced condition adds its modifier in the catch assistant; an official status adds none', () => {
    campaign = openCampaign({ conditions: [FRIGHTENED] });
    expect(statusCatchDcModifier([{ type: 'Frightened' }])).toBe(-3);
    expect(statusCatchDcModifier([{ type: 'Burned' }])).toBe(0);
    const { unmount } = catchModal();
    const plain = rollModifier();
    unmount();
    catchModal('Frightened');
    expect(rollModifier()).toBe(plain + 3);
    expect(screen.getByText('Condition DC modifier')).toBeTruthy();
  });
});

describe('C1: cure text shows where the official cures show (the Compendium)', () => {
  it('a campaign condition gets a card with its cure, catch modifier and pill', () => {
    campaign = openCampaign({ conditions: [FRIGHTENED] });
    render(<CompendiumConditionsTab custom={campaign.docs('conditions')} />);
    expect(screen.getByText('A calm word from its trainer')).toBeTruthy();
    expect(screen.getByText('Burn')).toBeTruthy(); // the official cards are still there
    const card = screen.getByText('Frightened').closest('div.flex.flex-col') as HTMLElement;
    expect(within(card).getByText('-3')).toBeTruthy();
    expect(within(card).getByText('Campaign')).toBeTruthy();
    expect(within(card).getByTestId('status-tag').textContent).toBe('FRT');
  });
});
