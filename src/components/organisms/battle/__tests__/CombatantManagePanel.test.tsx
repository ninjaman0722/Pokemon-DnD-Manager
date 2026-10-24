import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CombatantManagePanel } from '../CombatantManagePanel';
import { rememberLabels } from '../../../../utils/slug';

// The campaign's statuses (custom_conditions docs) as useDynamicList returns them: official names, then 'hb-…' ids
vi.mock('../../../../hooks/useDynamicList', () => ({ useDynamicList: () => ['Burn', 'Sleep', 'hb-stardust1'] }));

// UI_AUDIT #4: the DM's Manage panel offers the campaign's own statuses, by name, and toggles their id
describe('CombatantManagePanel statuses', () => {
  it("lists a homebrew status by name and toggles it by id", () => {
    rememberLabels([{ id: 'hb-stardust1', name: 'Stardust' }]);
    const onToggleStatus = vi.fn();
    const combatant: any = { id: 'c1', name: 'Astrolux', campaign_id: 'camp1', status_conditions: [], stat_stages: {}, current_hp: 10, max_hp: 10 };
    render(<CombatantManagePanel combatant={combatant} hp={10} onHpChange={vi.fn()} onToggleStatus={onToggleStatus} onModifyStage={vi.fn()} />);
    expect(screen.getByText('Burned')).toBeTruthy();
    fireEvent.click(screen.getByText('Stardust'));
    expect(onToggleStatus).toHaveBeenCalledWith('hb-stardust1');
  });
});
